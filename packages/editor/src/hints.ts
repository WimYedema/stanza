import { Extension } from '@tiptap/core';
import {
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import type { Node as EditorNode } from '@tiptap/pm/model';
import {
  findHints,
  findRecordHints,
  findTitleHints,
  VIEW_STANZA_KIND,
  isRecordHeadingAt,
  isStyleName,
  type Block,
  type HeadingLevel,
  type HintConversion,
  type HintKind,
  type Inline,
  type Mark,
  type RecordHintContext,
  type StyleName,
  type Stylesheet,
  type TitleHintContext,
  type TypedListItem,
  isScriptMark,
} from '@stanza/core';
import { captionOwners, captionPositions } from './captions.js';
import { blockStarts, diffBlocks } from './change-marks.js';
import { changedBlocks } from './changed-blocks.js';
import { RECORDS_META, type EditorRecords } from './record-sections.js';
import { lineText } from './larger-lines.js';
import { recordParts } from './records-source.js';
import { typedReferencesIn } from './typed-references.js';
import { CAPTION_NODE, RECORD_FIELDS_NODE, recordLineText } from './schema.js';

/**
 * Inline hints (ADR 0132): a button in the left margin of a block that offers one conversion, such
 * as "Make heading". Only blocks typed, pasted or edited in this session get one, so an opened
 * document is not covered with them. The detectors are in core; this plugin keeps which blocks were
 * touched, which hints are dismissed, and draws the buttons. Nothing of it is in the content.
 */

export const HINT_CLASS = 'stanza-hint';
export const HINT_ACTIVE_CLASS = 'stanza-hint-active';
export const HINT_RUN_CLASS = 'stanza-hint-run';
/** The typed text of a hint that is about a piece of text (ADR 0135). */
export const HINT_TEXT_CLASS = 'stanza-hint-text';

/** A hint as the editor has it: where its blocks are now, and what using it does. */
export interface EditorHint {
  readonly kind: HintKind;
  /** Where the first block starts and the last one ends. */
  readonly from: number;
  readonly to: number;
  readonly label: string;
  readonly why: string;
  readonly conversion: HintConversion;
  /** The text the hint is about, for one about a piece of text such as "figure 3" (ADR 0135). */
  readonly span?: { readonly from: number; readonly to: number };
  /**
   * What a dismissal is kept by: the kind and the ID of the first block, or its text when it has
   * no ID, as a paragraph that was typed has none.
   */
  readonly key: string;
}

/**
 * The lines pasted in this session that were larger than the text around them, by their text, with
 * the level their size gives (ADR 0187). A paragraph has no ID when it is pasted, so its text it is.
 */
export type LargerTexts = ReadonlyMap<string, { readonly level?: HeadingLevel }>;

interface State {
  /** The start positions of the top-level blocks that were touched in this session. */
  readonly touched: readonly number[];
  readonly dismissed: ReadonlySet<string>;
  readonly larger: LargerTexts;
  readonly hints: readonly EditorHint[];
  readonly decorations: DecorationSet;
}

interface Meta {
  /** The dismissed keys, in place of those there are. */
  readonly dismissed?: readonly string[];
  /** One more dismissed key. */
  readonly dismiss?: string;
  /** Larger lines that were pasted, with those there are. */
  readonly larger?: LargerTexts;
  /** The keys of rows have changed: look again. */
  readonly refresh?: true;
}

export const hintsKey = new PluginKey<State>('stanza-hints');

/**
 * The key a dismissal of a hint on this block is kept by. A hint about a piece of text names it
 * after the kind, `typed-reference@figure 3` (ADR 0135), which holds no colon.
 */
export function hintKey(kind: HintKind | `${HintKind}@${string}`, node: EditorNode): string {
  const id: unknown = node.attrs['id'];
  return typeof id === 'string' ? `${kind}:id:${id}` : `${kind}:text:${node.textContent}`;
}

function markOf(mark: EditorNode['marks'][number]): Mark | undefined {
  const name = mark.type.name;
  if (name === 'strong' || name === 'emphasis' || name === 'code' || isScriptMark(name)) {
    return { type: name };
  }
  const href: unknown = mark.attrs['href'];
  if (name === 'link' && typeof href === 'string') return { type: 'link', href };
  return undefined;
}

/** The inline content of a paragraph, as far as a detector reads it. */
function inlinesOf(node: EditorNode): Inline[] {
  const inlines: Inline[] = [];
  node.forEach((child) => {
    const marks = child.marks.flatMap((mark) => markOf(mark) ?? []);
    if (child.isText) inlines.push({ type: 'text', text: child.text ?? '', marks });
    // A line break or another inline node is not text of one line.
    else inlines.push({ type: 'text', text: '\n', marks });
  });
  return inlines;
}

/** The style a block names itself, as a property of the block a detector reads. */
function namedStyle(node: EditorNode): { readonly style?: StyleName } {
  const style: unknown = node.attrs['style'];
  return typeof style === 'string' && isStyleName(style) ? { style } : {};
}

/**
 * A list right after a heading as the record hints read it (ADR 0134): each item its paragraphs
 * with their text, and an empty stand-in for any other block in it. The hint of a lead-in reads the
 * lists that are looked at as well (B-349).
 */
function listOf(node: EditorNode, style: { readonly style?: StyleName }): Block {
  const items: { blocks: Block[] }[] = [];
  node.forEach((item) => {
    const blocks: Block[] = [];
    item.forEach((child) => {
      const isText = child.type.name === 'paragraph';
      blocks.push(
        isText
          ? { type: 'paragraph', content: inlinesOf(child), ...namedStyle(child) }
          : { type: 'code', text: '' },
      );
    });
    items.push({ blocks });
  });
  const kind = node.type.name === 'orderedList' ? 'numbered' : 'bulleted';
  return { type: 'list', kind, items, ...style } as Block;
}

const isList = (node: EditorNode): boolean =>
  node.type.name === 'bulletList' || node.type.name === 'orderedList';

/** The fields of a record as the list of `name: value` they are written as (ADR 0137). */
function fieldsListOf(node: EditorNode): Block {
  const items: { blocks: Block[] }[] = [];
  node.forEach((line) => {
    const text = recordLineText(line);
    items.push({
      blocks: [
        { type: 'paragraph', content: text === '' ? [] : [{ type: 'text', text, marks: [] }] },
      ],
    });
  });
  return { type: 'list', kind: 'bulleted', items } as Block;
}

/**
 * The top-level blocks as a detector reads them: headings with their level, style and text, the
 * lists right after a heading, the paragraphs that are looked at with their text, the figures and
 * tables without their content, and an empty stand-in for any other block.
 */
function blocksOf(doc: EditorNode, looked: ReadonlySet<number>): Block[] {
  const blocks: Block[] = [];
  let afterHeading = false;
  // Whether a figure or a table has a caption, not which: a typed one is only for one without.
  const owners = new Set([...captionOwners(doc).values()].map(({ owner }) => owner));
  const captioned = (index: number): { readonly caption?: readonly Inline[] } =>
    owners.has(index) ? { caption: [] } : {};
  doc.forEach((node, _pos, index) => {
    const named = namedStyle(node);
    const underHeading = afterHeading;
    afterHeading = node.type.name === 'heading';
    if (node.type.name === 'heading') {
      const level = Number(node.attrs['level']) as HeadingLevel;
      blocks.push({ type: 'heading', level, content: inlinesOf(node), ...named });
    } else if (isList(node) && (underHeading || looked.has(index))) {
      blocks.push(listOf(node, named));
    } else if (underHeading && node.type.name === RECORD_FIELDS_NODE) {
      blocks.push(fieldsListOf(node));
    } else if (node.type.name === 'paragraph' && looked.has(index)) {
      blocks.push({ type: 'paragraph', content: inlinesOf(node), ...named });
    } else if (node.type.name === 'table') {
      blocks.push({ ...tableShapeOf(node), ...captioned(index) });
    } else if (node.type.name === 'figure') {
      blocks.push({ type: 'figure', src: '', alt: '', ...captioned(index) });
    } else if (node.type.name === 'stanzaBlock' && node.attrs['kind'] === VIEW_STANZA_KIND) {
      blocks.push({ type: 'stanza', kind: VIEW_STANZA_KIND, text: '', ...captioned(index) });
    } else if (node.type.name === 'paragraph') {
      // The style of a paragraph below a lead-in says whether it is indented.
      blocks.push({ type: 'paragraph', content: [], ...named });
    } else blocks.push({ type: 'paragraph', content: [] });
  });
  return blocks;
}

/**
 * A table as the hints need it (ADR 0145): its type or form, and how many header cells and rows it
 * has, with empty cells.
 */
function tableShapeOf(node: EditorNode): Block {
  const empty = { blocks: [] };
  const rows: (typeof empty)[][] = [];
  let header: (typeof empty)[] = [];
  node.forEach((row, _offset, index) => {
    const cells = Array.from({ length: row.childCount }, () => empty);
    if (index === 0 && row.firstChild?.type.name === 'tableHeader') header = cells;
    else rows.push(cells);
  });
  const recordType: unknown = node.attrs['recordType'];
  const form: unknown = node.attrs['form'];
  return {
    type: 'table',
    header,
    rows,
    ...(typeof recordType === 'string' ? { recordType } : {}),
    ...(typeof form === 'string' ? { form } : {}),
  };
}

/** What the record hints know of the document: whether it has a type, and its records. */
function recordContext(
  doc: EditorNode,
  typed: boolean,
  records: EditorRecords | undefined,
): RecordHintContext {
  return {
    typed,
    records: recordParts(doc, records).map(({ of, first, last }) => ({
      level: of.rule.level,
      recordType: of.recordType.name,
      fields: new Set(of.recordType.fields.map((field) => field.name)),
      first,
      last,
    })),
  };
}

/** The blocks at the top that the title matter is read from, at most (ADR 0143). */
const TOP_BLOCKS = 12;

function detect(
  doc: EditorNode,
  touched: readonly number[],
  dismissed: ReadonlySet<string>,
  stylesheet: Stylesheet,
  typed: boolean,
  records: EditorRecords | undefined,
  rowKeys: ReadonlyMap<string, string>,
  title: TitleHintContext | undefined,
  larger: LargerTexts,
): EditorHint[] {
  if (touched.length === 0) return [];
  const starts = blockStarts(doc);
  const looked = new Set(touched.map((pos) => doc.resolve(pos).index(0)));
  const only = (index: number): boolean => looked.has(index);
  // The title matter is read at the top, before the first heading, whichever block was touched.
  const read = new Set(looked);
  if (title !== undefined) {
    for (let index = 0; index < Math.min(doc.childCount, TOP_BLOCKS); index += 1) {
      read.add(index);
      if (index > 0 && doc.child(index).type.name === 'heading') break;
    }
  }
  const blocks = blocksOf(doc, read);
  const context = recordContext(doc, typed, records);
  const found = [
    ...findHints(
      blocks,
      stylesheet,
      only,
      (index) => isRecordHeadingAt(blocks, context, index),
      (index) => larger.get(lineText(doc.child(index).textContent)),
    ),
    ...findRecordHints(blocks, context, only),
    ...(title === undefined ? [] : findTitleHints(blocks, stylesheet, title, only)),
  ];
  found.sort((a, b) => a.first - b.first);
  const references = typedReferencesIn(doc, looked, stylesheet, records, rowKeys).flatMap(
    (reference): EditorHint[] => {
      const index = doc.resolve(reference.from).index(0);
      const from = starts[index];
      if (from === undefined) return [];
      const key = hintKey(`typed-reference@${reference.text}`, doc.child(index));
      if (dismissed.has(key)) return [];
      const { kind, word } = reference.typed;
      return [
        {
          kind: 'typed-reference',
          from,
          to: from + doc.child(index).nodeSize,
          label: `Make reference: ${reference.text}`,
          why: 'A typed number or key goes stale when the numbering changes, and links nowhere in the DOCX. A reference shows the number of its target, always the right one.',
          conversion: { type: 'reference', kind, target: reference.target, word },
          span: { from: reference.from, to: reference.to },
          key,
        },
      ];
    },
  );
  const blockHints = found.flatMap((hint): EditorHint[] => {
    const from = starts[hint.first];
    const lastStart = starts[hint.last];
    if (from === undefined || lastStart === undefined) return [];
    const key = hintKey(hint.kind, doc.child(hint.first));
    if (dismissed.has(key)) return [];
    return [
      {
        kind: hint.kind,
        from,
        to: lastStart + doc.child(hint.last).nodeSize,
        label: hint.label,
        why: hint.why,
        conversion: hint.conversion,
        key,
      },
    ];
  });
  return [...blockHints, ...references].sort(
    (a, b) => a.from - b.from || (a.span?.from ?? 0) - (b.span?.from ?? 0),
  );
}

/**
 * The touched blocks after the content was replaced, as by an undo in VS Code: a block that stayed
 * stays touched, and a block that is new or different is touched when a touched block was where it
 * is, so that the undo of a hint that was used shows the hint again.
 */
function touchedAfterReplace(
  before: EditorNode,
  after: EditorNode,
  touched: readonly number[],
): number[] {
  if (touched.length === 0) return [];
  const old = new Set(touched.map((pos) => before.resolve(pos).index(0)));
  const { kept } = diffBlocks(before, after);
  const starts = blockStarts(after);
  const result: number[] = [];
  kept.forEach((oldIndex, index) => {
    if (oldIndex >= 0) {
      if (old.has(oldIndex)) result.push(starts[index] ?? 0);
      return;
    }
    // The old blocks between the kept neighbours are what this block took the place of.
    let low = -1;
    for (let back = index - 1; back >= 0; back -= 1) {
      const at = kept[back] ?? -1;
      if (at >= 0) {
        low = at;
        break;
      }
    }
    let high = before.childCount;
    for (let ahead = index + 1; ahead < kept.length; ahead += 1) {
      const at = kept[ahead] ?? -1;
      if (at >= 0) {
        high = at;
        break;
      }
    }
    for (let at = low + 1; at < high; at += 1) {
      if (old.has(at)) {
        result.push(starts[index] ?? 0);
        return;
      }
    }
  });
  return result;
}

function draw(
  doc: EditorNode,
  hints: readonly EditorHint[],
  head: number,
  open: (view: EditorView, hint: EditorHint) => void,
): DecorationSet {
  // One button for each block, whose menu lists all the hints of the block (ADR 0135).
  const byBlock = new Map<number, EditorHint[]>();
  for (const hint of hints) byBlock.set(hint.from, [...(byBlock.get(hint.from) ?? []), hint]);
  const decorations = [...byBlock.values()].flatMap((list) => {
    const [hint] = list;
    if (hint === undefined) return [];
    const active = head >= hint.from && head <= hint.to;
    const label = list.length === 1 ? hint.label : `${String(list.length)} hints`;
    const button = Decoration.widget(
      hint.from + 1,
      (view) => {
        const element = view.dom.ownerDocument.createElement('button');
        element.type = 'button';
        element.className = active ? `${HINT_CLASS} ${HINT_ACTIVE_CLASS}` : HINT_CLASS;
        element.setAttribute('contenteditable', 'false');
        element.setAttribute('aria-label', `Hint: ${label}`);
        element.title = `${label} (Ctrl+.)`;
        element.tabIndex = -1;
        element.textContent = '\u{1F4A1}';
        element.addEventListener('mousedown', (event) => {
          // The cursor stays in the text.
          event.preventDefault();
        });
        element.addEventListener('click', (event) => {
          event.preventDefault();
          open(view, hint);
        });
        return element;
      },
      {
        side: -1,
        key: `hint:${list.map((each) => each.key).join('|')}:${String(active)}`,
        ignoreSelection: true,
      },
    );
    const run: Decoration[] = [];
    if (doc.resolve(hint.from).index(0) !== doc.resolve(hint.to - 1).index(0)) {
      doc.nodesBetween(hint.from, hint.to, (node, pos) => {
        run.push(Decoration.node(pos, pos + node.nodeSize, { class: HINT_RUN_CLASS }));
        return false;
      });
    }
    const texts = list.flatMap((each) =>
      each.span === undefined
        ? []
        : [Decoration.inline(each.span.from, each.span.to, { class: HINT_TEXT_CLASS })],
    );
    return [button, ...run, ...texts];
  });
  return DecorationSet.create(doc, decorations);
}

/** The hints shown now, in the order of the document. */
export const shownHints = (state: EditorState): readonly EditorHint[] =>
  hintsKey.getState(state)?.hints ?? [];

/** What the detectors read besides the document. */
interface HintsContext {
  readonly stylesheet: Stylesheet;
  readonly typed: boolean;
  readonly records: EditorRecords | undefined;
  readonly rowKeys: ReadonlyMap<string, string>;
  readonly title: TitleHintContext | undefined;
}

/** A hint of the whole document, and whether this person dismissed it (ADR 0152). */
export interface DocumentHint {
  readonly hint: EditorHint;
  readonly dismissed: boolean;
  /** The first words of its block, or the text the hint is about. */
  readonly excerpt: string;
}

/** How long an excerpt of a block is, in characters. */
const EXCERPT_LENGTH = 60;

/** The first words of a block, cut at a word near the length of an excerpt. */
function excerptOf(text: string): string {
  const plain = text.replace(/\s+/gu, ' ').trim();
  if (plain.length <= EXCERPT_LENGTH) return plain;
  const cut = plain.slice(0, EXCERPT_LENGTH);
  const space = cut.lastIndexOf(' ');
  return `${(space > EXCERPT_LENGTH / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/**
 * Every hint of the document, all detectors over all blocks, not only those touched in the session
 * (ADR 0152), for the Hints tab, each with whether it was dismissed, in the order of the text.
 */
export function documentHints(state: EditorState): readonly DocumentHint[] {
  const plugin = hintsKey.get(state);
  const read = (plugin?.spec as { context?: () => HintsContext } | undefined)?.context;
  if (read === undefined) return [];
  const { stylesheet, typed, records, rowKeys, title } = read();
  const dismissed = hintsKey.getState(state)?.dismissed ?? new Set<string>();
  const all = detect(
    state.doc,
    blockStarts(state.doc),
    new Set(),
    stylesheet,
    typed,
    records,
    rowKeys,
    title,
    hintsKey.getState(state)?.larger ?? new Map(),
  );
  return all.map((hint) => {
    const block = { from: hint.from, to: hint.from + (state.doc.nodeAt(hint.from)?.nodeSize ?? 0) };
    // A space between the items of a list.
    const { from, to } = hint.span ?? block;
    const text = state.doc.textBetween(from, to, ' ');
    return { hint, dismissed: dismissed.has(hint.key), excerpt: excerptOf(text) };
  });
}

/**
 * The hint at the cursor: one about the text the cursor is in, or else the first hint of the
 * block at the cursor, if it has one.
 */
export function hintAtCursor(state: EditorState): EditorHint | undefined {
  const head = state.selection.head;
  const hints = shownHints(state);
  return (
    hints.find(
      (hint) => hint.span !== undefined && head >= hint.span.from && head <= hint.span.to,
    ) ?? hints.find((hint) => head >= hint.from && head <= hint.to)
  );
}

/** All the hints of the block a hint is in, in the order of the text (ADR 0135). */
export const blockHints = (state: EditorState, hint: EditorHint): readonly EditorHint[] =>
  shownHints(state).filter((each) => each.from === hint.from);

/** A transaction that dismisses a hint: it goes, and stays gone for its block. */
export const dismissHint = (state: EditorState, hint: EditorHint): Transaction =>
  state.tr.setMeta(hintsKey, { dismiss: hint.key } satisfies Meta);

/** The keys of dismissals whose block is still in the document; the others can be dropped. */
export function keptDismissals(doc: EditorNode, keys: readonly string[]): string[] {
  const present = new Set<string>();
  doc.forEach((node) => {
    const id: unknown = node.attrs['id'];
    if (typeof id === 'string') present.add(`id:${id}`);
    present.add(`text:${node.textContent}`);
  });
  return keys.filter((key) => {
    const at = key.indexOf(':');
    return at > 0 && present.has(key.slice(at + 1));
  });
}

/** Says on a transaction which larger lines were pasted. */
export const tellLargerLines = (tr: Transaction, larger: LargerTexts): Transaction =>
  tr.setMeta(hintsKey, { larger } satisfies Meta);

/** A transaction that looks for hints again, as after the keys of the rows have changed. */
export const refreshHints = (state: EditorState): Transaction =>
  state.tr.setMeta(hintsKey, { refresh: true } satisfies Meta).setMeta('addToHistory', false);

/** A transaction that sets the dismissed keys, as the host keeps them for the document. */
export const setDismissedHints = (state: EditorState, keys: readonly string[]): Transaction =>
  state.tr.setMeta(hintsKey, { dismissed: keys } satisfies Meta);

/**
 * Typed text as a reference (ADR 0135), as the picker of item 220 makes one: a number reference in
 * place of "figure 3", or of the number after the word of a heading, which stays; a key keeps its
 * text and becomes a link to its row or record. The marks of the text stay, but no code or link.
 */
function referenceFor(
  state: EditorState,
  span: { readonly from: number; readonly to: number },
  conversion: Extract<HintConversion, { type: 'reference' }>,
): Transaction | undefined {
  const tr = state.tr;
  if (conversion.kind === 'key') {
    const link = state.schema.marks['link'];
    if (link === undefined) return undefined;
    return tr.addMark(span.from, span.to, link.create({ href: `#${conversion.target}` }));
  }
  const type = state.schema.nodes['numberRef'];
  if (type === undefined) return undefined;
  const heading = conversion.kind === 'chapter' || conversion.kind === 'section';
  const from = heading ? span.from + conversion.word : span.from;
  const marks = state.doc
    .resolve(from + 1)
    .marks()
    .filter((mark) => mark.type.name !== 'link' && mark.type.name !== 'code');
  // The bracket text names what the atom shows (ADR 0133): "figure", "table" or "number".
  const label = heading ? 'number' : conversion.kind;
  return tr.replaceWith(
    from,
    span.to,
    type.create({ target: conversion.target, label }, null, marks),
  );
}

