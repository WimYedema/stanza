import { PAGE_SELECTION_COLOUR } from '@stanza/css';
import { Extension } from '@tiptap/core';
import { NodeSelection, Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as EditorNode, ResolvedPos } from '@tiptap/pm/model';
import {
  CODE_STYLE,
  DEFAULT_BREAK_STYLE,
  FIGURE_STYLE,
  RESERVED_TABLE_STYLE,
  VIEW_STANZA_KIND,
  isStyleName,
  type StyleName,
  type Stylesheet,
} from '@stanza/core';
import type { FigureState } from './context.js';
import { listStyleOf, styleOf, textStyle } from './block-styles.js';
import { PROPERTY_REF_NODE } from './schema.js';
import { editorHeadingLabels } from './heading-labels.js';
import { recordsIn } from './records-source.js';
import { cellText, formOf } from './forms.js';
import { contentsDepthOf } from './commands/blocks.js';
import { captionIndex, captionOwners, editorNumbers } from './captions.js';
import { RECORD_CHOICE_NODE, RECORD_FIELD_NODE, RECORD_FIELDS_NODE, isCaption } from './schema.js';

/**
 * The path of the selection (ADR 0105): one level per node from the document down to the mark at
 * the cursor, for the path bar. A level can be chosen. The page outlines a node only when that
 * says something the cursor does not: the level chosen in the path bar, or the level that has the
 * focus there. The top-level block it is in then gets its style as a tag in the margin. Plain
 * typing shows neither. The choice is a view, not in the document or its history, and goes when
 * the selection or the document changes.
 */

export type PathLevelKind =
  | 'document'
  | 'section'
  | 'figure'
  | 'table'
  | 'row'
  | 'cell'
  | 'list'
  | 'list-item'
  | 'block'
  | 'view'
  | 'mark';

export interface PathLevel {
  readonly kind: PathLevelKind;
  /** What the path bar shows: `§ 2.1 Measurements`, `Table 1`, `¶ caption`, `emphasis`. */
  readonly label: string;
  /** Where the node starts in the editor; undefined for the document and for a mark. */
  readonly pos?: number;
  /** The level of a section's heading, or of a heading that is the block at the cursor. */
  readonly level?: number;
  /** Whether this is the level that is chosen: by default the block at the cursor. */
  readonly chosen: boolean;
  /** The ID of the node, when it has one and so can be referred to (ADR 0068). */
  readonly id?: string;
  /** The text of the node, for a reference to it: the heading or the caption. */
  readonly text?: string;
  /** The style that gives the node its look, as it is in force: named or the default. */
  readonly style?: StyleName;
  /** The family of that style, to open it in the style editor. */
  readonly family?: 'paragraph' | 'table' | 'character' | 'break';
  /** For a figure: its image or diagram, alt text, size (ADR 0102, ADR 0104). */
  readonly figure?: FigureState;
  /** For a figure or a table: whether it has a caption (ADR 0102). */
  readonly captioned?: boolean;
  /** For a view: the YAML of its block (ADR 0111). */
  readonly view?: { readonly text: string };
  /** For a table of contents: how many levels of headings it lists (ADR 0018). */
  readonly contentsDepth?: number;
  /** For a form: its record type, and the label and value of each row (ADR 0113). */
  readonly form?: FormState;
  /** For a table of records: the record type its annotation names (ADR 0108). */
  readonly recordType?: string;
  /** For a table of records: the text of the cells of its header row. */
  readonly header?: readonly string[];
  /** For a row: its place in its table, counted from 0 for the header row. */
  readonly index?: number;
  /** For a row of a table of records: the text of its cells, for its record (ADR 0114). */
  readonly cells?: readonly string[];
  /** For drawn content: where it comes from and how to change it, in one sentence (ADR 0115). */
  readonly source?: string;
}

export interface FormState {
  readonly recordType: string;
  readonly rows: readonly { readonly label: string; readonly value: string }[];
}

/** The text of the cells of a row. */
function rowCells(row: EditorNode | null): readonly string[] {
  const cells: string[] = [];
  row?.forEach((cell) => {
    cells.push(cellText(cell));
  });
  return cells;
}

/** The record type and the rows of a form, or undefined for any other table. */
function formState(node: EditorNode): FormState | undefined {
  const recordType = formOf(node);
  if (recordType === undefined) return undefined;
  const rows: { label: string; value: string }[] = [];
  node.forEach((row) => {
    rows.push({
      label: row.firstChild === null ? '' : cellText(row.firstChild),
      value: row.childCount > 1 ? cellText(row.child(1)) : '',
    });
  });
  return { recordType, rows };
}

