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
import { CellSelection } from '@tiptap/pm/tables';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { VIEW_STANZA_KIND, captionStyle, type CaptionKind, type Stylesheet } from '@stanza/core';
import { editorHeadingLabels } from './heading-labels.js';
import { numberSuggestionsAt } from './number-suggestions.js';
import type { EditorRecords } from './record-sections.js';
import { captionSide, isCaption } from './schema.js';

/**
 * Captions in the editor (ADR 0102). A caption is a node of its own at the top level, drawn where
 * the stylesheet puts captions of its kind: right before the figure or table it belongs to, or
 * right after it. Its `side` says which of the two it belongs to, so that an edit next to it never
 * gives it to another block. The file keeps captions after their block; that is only how it is
 * stored. The conversion makes the node the caption of its block, or, when that block is gone, a
 * paragraph of the style `caption`, which the checks report. Its number is drawn in front of it,
 * cannot be edited, and is never stored. Each side is a node type of its own, and the schema lets a
 * caption stand only next to its block (ADR 0137): an edit that would come between them, or leave a
 * caption behind, is not made, and what removes or copies a selected block takes its caption along.
 */

export const CAPTION_NUMBER_CLASS = 'stanza-caption-number';
/** The class of the word that an empty caption shows after its number, until it has text. */
export const CAPTION_PLACEHOLDER_CLASS = 'stanza-caption-placeholder';