/** Paragraphs with typed markers as one list, with a list in an item for each deeper indent. */
function listFor(
  state: EditorState,
  { from, to }: EditorHint,
  items: readonly TypedListItem[],
): Transaction | undefined {
  const { bulletList, orderedList, listItem } = state.schema.nodes;
  if (bulletList === undefined || orderedList === undefined || listItem === undefined) {
    return undefined;
  }
  const paragraphs: EditorNode[] = [];
  state.doc.nodesBetween(from, to, (node) => {
    const marker = items[paragraphs.length]?.marker ?? 0;
    paragraphs.push(node.type.create(node.attrs, node.content.cut(marker), node.marks));
    return false;
  });
  let next = 0;
  /** The list that starts at the next item, with all that is deeper. */
  const listAt = (depth: number): EditorNode => {
    const kind = items[next]?.kind;
    const made: EditorNode[] = [];
    while (next < items.length && items[next]?.depth === depth) {
      const content = paragraphs.slice(next, next + 1);
      next += 1;
      while ((items[next]?.depth ?? 0) > depth) content.push(listAt(depth + 1));
      made.push(listItem.create(null, content));
    }
    return (kind === 'numbered' ? orderedList : bulletList).create(null, made);
  };
  const tr = state.tr.replaceWith(from, to, listAt(0));
  return tr.setSelection(TextSelection.near(tr.doc.resolve(from + 1)));
}