/** Whether a node is a view (ADR 0111), which draws a table. */
const isView = (node: EditorNode): boolean =>
  node.type.name === 'stanzaBlock' && node.attrs['kind'] === VIEW_STANZA_KIND;

/** What the inspector shows of a figure. */
function figureOf(node: EditorNode): FigureState {
  const attrs = node.attrs;
  return {
    id: typeof attrs['id'] === 'string' ? attrs['id'] : undefined,
    src: typeof attrs['src'] === 'string' ? attrs['src'] : '',
    alt: typeof attrs['alt'] === 'string' ? attrs['alt'] : '',
    decorative: attrs['decorative'] === true,
    size: attrs['size'] === 'half' ? 'half' : 'full',
    ...(typeof attrs['mermaid'] === 'string' ? { mermaid: attrs['mermaid'] } : {}),
  };
}

/** The ID, style and text of a node, for the inspector. */
function detailsOf(
  state: EditorState,
  pos: number,
  node: EditorNode,
  stylesheet: Stylesheet,
): Pick<PathLevel, 'id' | 'text' | 'style' | 'family'> {
  const id: unknown = node.attrs['id'];
  const name = styleLabel(state, pos, node, stylesheet);
  const family =
    node.type.name === 'table' || isView(node)
      ? 'table'
      : node.type.name === 'stanzaBlock'
        ? undefined
        : node.type.name === 'break'
          ? 'break'
          : 'paragraph';
  return {
    ...(typeof id === 'string' && id !== '' ? { id } : {}),
    ...(node.isTextblock ? { text: node.textContent.trim() } : {}),
    ...(family !== undefined && isStyleName(name) ? { style: name, family } : {}),
  };
}

/** What is chosen: a node by where it starts, the document, or a mark at the cursor by name. */
type Choice = { readonly pos: number } | { readonly document: true } | { readonly mark: string };

/** The level chosen in the path bar, and the one that has the focus there, if any. */
interface PathState {
  readonly choice?: Choice;
  readonly preview?: Choice;
}

export const selectionPathKey = new PluginKey<PathState>('stanza-selection-path');

/** The class of the chosen node, outlined on the page. */
export const CHOSEN_CLASS = 'stanza-chosen';
/** The class of the top-level block that holds the chosen node, when that is deeper. */
export const CHOSEN_WITHIN_CLASS = 'stanza-chosen-within';
/** The class of the block that carries the style tag in the margin. */
export const TAGGED_CLASS = 'stanza-tagged';
export const TAG_ATTRIBUTE = 'data-stanza-tag';

const CELLS: readonly string[] = ['tableCell', 'tableHeader'];
const MAX_SECTION_LABEL = 48;

const shorten = (text: string): string =>
  text.length <= MAX_SECTION_LABEL ? text : `${text.slice(0, MAX_SECTION_LABEL - 1).trimEnd()}…`;

/** The node the selection is on: the selected node, or the innermost block at the cursor. */
interface Target {
  readonly $pos: ResolvedPos;
  /** A node that is selected as a whole, such as a figure. */
  readonly node?: EditorNode;
}

function targetOf(state: EditorState): Target {
  const { selection } = state;
  if (selection instanceof NodeSelection) return { $pos: selection.$from, node: selection.node };
  return { $pos: selection.$from };
}

/** The name of the style of a block of text, or of a node that has one, for its label and tag. */
function styleLabel(
  state: EditorState,
  pos: number,
  node: EditorNode,
  stylesheet: Stylesheet,
): string {
  switch (node.type.name) {
    case 'codeBlock':
      return styleOf(node) ?? CODE_STYLE;
    case 'figure':
      return styleOf(node) ?? FIGURE_STYLE;
    case 'break':
      return styleOf(node) ?? DEFAULT_BREAK_STYLE;
    case 'table':
      return styleOf(node) ?? RESERVED_TABLE_STYLE;
    case 'bulletList':
    case 'orderedList':
      return listStyleOf(node);
    case 'stanzaBlock':
      // A view draws a table, with a table style (ADR 0111).
      return isView(node) ? (styleOf(node) ?? RESERVED_TABLE_STYLE) : String(node.attrs['kind']);
    case 'numberRef':
    case PROPERTY_REF_NODE:
      return 'reference';
    // The lines of a record's properties, in the author's words, not the node's (B-443).
    case RECORD_FIELDS_NODE:
      return 'properties';
    case RECORD_FIELD_NODE:
    case RECORD_CHOICE_NODE: {
      const name: unknown = node.attrs['name'];
      return typeof name === 'string' && name !== '' ? name : 'property';
    }
    default:
      return textStyle(state.doc, pos, node, stylesheet, recordsIn(state)) ?? node.type.name;
  }
}

