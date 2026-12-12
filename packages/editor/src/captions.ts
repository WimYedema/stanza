import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import {
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { VIEW_STANZA_KIND, captionStyle, type CaptionKind, type Stylesheet } from '@stanza/core';
import { editorHeadingLabels } from './heading-labels.js';
import { numberSuggestionsAt } from './number-suggestions.js';
import type { EditorRecords } from './record-sections.js';

/**
 * Captions in the editor (ADR 0102). A caption is a node of its own at the top level, drawn where
 * the stylesheet puts captions of its kind: right before the figure or table it belongs to, or
 * right after it. Its `side` says which of the two it belongs to, so that an edit next to it never
 * gives it to another block. The file keeps captions after their block; that is only how it is
 * stored. The conversion makes the node the caption of its block, or, when that block is gone, a
 * paragraph of the style `caption`, which the checks report. Its number is drawn in front of it,
 * cannot be edited, and is never stored.
 */

export const CAPTION_NUMBER_CLASS = 'stanza-caption-number';

/** Where the captions of each kind are drawn. */
export type CaptionPositions = Readonly<Record<CaptionKind, 'above' | 'below'>>;

export const DEFAULT_CAPTION_POSITIONS: CaptionPositions = { figure: 'below', table: 'above' };

export function captionPositions(stylesheet: Stylesheet): CaptionPositions {
  return {
    figure: captionStyle(stylesheet, 'figure').position,
    table: captionStyle(stylesheet, 'table').position,
  };
}

/** The kind of caption a node can have; a view draws a table, so it has a table's (ADR 0111). */
const kindOf = (node: EditorNode | undefined): CaptionKind | undefined =>
  node?.type.name === 'figure'
    ? 'figure'
    : node?.type.name === 'table' ||
        (node?.type.name === 'stanzaBlock' && node.attrs['kind'] === VIEW_STANZA_KIND)
      ? 'table'
      : undefined;

interface Owned {
  readonly kind: CaptionKind;
  /** The top-level index of the figure or table. */
  readonly owner: number;
}

/**
 * The caption nodes that belong to a block, by their top-level index: a caption drawn below
 * belongs to the block before it, one drawn above to the block after it, when that is a figure or
 * a table that has no caption yet. Other caption nodes belong to nothing.
 */
export function captionOwners(doc: EditorNode): ReadonlyMap<number, Owned> {
  const owned = new Map<number, Owned>();
  const taken = new Set<number>();
  doc.forEach((node, _pos, index) => {
    if (node.type.name !== 'caption') return;
    const owner = node.attrs['side'] === 'above' ? index + 1 : index - 1;
    const kind = owner >= 0 && owner < doc.childCount ? kindOf(doc.child(owner)) : undefined;
    if (kind === undefined || taken.has(owner)) return;
    taken.add(owner);
    owned.set(index, { kind, owner });
  });
  return owned;
}

/**
 * The captions that give their block a number: those that belong to one and have text. An empty
 * caption is no caption in the document, and gets no number there (ADR 0102).
 */
export function numberedCaptions(doc: EditorNode): ReadonlyMap<number, Owned> {
  return new Map([...captionOwners(doc)].filter(([index]) => doc.child(index).content.size > 0));
}

/**
 * The text of a caption node as the document draws it: a reference with computed text shows its
 * number, or its label where it has none.
 */
export function captionText(node: EditorNode, numbers: ReadonlyMap<string, string>): string {
  let text = '';
  node.forEach((child) => {
    text +=
      child.type.name === 'numberRef'
        ? (numbers.get(String(child.attrs['target'])) ?? String(child.attrs['label']))
        : (child.text ?? '');
  });
  return text;
}

/**
 * The position after the top-level node at `index` and the caption or block that goes with it,
 * so that what is inserted there never comes between a block and its caption.
 */
export function afterBlockAndCaption(doc: EditorNode, index: number): number {
  const owned = captionOwners(doc);
  const owner = owned.get(index)?.owner;
  let caption: number | undefined;
  for (const [at, entry] of owned) if (entry.owner === index) caption = at;
  const last = Math.max(index, owner ?? index, caption ?? index);
  let pos = 0;
  for (let child = 0; child <= last; child += 1) pos += doc.child(child).nodeSize;
  return pos;
}

/** The block that the top-level node at `index` is the caption of, if it is one. */
export function captionOwner(doc: EditorNode, index: number): Owned | undefined {
  return captionOwners(doc).get(index);
}

/** The caption node of the block at `owner`, if it has one. */
export function captionIndex(doc: EditorNode, owner: number): number | undefined {
  for (const [index, owned] of captionOwners(doc)) if (owned.owner === owner) return index;
  return undefined;
}

/**
 * The top-level node of the editor for a top-level block of the document, which counts a block
 * and its caption as one.
 */
export function editorIndex(doc: EditorNode, block: number): number | undefined {
  const owned = captionOwners(doc);
  let found = -1;
  for (let index = 0; index < doc.childCount; index += 1) {
    if (owned.has(index)) continue;
    found += 1;
    if (found === block) return index;
  }
  return undefined;
}

/**
 * The number of each captioned figure and table and of each numbered heading of the editor by its
 * ID, as a computed reference shows it: "Figure 3" (ADR 0102), or "2.3" (ADR 0133). It counts as
 * the document does.
 */
export function editorNumbers(
  doc: EditorNode,
  stylesheet: Stylesheet,
  records?: EditorRecords,
): ReadonlyMap<string, string> {
  const owned = numberedCaptions(doc);
  const headings = editorHeadingLabels(doc, stylesheet, records);
  const counts: Record<CaptionKind, number> = { figure: 0, table: 0 };
  const numbers = new Map<string, string>();
  doc.forEach((node, _pos, index) => {
    const heading = headings[index];
    const headingId: unknown = node.attrs['id'];
    if (heading !== undefined && typeof headingId === 'string') numbers.set(headingId, heading);
    const caption = owned.get(index);
    if (caption === undefined) return;
    counts[caption.kind] += 1;
    const id: unknown = doc.child(caption.owner).attrs['id'];
    const { label } = captionStyle(stylesheet, caption.kind);
    if (typeof id === 'string') numbers.set(id, `${label} ${String(counts[caption.kind])}`.trim());
  });
  return numbers;
}

/**
 * The name of each numbered target by its ID, as the list of item 220 shows it: "2.3 Pumps" for a
 * heading, "Figure 3: The pump house" for a captioned figure or table. A reference's tooltip uses
 * it, since the ID means nothing to a reader.
 */
export function editorNumberNames(
  doc: EditorNode,
  numbers: ReadonlyMap<string, string>,
): ReadonlyMap<string, string> {
  const names = new Map<string, string>();
  const captions = numberedCaptions(doc);
  doc.forEach((node, _pos, index) => {
    const caption = captions.get(index);
    const owner = caption === undefined ? node : doc.child(caption.owner);
    const id: unknown = owner.attrs['id'];
    const number = typeof id === 'string' ? numbers.get(id) : undefined;
    if (number === undefined || typeof id !== 'string') return;
    if (caption !== undefined) names.set(id, `${number}: ${captionText(node, numbers)}`);
    else if (node.type.name === 'heading') names.set(id, `${number} ${captionText(node, numbers)}`);
  });
  return names;
}

function decorations(doc: EditorNode, stylesheet: Stylesheet): DecorationSet {
  const counts: Record<CaptionKind, number> = { figure: 0, table: 0 };
  const found: Decoration[] = [];
  const owned = numberedCaptions(doc);
  doc.forEach((_node, pos, index) => {
    const kind = owned.get(index)?.kind;
    if (kind === undefined) return;
    counts[kind] += 1;
    const { label, separator } = captionStyle(stylesheet, kind);
    const prefix = `${`${label} ${String(counts[kind])}`.trim()}${separator}`;
    found.push(
      Decoration.widget(
        pos + 1,
        (view) => {
          const span = view.dom.ownerDocument.createElement('span');
          span.className = CAPTION_NUMBER_CLASS;
          span.contentEditable = 'false';
          span.textContent = prefix;
          return span;
        },
        { side: -1, key: `${kind}-${prefix}`, ignoreSelection: true },
      ),
    );
  });
  return DecorationSet.create(doc, found);
}

export interface CaptionNumbersOptions {
  readonly stylesheet: () => Stylesheet;
}

export const captionNumbersKey = new PluginKey<DecorationSet>('stanza-caption-numbers');

/**
 * Enter in a caption ends it: what follows the cursor goes to a new paragraph of body text after
 * the block and its caption, where the cursor goes. A caption is one paragraph, and splitting it
 * would leave a second caption that belongs to nothing.
 */
function enterInCaption(
  state: EditorState,
  stylesheet: Stylesheet,
  dispatch: (tr: Transaction) => void,
): boolean {
  // A highlighted "Figure 2" or "Table 1" takes the Enter (item 220).
  if (numberSuggestionsAt(state, stylesheet)?.highlighted !== undefined) return false;
  const { $from, $to } = state.selection;
  if ($from.depth !== 1 || $from.parent.type.name !== 'caption' || $from.parent !== $to.parent) {
    return false;
  }
  const paragraph = state.schema.nodes['paragraph'];
  if (paragraph === undefined) return false;
  const end = $from.end();
  const rest = state.doc.slice($to.pos, end).content;
  const after = afterBlockAndCaption(state.doc, $from.index(0));
  const tr = state.tr.insert(after, paragraph.create(null, rest));
  tr.delete($from.pos, end);
  const start = tr.mapping.map(after, -1) + 1;
  tr.setSelection(TextSelection.create(tr.doc, start)).scrollIntoView();
  dispatch(tr);
  return true;
}

/**
 * Enter on a selected block puts a new paragraph after the block and its caption, where the cursor
 * goes (B-385). Left to the editor, the paragraph goes straight after the block, between the block
 * and its caption, which then belongs to nothing.
 */
export function enterOnSelectedBlock(
  state: EditorState,
  dispatch: (tr: Transaction) => void,
): boolean {
  const { selection } = state;
  if (!(selection instanceof NodeSelection) || selection.$from.depth !== 0) return false;
  const paragraph = state.schema.nodes['paragraph'];
  if (paragraph === undefined) return false;
  const after = afterBlockAndCaption(state.doc, selection.$from.index(0));
  const tr = state.tr.insert(after, paragraph.create());
  tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView();
  dispatch(tr);
  return true;
}

export const CaptionNumbers = Extension.create<CaptionNumbersOptions>({
  name: 'captionNumbers',
  // Before the keys of the editor, which would split the caption.
  priority: 1000,
  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const dispatch = (tr: Transaction): void => {
          editor.view.dispatch(tr);
        };
        return (
          enterInCaption(editor.state, this.options.stylesheet(), dispatch) ||
          enterOnSelectedBlock(editor.state, dispatch)
        );
      },
    };
  },
  addOptions: () => ({
    stylesheet: () => {
      throw new Error('CaptionNumbers needs a stylesheet.');
    },
  }),
  addProseMirrorPlugins() {
    const { stylesheet } = this.options;
    let drawnWith: Stylesheet | undefined;
    return [
      new Plugin<DecorationSet>({
        key: captionNumbersKey,
        state: {
          init: (_config, state) => {
            drawnWith = stylesheet();
            return decorations(state.doc, drawnWith);
          },
          apply: (tr, old, _before, state) => {
            const sheet = stylesheet();
            if (!tr.docChanged && sheet === drawnWith) return old;
            drawnWith = sheet;
            return decorations(state.doc, sheet);
          },
        },
        props: {
          decorations: (state) => captionNumbersKey.getState(state),
        },
      }),
    ];
  },
});