/**
 * A typed caption as the caption of the figure or table beside it, without its label and number,
 * where the stylesheet draws captions of that kind (ADR 0102). Bold all through goes: the caption
 * style says how a caption looks.
 */
function captionFor(
  state: EditorState,
  { from, to }: EditorHint,
  { of, prefix }: Extract<HintConversion, { type: 'caption' }>,
  stylesheet: Stylesheet,
): Transaction | undefined {
  const paragraph = state.doc.nodeAt(from);
  const at = state.doc.resolve(from).index(0) + (of === 'after' ? 1 : -1);
  const owner = state.doc.maybeChild(at);
  if (paragraph === null || owner === null) return undefined;
  const kind = owner.type.name === 'figure' ? 'figure' : 'table';
  const side = captionPositions(stylesheet)[kind];
  const type = state.schema.nodes[CAPTION_NODE[side]];
  if (type === undefined) return undefined;
  const strong = state.schema.marks['strong'];
  const inlines: EditorNode[] = [];
  paragraph.content.cut(prefix).forEach((node) => inlines.push(node));
  const bold =
    strong !== undefined && inlines.every((node) => strong.isInSet(node.marks) !== undefined);
  const caption = type.create(
    null,
    bold ? inlines.map((node) => node.mark(strong.removeFromSet(node.marks))) : inlines,
  );
  // The two go in as one, since the schema lets no caption stand apart from its block (ADR 0137).
  const start = of === 'after' ? from : from - owner.nodeSize;
  const end = of === 'after' ? to + owner.nodeSize : to;
  const tr = state.tr.replaceWith(
    start,
    end,
    side === 'above' ? [caption, owner] : [owner, caption],
  );
  const inCaption = side === 'above' ? start + 1 : start + owner.nodeSize + 1;
  return tr.setSelection(TextSelection.create(tr.doc, inCaption + caption.content.size));
}