/** The tag of a top-level block in the margin: `¶ body`, `▦ table`, `☰ bulleted`. */
export function tagOf(
  state: EditorState,
  pos: number,
  node: EditorNode,
  stylesheet: Stylesheet,
): string {
  const name = styleLabel(state, pos, node, stylesheet);
  switch (node.type.name) {
    case 'table':
      return `▦ ${name}`;
    case 'bulletList':
    case 'orderedList':
      return `☰ ${name}`;
    case 'figure':
      return `▣ ${name}`;
    case 'stanzaBlock':
      return `◇ ${name}`;
    case 'break':
      return `⁂ ${name}`;
    default:
      return `¶ ${name}`;
  }
}

/** The numbered name of a figure or table: `Figure 1`, or just `Figure` without a caption. */
function numbered(node: EditorNode, numbers: ReadonlyMap<string, string>, kind: string): string {
  const id: unknown = node.attrs['id'];
  return (typeof id === 'string' ? numbers.get(id) : undefined) ?? kind;
}

/** What the path bar calls a heading: its number, when it has one, and its text. */
function headingLabel(heading: EditorNode, number: string | undefined): string {
  const name = [number, heading.textContent.trim()]
    .filter((part) => part !== undefined && part !== '')
    .join(' ');
  return `§ ${shorten(name === '' ? 'Heading' : name)}`;
}

/** The headings that hold a top-level block: each one before it whose level is above the next. */
function sections(state: EditorState, top: number, stylesheet: Stylesheet): PathLevel[] {
  const { doc } = state;
  // As the document draws them: the heading of a record has no number.
  const labels = editorHeadingLabels(doc, stylesheet, recordsIn(state));
  const open: { level: number; index: number; pos: number }[] = [];
  let pos = 0;
  for (let index = 0; index < top && index < doc.childCount; index += 1) {
    const node = doc.child(index);
    if (node.type.name === 'heading') {
      const level = Number(node.attrs['level']);
      while (open.length > 0 && (open.at(-1)?.level ?? 0) >= level) open.pop();
      open.push({ level, index, pos });
    }
    pos += node.nodeSize;
  }
  // A heading ends the sections beside it, so with the cursor on it they do not hold it.
  const own = top < doc.childCount ? doc.child(top) : undefined;
  if (own?.type.name === 'heading') {
    const level = Number(own.attrs['level']);
    while (open.length > 0 && (open.at(-1)?.level ?? 0) >= level) open.pop();
  }
  return open.map(({ level, index, pos: at }) => {
    const heading = doc.child(index);
    return {
      kind: 'section',
      label: headingLabel(heading, labels[index]),
      level,
      pos: at,
      chosen: false,
      ...detailsOf(state, at, heading, stylesheet),
    };
  });
}

/** A section in a list of those beside each other. */
export interface SectionBeside {
  /** Its heading with its number, `2.1 Measurements`, in full. */
  readonly label: string;
  /** Where its heading starts in the editor. */
  readonly pos: number;
  /** Whether it is the one that was asked about. */
  readonly current: boolean;
}

/**
 * The sections beside the one whose heading starts at `pos`, itself among them, in order: the
 * headings of its level under the same heading, or of the whole document when none is above them.
 */
export function sectionsBeside(
  state: EditorState,
  pos: number,
  stylesheet: Stylesheet,
): readonly SectionBeside[] {
  const { doc } = state;
  const own = doc.nodeAt(pos);
  if (own?.type.name !== 'heading' || doc.resolve(pos).depth !== 0) return [];
  const level = Number(own.attrs['level']);
  const labels = editorHeadingLabels(doc, stylesheet, recordsIn(state));
  let beside: SectionBeside[] = [];
  let past = false;
  doc.forEach((node, at, index) => {
    if (past || node.type.name !== 'heading') return;
    const each = Number(node.attrs['level']);
    if (each < level) {
      // A heading above ends the sections before it: either those asked for, or none of them.
      if (at > pos) past = true;
      else beside = [];
    } else if (each === level) {
      const name = [labels[index], node.textContent.trim()].filter((part) => part).join(' ');
      beside.push({ label: name === '' ? 'Heading' : name, pos: at, current: at === pos });
    }
  });
  return beside;
}