/** Marks the transaction that adds an empty caption, with its position (B-542). */
export const NEW_CAPTION_META = 'stanza-new-caption';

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
    const side = captionSide(node);
    if (side === undefined) return;
    const owner = side === 'above' ? index + 1 : index - 1;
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
    if (child.isText) {
      text += child.text ?? '';
      return;
    }
    const { target, label } = child.attrs as { readonly target?: string; readonly label?: string };
    const number =
      child.type.name === 'numberRef' && target !== undefined ? numbers.get(target) : undefined;
    text += number ?? label ?? '';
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
  const owned = captionOwners(doc);
  doc.forEach((node, pos, index) => {
    const kind = owned.get(index)?.kind;
    if (kind === undefined) return;
    // An empty caption shows the number it gets once it has text, and what to type (B-482); the
    // captions after it keep theirs until then.
    const empty = node.content.size === 0;
    const count = counts[kind] + 1;
    if (!empty) counts[kind] = count;
    const { label, separator } = captionStyle(stylesheet, kind);
    const prefix = `${`${label} ${String(count)}`.trim()}${separator}`;
    if (empty) {
      found.push(
        Decoration.widget(
          pos + 1,
          (view) => {
            const span = view.dom.ownerDocument.createElement('span');
            span.className = CAPTION_PLACEHOLDER_CLASS;
            span.contentEditable = 'false';
            span.textContent = 'Caption';
            return span;
          },
          { side: 1, key: 'caption-placeholder', ignoreSelection: true },
        ),
      );
    }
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
 * would leave a second caption that belongs to nothing. At the start of a caption above its block
 * there is nothing to end: Enter makes a paragraph before it, as at the start of a heading (ADR 0198).
 */
function enterInCaption(
  state: EditorState,
  stylesheet: Stylesheet,
  dispatch: (tr: Transaction) => void,
): boolean {
  // A highlighted "Figure 2" or "Table 1" takes the Enter (item 220).
  if (numberSuggestionsAt(state, stylesheet)?.highlighted !== undefined) return false;
  const { $from, $to } = state.selection;
  if ($from.depth !== 1 || !isCaption($from.parent) || $from.parent !== $to.parent) {
    return false;
  }
  const paragraph = state.schema.nodes['paragraph'];
  if (paragraph === undefined) return false;
  const atStart = state.selection.empty && $from.parentOffset === 0;
  if (atStart && $from.parent.content.size > 0 && captionSide($from.parent) === 'above') {
    dispatch(state.tr.insert($from.before(), paragraph.create()).scrollIntoView());
    return true;
  }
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
 * goes (B-385). Left to the editor, the paragraph would go straight after the block, between the
 * block and its caption, which the schema refuses (ADR 0137), so Enter would do nothing.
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

/**
 * The range of the top-level block at `index` together with its caption, when it has one. The
 * schema keeps a caption next to its block (ADR 0137), so what removes the block takes this range.
 */
export function rangeWithCaption(
  doc: EditorNode,
  index: number,
): { readonly from: number; readonly to: number } | undefined {
  const caption = captionIndex(doc, index);
  if (caption === undefined) return undefined;
  const first = Math.min(index, caption);
  const last = Math.max(index, caption);
  let from = 0;
  for (let child = 0; child < first; child += 1) from += doc.child(child).nodeSize;
  let to = from;
  for (let child = first; child <= last; child += 1) to += doc.child(child).nodeSize;
  return { from, to };
}

/**
 * The top-level block that is selected as a whole: a figure or view, or a table whose cells are
 * all selected, which is how a selected table is held.
 */
function selectedBlock(state: EditorState): number | undefined {
  const { selection } = state;
  if (selection instanceof NodeSelection && selection.$from.depth === 0) {
    return selection.$from.index(0);
  }
  if (selection instanceof CellSelection && selection.isRowSelection()) {
    const table = selection.$anchorCell.node(-1);
    const whole = selection.isColSelection() && selection.$anchorCell.depth === 2;
    return whole && table.type.name === 'table' ? selection.$anchorCell.index(0) : undefined;
  }
  return undefined;
}

/** The range of a selected top-level block together with its caption, when it has one. */
export function selectedWithCaption(
  state: EditorState,
): { readonly from: number; readonly to: number } | undefined {
  const index = selectedBlock(state);
  return index === undefined ? undefined : rangeWithCaption(state.doc, index);
}

/**
 * Text typed on a selected block that holds no text, a figure, view or break, goes into a new
 * paragraph before it, and before its caption when that is drawn above it, with the cursor after
 * the text (ADR 0138). The block stays, where the editor would replace it with the text, or refuse
 * the text when the block has a caption.
 */
export function typeBeforeBlock(
  state: EditorState,
  text: string,
  dispatch: (tr: Transaction) => void,
): boolean {
  const { selection } = state;
  if (!(selection instanceof NodeSelection) || selection.$from.depth !== 0) return false;
  if (!selection.node.isAtom || selection.node.isInline) return false;
  const paragraph = state.schema.nodes['paragraph'];
  if (paragraph === undefined || text === '') return false;
  const index = selection.$from.index(0);
  const at = Math.min(selection.from, rangeWithCaption(state.doc, index)?.from ?? selection.from);
  const tr = state.tr.insert(at, paragraph.create(null, state.schema.text(text)));
  tr.setSelection(TextSelection.create(tr.doc, at + 1 + text.length)).scrollIntoView();
  dispatch(tr);
  return true;
}

/** Delete or Backspace on a selected block with a caption removes both (ADR 0137). */
export function deleteWithCaption(
  state: EditorState,
  dispatch: (tr: Transaction) => void,
): boolean {
  const range = selectedWithCaption(state);
  if (range === undefined) return false;
  dispatch(state.tr.delete(range.from, range.to).scrollIntoView());
  return true;
}

/**
 * Backspace at the start of a caption takes its label away: the caption becomes a paragraph with
 * its text (B-440), as a list item becomes one. Its number and label are drawn, never typed, so
 * there is nothing else to delete there.
 */
export function captionToParagraph(
  state: EditorState,
  dispatch: (tr: Transaction) => void,
): boolean {
  const { selection, schema } = state;
  const paragraph = schema.nodes['paragraph'];
  if (!selection.empty || paragraph === undefined) return false;
  const { $from } = selection;
  if (!isCaption($from.parent) || $from.parentOffset !== 0) return false;
  const at = $from.before();
  const index = $from.index(-1);
  if (!$from.node(-1).canReplaceWith(index, index + 1, paragraph)) return false;
  dispatch(state.tr.setNodeMarkup(at, paragraph).scrollIntoView());
  return true;
}

/**
 * Copy and cut of a selected block with a caption take the caption too, so that it is pasted with
 * its block; alone, the block would be pasted without it and the cut could not remove it.
 */
function copyWithCaption(view: EditorView, event: ClipboardEvent, cut: boolean): boolean {
  const range = selectedWithCaption(view.state);
  if (range === undefined || event.clipboardData === null) return false;
  const { dom, text } = view.serializeForClipboard(view.state.doc.slice(range.from, range.to));
  event.preventDefault();
  event.clipboardData.clearData();
  event.clipboardData.setData('text/html', dom.innerHTML);
  event.clipboardData.setData('text/plain', text);
  if (cut && view.editable) view.dispatch(view.state.tr.delete(range.from, range.to));
  return true;
}

/** The position of a caption that was just added, until the next edit. */
const newCaptionKey = new PluginKey<number | undefined>('stanza-new-caption');

/**
 * Takes back an empty caption that was just added (B-542). The file has no empty caption, so the
 * history of the document in VS Code has no step for it. The block of the caption gets the cursor.
 */
export function takeBackCaption(state: EditorState, dispatch: (tr: Transaction) => void): boolean {
  const at = newCaptionKey.getState(state);
  const caption = at === undefined ? null : state.doc.nodeAt(at);
  if (at === undefined || caption === null || caption.content.size > 0) return false;
  const side = captionSide(caption);
  if (side === undefined) return false;
  const tr = state.tr.delete(at, at + caption.nodeSize);
  const $at = tr.doc.resolve(at);
  const block = side === 'above' ? $at.nodeAfter : $at.nodeBefore;
  const pos = side === 'above' ? at : at - (block?.nodeSize ?? 0);
  tr.setSelection(
    block !== null && block.type.name !== 'table'
      ? NodeSelection.create(tr.doc, pos)
      : TextSelection.near(tr.doc.resolve(pos + 1)),
  );
  dispatch(tr.scrollIntoView());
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
      Backspace: ({ editor }) => {
        const dispatch = (tr: Transaction): void => {
          editor.view.dispatch(tr);
        };
        return (
          deleteWithCaption(editor.state, dispatch) || captionToParagraph(editor.state, dispatch)
        );
      },
      Delete: ({ editor }) =>
        deleteWithCaption(editor.state, (tr) => {
          editor.view.dispatch(tr);
        }),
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
      new Plugin<number | undefined>({
        key: newCaptionKey,
        state: {
          init: () => undefined,
          apply: (tr, at) => {
            const added: unknown = tr.getMeta(NEW_CAPTION_META);
            if (typeof added === 'number') return added;
            if (at === undefined || !tr.docChanged) return at;
            // What the editor adds to an edit itself is no edit of the author.
            return tr.getMeta('appendedTransaction') === undefined ? undefined : tr.mapping.map(at);
          },
        },
      }),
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
          handleTextInput: (view, _from, _to, text) =>
            view.editable &&
            typeBeforeBlock(view.state, text, (tr) => {
              view.dispatch(tr);
            }),
          handleDOMEvents: {
            copy: (view, event) => copyWithCaption(view, event, false),
            cut: (view, event) => copyWithCaption(view, event, true),
          },
        },
      }),
    ];
  },
});