/**
 * The transaction that uses a hint, or undefined when it is no longer shown or opens the
 * Properties tab instead (ADR 0134), which the host does. A bold line becomes a heading of the
 * level offered, in the default style, and its bold goes: the heading style says how a heading
 * looks.
 */
export function useHint(
  state: EditorState,
  hint: EditorHint,
  stylesheet: Stylesheet,
): Transaction | undefined {
  const same = (shown: EditorHint): boolean =>
    shown.key === hint.key && shown.span?.from === hint.span?.from;
  // A hint of the Hints tab need not be on the page (ADR 0152): it is checked against the hints
  // of the whole document as it is now.
  const current =
    shownHints(state).find(same) ??
    documentHints(state)
      .map((each) => each.hint)
      .find((each) => same(each) && each.from === hint.from);
  if (current?.conversion.type === 'reference' && current.span !== undefined) {
    return referenceFor(state, current.span, current.conversion);
  }
  // Typed title matter goes when it moves into the properties, which the editor sets (ADR 0143).
  if (current?.conversion.type === 'properties') {
    const tr = state.tr;
    if (!current.conversion.remove) return tr;
    const paragraph = state.schema.nodes['paragraph'];
    const all = current.from === 0 && current.to === state.doc.content.size;
    if (all && paragraph !== undefined)
      tr.replaceWith(0, state.doc.content.size, paragraph.create());
    else tr.delete(current.from, current.to);
    return tr;
  }
  if (current?.conversion.type === 'remove-start') {
    return state.tr.delete(current.from + 1, current.from + 1 + current.conversion.length);
  }
  if (current?.conversion.type === 'list') return listFor(state, current, current.conversion.items);
  if (current?.conversion.type === 'caption') {
    return captionFor(state, current, current.conversion, stylesheet);
  }
  if (current?.conversion.type === 'style') {
    return state.tr.setNodeAttribute(current.from, 'style', current.conversion.style);
  }
  if (current?.conversion.type !== 'heading') return undefined;
  const heading = state.schema.nodes['heading'];
  const strong = state.schema.marks['strong'];
  if (heading === undefined || strong === undefined) return undefined;
  const tr = state.tr;
  const level = current.conversion.level;
  state.doc.nodesBetween(current.from, current.to, (node, pos) => {
    tr.removeMark(pos + 1, pos + node.nodeSize - 1, strong);
    const id: unknown = node.attrs['id'];
    const comments: unknown = node.attrs['comments'];
    tr.setNodeMarkup(pos, heading, {
      id: typeof id === 'string' ? id : null,
      comments,
      level,
      style: null,
    });
    return false;
  });
  return tr;
}