/** The levels of the nodes from the top-level block down to the target, without sections. */
function nodeLevels(
  state: EditorState,
  stylesheet: Stylesheet,
  numbers: () => ReadonlyMap<string, string>,
): PathLevel[] {
  const { doc } = state;
  const { $pos, node: selected } = targetOf(state);
  const levels: PathLevel[] = [];
  /** Whether the top-level block at `pos` has a caption; a nested one has none. */
  const captioned = (pos: number): boolean => {
    const at = doc.resolve(pos);
    return at.depth === 0 && captionIndex(doc, at.index(0)) !== undefined;
  };
  const add = (node: EditorNode, pos: number, index: number): void => {
    const details = detailsOf(state, pos, node, stylesheet);
    // A view draws a table: numbered with the tables when it has a caption (ADR 0111).
    if (isView(node)) {
      levels.push({
        kind: 'view',
        label: numbered(node, numbers(), 'Table'),
        pos,
        chosen: false,
        ...details,
        captioned: captioned(pos),
        view: { text: String(node.attrs['text']) },
      });
      return;
    }
    switch (node.type.name) {
      case 'bulletList':
      case 'orderedList':
        levels.push({ kind: 'list', label: 'List', pos, chosen: false, ...details });
        return;
      case 'listItem':
        levels.push({ kind: 'list-item', label: `Item ${String(index + 1)}`, pos, chosen: false });
        return;
      case 'table':
        {
          const form = formState(node);
          const recordType: unknown = node.attrs['recordType'];
          levels.push({
            kind: 'table',
            label: form === undefined ? numbered(node, numbers(), 'Table') : 'Form',
            pos,
            chosen: false,
            ...details,
            captioned: captioned(pos),
            ...(form !== undefined ? { form } : {}),
            ...(typeof recordType === 'string' && recordType !== ''
              ? { recordType, header: rowCells(node.firstChild) }
              : {}),
          });
        }
        return;
      case 'tableRow': {
        const recordType: unknown = doc.resolve(pos).parent.attrs['recordType'];
        levels.push({
          kind: 'row',
          label: `Row ${String(index + 1)}`,
          pos,
          chosen: false,
          index,
          ...(typeof recordType === 'string' && recordType !== '' ? { cells: rowCells(node) } : {}),
        });
        return;
      }
      case 'tableCell':
      case 'tableHeader':
        levels.push({ kind: 'cell', label: `Cell ${String(index + 1)}`, pos, chosen: false });
        return;
      case 'figure':
        levels.push({
          kind: 'figure',
          label: numbered(node, numbers(), 'Figure'),
          pos,
          chosen: false,
          ...details,
          figure: figureOf(node),
          captioned: captioned(pos),
        });
        return;
      // Named as the section it begins, or the path ends at the section before it (B-476).
      case 'heading':
        levels.push({
          kind: 'block',
          label: headingLabel(
            node,
            doc.resolve(pos).depth === 0
              ? editorHeadingLabels(doc, stylesheet, recordsIn(state))[index]
              : undefined,
          ),
          pos,
          chosen: false,
          ...details,
          level: Number(node.attrs['level']),
        });
        return;
      default: {
        const contentsDepth = contentsDepthOf(node);
        levels.push({
          kind: 'block',
          label: tagOf(state, pos, node, stylesheet),
          pos,
          chosen: false,
          ...details,
          ...(contentsDepth !== undefined ? { contentsDepth } : {}),
        });
      }
    }
  };

  // A caption is drawn with its figure or table, so that is the level above it (ADR 0102).
  const top = $pos.index(0);
  const topNode = $pos.depth === 0 ? selected : $pos.node(1);
  if (isCaption(topNode)) {
    const owner = captionOwners(doc).get(top);
    if (owner !== undefined) {
      let pos = 0;
      for (let index = 0; index < owner.owner; index += 1) pos += doc.child(index).nodeSize;
      add(doc.child(owner.owner), pos, owner.owner);
    }
  }
  for (let depth = 1; depth <= $pos.depth; depth += 1) {
    add($pos.node(depth), $pos.before(depth), $pos.index(depth - 1));
  }
  if (selected !== undefined) add(selected, $pos.pos, $pos.index());
  return levels;
}

/** The marks at the cursor, in the order of the schema: `strong`, `emphasis`, a character style. */
function markLevels(state: EditorState): PathLevel[] {
  const { selection } = state;
  if (selection instanceof NodeSelection) return [];
  const marks = (selection.empty ? state.storedMarks : null) ?? selection.$from.marks();
  return marks.map((mark) => {
    const name: unknown = mark.attrs['name'];
    const label = mark.type.name === 'style' && typeof name === 'string' ? name : mark.type.name;
    return mark.type.name === 'style' && typeof name === 'string' && isStyleName(name)
      ? { kind: 'mark', label, chosen: false, style: name, family: 'character' }
      : { kind: 'mark', label, chosen: false };
  });
}

function isChosen(choice: Choice | undefined, level: PathLevel, fallback: boolean): boolean {
  if (choice === undefined) return fallback;
  if ('document' in choice) return level.kind === 'document';
  if ('mark' in choice) return level.kind === 'mark' && level.label === choice.mark;
  return level.kind !== 'mark' && level.pos === choice.pos;
}

/** The path of the selection, with the chosen level marked. */
export function selectionPath(
  state: EditorState,
  stylesheet: Stylesheet,
  title: string,
): readonly PathLevel[] {
  const { $pos } = targetOf(state);
  let numbers: ReadonlyMap<string, string> | undefined;
  const nodes = nodeLevels(
    state,
    stylesheet,
    () => (numbers ??= editorNumbers(state.doc, stylesheet, recordsIn(state))),
  );
  const levels: PathLevel[] = [
    {
      kind: 'document',
      label: title.trim() === '' ? 'Document' : shorten(title.trim()),
      chosen: false,
    },
    ...(state.doc.childCount === 0 ? [] : sections(state, $pos.index(0), stylesheet)),
    ...nodes,
    ...markLevels(state),
  ];
  const choice = selectionPathKey.getState(state)?.choice;
  const last = nodes.at(-1);
  const found = levels.some((level) => isChosen(choice, level, false));
  return levels.map((level) => ({
    ...level,
    chosen: found ? isChosen(choice, level, false) : level === last,
  }));
}

const choiceOf = (level: PathLevel): Choice =>
  level.kind === 'document'
    ? { document: true }
    : level.kind === 'mark'
      ? { mark: level.label }
      : { pos: level.pos ?? 0 };

/** Chooses a level of the path, as `selectionPath` gave it; the document, a node or a mark. */
export function choosePathLevel(state: EditorState, level: PathLevel) {
  const next: PathState = { choice: choiceOf(level) };
  return state.tr.setMeta(selectionPathKey, next).setMeta('addToHistory', false);
}

/**
 * Outlines the level that has the focus in the path bar, before it is chosen, or nothing more
 * than the choice when the focus leaves the bar.
 */
export function previewPathLevel(state: EditorState, level: PathLevel | undefined) {
  const current = selectionPathKey.getState(state);
  const next: PathState = {
    ...(current?.choice !== undefined ? { choice: current.choice } : {}),
    ...(level !== undefined ? { preview: choiceOf(level) } : {}),
  };
  return state.tr.setMeta(selectionPathKey, next).setMeta('addToHistory', false);
}

/**
 * The node that is outlined: the one with the focus in the path bar, else the chosen one; the
 * block at the cursor for a mark. Nothing when no level is chosen or has the focus.
 */
function outlined(state: EditorState): { node: EditorNode; pos: number } | undefined {
  const path = selectionPathKey.getState(state);
  const choice = path?.preview ?? path?.choice;
  if (choice === undefined || 'document' in choice) return undefined;
  if ('pos' in choice) {
    const node = state.doc.nodeAt(choice.pos);
    if (node !== null) return { node, pos: choice.pos };
  }
  const { $pos, node } = targetOf(state);
  if (node !== undefined) return { node, pos: $pos.pos };
  if ($pos.depth === 0) return undefined;
  // In a cell, the paragraph is the cell's text: outline the cell, as the path bar names it.
  const depth = CELLS.includes($pos.node($pos.depth - 1).type.name) ? $pos.depth - 1 : $pos.depth;
  return { node: $pos.node(depth), pos: $pos.before(depth) };
}