export interface HintsOptions {
  readonly stylesheet: () => Stylesheet;
  /** True while the content is replaced from outside: that is not the author's typing. */
  readonly replacing: () => boolean;
  /** Called to open the menu of a hint, from its button or with Ctrl+. (Cmd+. on a Mac). */
  readonly open: (hint: EditorHint) => void;
  /** Called the first time the cursor is in a block with this hint, for the live region. */
  readonly reached: (hint: EditorHint) => void;
  /** Whether the document has a type, which Create records needs it not to have (ADR 0134). */
  readonly typed: () => boolean;
  /** The records of the document's type, when it has them. */
  readonly records: () => EditorRecords | undefined;
  /** The keys of the rows of the document's typed tables, with the target of each (ADR 0135). */
  readonly rowKeys: () => ReadonlyMap<string, string>;
  /** What the hints of title matter need (ADR 0143), or undefined for none. */
  readonly titleMatter: () => TitleHintContext | undefined;
}

export const Hints = Extension.create<HintsOptions>({
  name: 'hints',
  addOptions: () => ({
    stylesheet: () => {
      throw new Error('Hints needs a stylesheet.');
    },
    replacing: () => false,
    open: () => undefined,
    reached: () => undefined,
    typed: () => false,
    records: () => undefined,
    rowKeys: () => new Map(),
    titleMatter: () => undefined,
  }),
  addKeyboardShortcuts() {
    return {
      'Mod-.': ({ editor }) => {
        const hint = hintAtCursor(editor.state);
        if (hint === undefined) return false;
        this.options.open(hint);
        return true;
      },
    };
  },
  addProseMirrorPlugins() {
    const { stylesheet, replacing, open, reached, typed, records, rowKeys, titleMatter } =
      this.options;
    const announced = new Set<string>();
    const opener = (_view: EditorView, hint: EditorHint): void => {
      open(hint);
    };
    return [
      new Plugin<State>({
        key: hintsKey,
        // What the detectors need, for the hints of the whole document (ADR 0152).
        context: (): HintsContext => ({
          stylesheet: stylesheet(),
          typed: typed(),
          records: records(),
          rowKeys: rowKeys(),
          title: titleMatter(),
        }),
        state: {
          init: (_config, state) => ({
            touched: [],
            dismissed: new Set(),
            larger: new Map(),
            hints: [],
            decorations: DecorationSet.create(state.doc, []),
          }),
          apply: (tr, previous, oldState, state) => {
            const meta = tr.getMeta(hintsKey) as Meta | undefined;
            let { touched, dismissed } = previous;
            if (meta?.dismissed !== undefined) dismissed = new Set(meta.dismissed);
            if (meta?.dismiss !== undefined) dismissed = new Set([...dismissed, meta.dismiss]);
            const larger =
              meta?.larger === undefined
                ? previous.larger
                : new Map([...previous.larger, ...meta.larger]);
            if (tr.docChanged) {
              touched = replacing()
                ? touchedAfterReplace(oldState.doc, state.doc, touched)
                : [
                    ...new Set([
                      ...touched.map((pos) => tr.mapping.map(pos, 1)),
                      ...changedBlocks(tr),
                    ]),
                  ].filter((pos) => pos < state.doc.content.size);
            }
            // A change of the type or the records can give a hint or take one away.
            const redetect = tr.getMeta(RECORDS_META) === true;
            const hints =
              tr.docChanged || meta !== undefined || redetect
                ? detect(
                    state.doc,
                    touched,
                    dismissed,
                    stylesheet(),
                    typed(),
                    records(),
                    rowKeys(),
                    titleMatter(),
                    larger,
                  )
                : previous.hints;
            if (hints.length === 0 && previous.hints.length === 0) {
              return { touched, dismissed, larger, hints, decorations: previous.decorations };
            }
            if (hints === previous.hints && !tr.selectionSet) return { ...previous, touched };
            return {
              touched,
              dismissed,
              larger,
              hints,
              decorations: draw(state.doc, hints, state.selection.head, opener),
            };
          },
        },
        props: { decorations: (state) => hintsKey.getState(state)?.decorations },
        view: () => ({
          update: (view, previous) => {
            // Said when the cursor comes to the block, not at each key typed in it.
            if (view.state.doc !== previous.doc) return;
            const hint = hintAtCursor(view.state);
            if (hint === undefined || announced.has(hint.key)) return;
            announced.add(hint.key);
            reached(hint);
          },
        }),
      }),
    ];
  },
});