function decorations(state: EditorState, stylesheet: Stylesheet): DecorationSet {
  const target = outlined(state);
  if (target === undefined) return DecorationSet.empty;
  const $pos = state.doc.resolve(target.pos);
  const topPos = $pos.depth === 0 ? target.pos : $pos.before(1);
  const top = $pos.depth === 0 ? target.node : $pos.node(1);
  const tag = { [TAG_ATTRIBUTE]: tagOf(state, topPos, top, stylesheet) };
  if (topPos === target.pos) {
    return DecorationSet.create(state.doc, [
      Decoration.node(topPos, topPos + top.nodeSize, {
        class: `${CHOSEN_CLASS} ${TAGGED_CLASS}`,
        ...tag,
      }),
    ]);
  }
  return DecorationSet.create(state.doc, [
    Decoration.node(topPos, topPos + top.nodeSize, {
      class: `${CHOSEN_WITHIN_CLASS} ${TAGGED_CLASS}`,
      ...tag,
    }),
    Decoration.node(target.pos, target.pos + target.node.nodeSize, { class: CHOSEN_CLASS }),
  ]);
}

/** The outline of the chosen node and the tag in the margin, in the colour of what is chosen on a page. */
export const SELECTION_PATH_CSS = (scope: string): string =>
  [
    `.${scope} .${CHOSEN_CLASS} { outline: 2px solid ${PAGE_SELECTION_COLOUR}; outline-offset: 3px; border-radius: 2px; }`,
    `.${scope} .${CHOSEN_WITHIN_CLASS} { outline: 1px dashed ${PAGE_SELECTION_COLOUR}; outline-offset: 3px; }`,
    `.${scope} .${TAGGED_CLASS} { position: relative; }`,
    `.${scope} .${TAGGED_CLASS}::after { content: attr(${TAG_ATTRIBUTE}); position: absolute; right: calc(100% + 12px); top: 0.15em; padding: 1px 6px; border-radius: 3px; background: ${PAGE_SELECTION_COLOUR}; color: #ffffff; font: 500 11px/1.4 var(--vscode-font-family, system-ui, sans-serif); font-style: normal; font-weight: 500; letter-spacing: normal; text-indent: 0; text-transform: none; white-space: nowrap; pointer-events: none; user-select: none; }`,
  ].join('\n');

export interface SelectionPathOptions {
  readonly stylesheet: () => Stylesheet;
}

export const SelectionPath = Extension.create<SelectionPathOptions>({
  name: 'stanzaSelectionPath',
  addOptions: () => ({
    stylesheet: () => {
      throw new Error('SelectionPath needs a stylesheet.');
    },
  }),
  addProseMirrorPlugins() {
    const { stylesheet } = this.options;
    return [
      new Plugin<PathState>({
        key: selectionPathKey,
        state: {
          init: () => ({}),
          apply: (tr, value) => {
            const meta = tr.getMeta(selectionPathKey) as PathState | undefined;
            if (meta !== undefined) return meta;
            return tr.docChanged || tr.selectionSet ? {} : value;
          },
        },
        props: {
          decorations: (state) => decorations(state, stylesheet()),
        },
      }),
    ];
  },
});

/** A place in the document that refers to a node: a link to its ID, or a computed reference. */
export interface ReferencePlace {
  /** The top-level block of the editor that holds it. */
  readonly block: number;
  /** Where it is, to select it. */
  readonly pos: number;
  /** A short text around it, to show where it is. */
  readonly text: string;
}

/** The places in the document that refer to an ID (ADR 0068, ADR 0102). */
export function referencesTo(doc: EditorNode, id: string): readonly ReferencePlace[] {
  const found: ReferencePlace[] = [];
  /** Where the last piece of a link to the ID ended: the next piece of the same link starts there. */
  let linkEnd = -1;
  doc.forEach((block, offset, index) => {
    block.descendants((node, at) => {
      const pos = offset + 1 + at;
      const target: unknown = node.attrs['target'];
      const linked =
        node.isText &&
        node.marks.some((mark) => {
          const href: unknown = mark.attrs['href'];
          return mark.type.name === 'link' && typeof href === 'string' && href.endsWith(`#${id}`);
        });
      const place = { block: index, pos, text: shorten(block.textContent.trim()) };
      const computed = node.type.name === 'numberRef' || node.type.name === PROPERTY_REF_NODE;
      if (computed && target === id) found.push(place);
      else if (linked) {
        if (pos !== linkEnd) found.push(place);
        linkEnd = pos + node.nodeSize;
      }
      return true;
    });
  });
  return found;
}
