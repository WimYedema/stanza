import {
  VARIANT_MARKS,
  isNodeId,
  parseRowTarget,
  parseReferenceLink,
  breakStyles,
  isStyleName,
  markAllowed,
  markState,
  resolveLink,
  type LinkSchemes,
  maxHeadingLevel,
  type DeclareVariantFix,
  type FigureSize,
  type HeadingLevel,
  type RecordType,
  type StyleName,
  type Stylesheet,
  type VariantMark,
  VIEW_STANZA_KIND,
} from '@stanza/core';
import { getMarkRange } from '@tiptap/core';
import { toggleMark } from '@tiptap/pm/commands';
import type { Node as EditorNode, NodeType } from '@tiptap/pm/model';
import { liftListItem, sinkListItem, wrapInList } from '@tiptap/pm/schema-list';
import { NodeSelection, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import {
  addColumnAfter,
  addColumnBefore,
  addRowAfter,
  addRowBefore,
  deleteColumn,
  deleteRow,
  deleteTable,
  isInTable,
  selectedRect,
} from '@tiptap/pm/tables';
import { introducedViolations, textStyle } from './block-styles.js';
import { recordsIn } from './records-source.js';
import { afterBlockAndCaption, captionIndex, captionPositions } from './captions.js';
import { BREAK_REPEATED_MESSAGE } from './breaks.js';
import { FORM_STRUCTURE, cellText, formOf, matchFields } from './forms.js';
import { insertRecord, type EditorRecords } from './record-sections.js';
import { cellPlace, markActive, selectedBlocks, tableDepth, type Located } from './selection.js';

/**
 * The semantic commands of the editor (ADR 0023). A command is data, and says what to do and not how
 * it looks: the look comes from styles. Each one is planned against the current state, checked
 * against the rules of the stylesheet, and only then applied, so a refused command changes nothing.
 */

export type EditorCommand =
  | { readonly type: 'toggle-mark'; readonly mark: 'strong' | 'emphasis' | 'code' }
  | { readonly type: 'set-link'; readonly href: string }
  /**
   * A reference to a block (ADR 0068, 0069), or to a row of a table as `<table ID>/<key>` (ADR
   * 0121): the selected text becomes a link to `#id` and keeps its text; with nothing selected,
   * `text` is inserted as the link.
   */
  | {
      readonly type: 'set-reference';
      readonly id: string;
      readonly text: string;
      /** Text that stands just before the cursor and goes, such as the `@` that opened the list. */
      readonly replaces?: string;
    }
  /**
   * A reference whose text Stanza computes (ADR 0102): an atom that shows the number of a figure
   * or table, "Figure 3", in place of the selection or at the cursor. `label` names it in the file.
   */
  | {
      readonly type: 'insert-number-reference';
      readonly target: string;
      readonly label: string;
      /** Text that stands just before the cursor and goes, such as the `@` that opened the list. */
      readonly replaces?: string;
    }
  | { readonly type: 'remove-link' }
  | { readonly type: 'toggle-character-style'; readonly style: StyleName }
  | { readonly type: 'set-heading'; readonly level: HeadingLevel }
  | { readonly type: 'set-paragraph' }
  | { readonly type: 'set-style'; readonly style: StyleName | null }
  | { readonly type: 'toggle-list'; readonly kind: 'bulleted' | 'numbered' }
  | { readonly type: 'sink-list-item' }
  | { readonly type: 'lift-list-item' }
  /**
   * A heading one level up (`out`) or down (`in`) with every heading of its section, or a list item
   * one level out or in with the items nested in it (item 327). One step of the history.
   */
  | { readonly type: 'move-level'; readonly direction: 'out' | 'in' }
  | { readonly type: 'toggle-code-block'; readonly language?: string }
  | { readonly type: 'insert-stanza-block'; readonly kind: string; readonly text: string }
  /** A break after the block at the cursor (ADR 0117), with a paragraph after it for the cursor. */
  | { readonly type: 'insert-break' }
  | { readonly type: 'insert-table'; readonly columns: number; readonly rows: number }
  /**
   * A figure (ADR 0102) after the top-level block of the selection, which is then selected. It needs
   * alt text unless it is decorative.
   */
  | {
      readonly type: 'insert-figure';
      readonly src: string;
      readonly alt: string;
      readonly decorative?: boolean;
      readonly size?: FigureSize;
    }
  /**
   * A Mermaid diagram (ADR 0104), placed and selected as a new figure is. It is drawn from its
   * source, so it has no image; it needs alt text as a figure does.
   */
  | {
      readonly type: 'insert-diagram';
      readonly mermaid: string;
      readonly alt: string;
      readonly decorative?: boolean;
      readonly size?: FigureSize;
    }
  /**
   * Gives the selected figure, or the top-level table of the cursor, a caption (ADR 0102): a
   * paragraph of the style `caption` after it, with the cursor in it. Where it has one already, the
   * cursor goes there.
   */
  | { readonly type: 'insert-caption' }
  /**
   * Changes the selected figure; what is left out stays. The figure keeps its ID. `mermaid` is the
   * source of a diagram, and only a diagram has one.
   */
  | {
      readonly type: 'set-figure';
      readonly src?: string;
      readonly mermaid?: string;
      readonly alt?: string;
      readonly decorative?: boolean;
      readonly size?: FigureSize;
    }
  /**
   * Changes the YAML of the selected view (ADR 0111), as the inspector writes it from its form.
   * The view keeps its ID, style and caption.
   */
  | { readonly type: 'set-view'; readonly text: string }
  | { readonly type: 'add-row'; readonly where: 'before' | 'after' }
  | { readonly type: 'add-column'; readonly where: 'before' | 'after' }
  | { readonly type: 'delete-row' }
  | { readonly type: 'delete-column' }
  | { readonly type: 'delete-table' }
  /** A form of a record type, a row per field with its label (ADR 0113). */
  | { readonly type: 'insert-form'; readonly recordType: RecordType }
  /** The table at the cursor as a form, its labels the fields of the record type (ADR 0113). */
  | { readonly type: 'turn-into-form'; readonly recordType: RecordType }
  /**
   * A record in a section (ADR 0118): a heading of the records' level with the list of fields of
   * its type and the next number of its sequence, after the record at the cursor.
   */
  | { readonly type: 'insert-record'; readonly records: EditorRecords };

export type RefusalReason =
  /** A mark that the style of the text does not allow. */
  | 'mark-not-allowed'
  /** A change of style or kind that would leave marks the new style does not allow. */
  | 'marks-not-allowed'
  /** A heading that would be more than one level deeper than the heading before it. */
  | 'heading-level'
  | 'unknown-style'
  | 'header-row'
  | 'invalid-argument'
  /** A break next to a break (ADR 0117): one separates two parts. */
  | 'break-repeated'
  /** Nothing to apply the command to at the selection. */
  | 'not-applicable';

export type CommandResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reason: RefusalReason;
      readonly message: string;
      /** What the stylesheet needs for the command to be possible. The person editing decides. */
      readonly fix?: DeclareVariantFix;
      /**
       * The mark is left off on purpose in `from`, the style or a base (ADR 0107). There is no fix
       * then: undoing that decision is for the style editor.
       */
      readonly leftOff?: LeftOff;
    };

/** A mark that a style leaves off on purpose: `from` is where the `false` is written. */
export interface LeftOff {
  readonly style: StyleName;
  readonly mark: VariantMark;
  readonly from: StyleName;
}

type Refusal = Extract<CommandResult, { ok: false }>;
type Plan = { readonly transactions: readonly Transaction[] } | Refusal;

const refuse = (reason: RefusalReason, message: string, fix?: DeclareVariantFix): Refusal => ({
  ok: false,
  reason,
  message,
  ...(fix !== undefined ? { fix } : {}),
});

/**
 * The refusal of a mark that a style does not offer: with the Declare variant fix when the mark is
 * undeclared, and with where it is left off when that is on purpose (ADR 0107).
 */
function refuseMark(
  stylesheet: Stylesheet,
  reason: 'mark-not-allowed' | 'marks-not-allowed',
  message: string,
  style: StyleName,
  mark: VariantMark,
): Refusal {
  const state = markState(stylesheet, style, mark);
  if (state.state === 'left-off') {
    return { ok: false, reason, message, leftOff: { style, mark, from: state.from } };
  }
  return refuse(reason, message, { kind: 'declare-variant', style, mark });
}
const done = (...transactions: Transaction[]): Plan => ({ transactions });
const isRefusal = (plan: Plan): plan is Refusal => 'ok' in plan;

/** Web pages, mail, project references and configured scheme links. */
export function isAllowedHref(href: string, schemes: LinkSchemes = {}): boolean {
  const text = href.trim();
  const hasControl = Array.from(text).some((char) => {
    const code = char.charCodeAt(0);
    return code < 0x20 || code === 0x7f;
  });
  if (text === '' || hasControl || /\s/.test(text)) return false;
  if (text.startsWith('#')) return text.length > 1;
  if (parseReferenceLink(text) !== undefined) return true;
  if (/^(https?|mailto):\S+/i.test(text)) return true;
  return /^[a-z][a-z0-9+.-]*:/i.test(text) && resolveLink(text, schemes).ok;
}

/** The ID of a block, which a change of kind keeps. */
const idOf = (node: EditorNode): unknown => node.attrs['id'];

/** Runs a command of ProseMirror against a state and returns what it would do. */
function fromCommand(
  state: EditorState,
  command: (state: EditorState, dispatch: (tr: Transaction) => void) => boolean,
  failure: string,
): Plan {
  const captured: Transaction[] = [];
  const ok = command(state, (tr) => captured.push(tr));
  return ok ? { transactions: captured } : refuse('not-applicable', failure);
}

function listDepth(state: EditorState): number {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const name = $from.node(depth).type.name;
    if (name === 'bulletList' || name === 'orderedList') return depth;
  }
  return -1;
}

const NO_BLOCK = 'Put the cursor in a block of text.';

/**
 * The same state with no plugins, to try a change on. The plugins give IDs and send notices, which
 * must happen once, when the change is made for real.
 */
const withoutPlugins = (state: EditorState): EditorState => state.reconfigure({ plugins: [] });

function planToggleMark(
  state: EditorState,
  mark: 'strong' | 'emphasis' | 'code',
  stylesheet: Stylesheet,
): Plan {
  const type = state.schema.marks[mark];
  const blocks = selectedBlocks(state);
  const first = blocks[0];
  if (type === undefined || first === undefined) return refuse('not-applicable', NO_BLOCK);
  const { selection } = state;
  const has = markActive(state, type);
  if (!has) {
    if (blocks.some(({ node }) => node.type.name === 'codeBlock')) {
      return refuse('mark-not-allowed', 'Code blocks take no marks.');
    }
    // At a cursor the mark is only remembered for typing, so no change shows the problem later.
    const style = textStyle(state.doc, first.pos, first.node, stylesheet, recordsIn(state));
    if (selection.empty && style !== undefined && !markAllowed(stylesheet, style, mark)) {
      return refuseMark(
        stylesheet,
        'mark-not-allowed',
        `The style "${style}" does not allow ${mark}.`,
        style,
        mark,
      );
    }
  }
  return fromCommand(state, toggleMark(type), NO_BLOCK);
}

function planLink(state: EditorState, href: string, schemes: LinkSchemes = {}): Plan {
  const type = state.schema.marks['link'];
  if (type === undefined) return refuse('not-applicable', NO_BLOCK);
  if (!isAllowedHref(href, schemes)) {
    const target = resolveLink(href.trim(), schemes);
    return refuse(
      'invalid-argument',
      !target.ok
        ? target.message
        : 'A link goes to a web page (http or https), a mail address, a block (#id), a relative .stanza.md document, or a configured scheme://id.',
    );
  }
  // A cursor in a link changes where the whole link goes.
  const inLink = state.selection.empty ? getMarkRange(state.selection.$from, type) : undefined;
  if (state.selection.empty && inLink === undefined) {
    return refuse('not-applicable', 'Select the text to link.');
  }
  if (selectedBlocks(state).some(({ node }) => node.type.name === 'codeBlock')) {
    return refuse('mark-not-allowed', 'Code blocks take no marks.');
  }
  const tr = state.tr;
  const mark = type.create({ href: href.trim() });
  if (inLink !== undefined) tr.addMark(inLink.from, inLink.to, mark);
  else {
    for (const range of state.selection.ranges) tr.addMark(range.$from.pos, range.$to.pos, mark);
  }
  return done(tr);
}

function planReference(
  state: EditorState,
  id: string,
  text: string,
  replaces: string | undefined,
): Plan {
  // A row of a table of a record type is `<table ID>/<key>` (ADR 0121).
  if (!isNodeId(id) && parseRowTarget(id) === undefined) {
    return refuse('invalid-argument', 'A reference needs the ID of a block, or a row of a table.');
  }
  if (!state.selection.empty) return planLink(state, `#${id}`);
  const type = state.schema.marks['link'];
  const { parent } = state.selection.$from;
  if (type === undefined || !parent.isTextblock) return refuse('not-applicable', NO_BLOCK);
  if (parent.type.name === 'codeBlock')
    return refuse('mark-not-allowed', 'Code blocks take no marks.');
  if (text.trim() === '' || /[\r\n]/.test(text)) {
    return refuse('invalid-argument', 'A reference needs text on one line.');
  }
  const link = state.schema.text(text, [type.create({ href: `#${id}` })]);
  const { $from } = state.selection;
  const length = replaces?.length ?? 0;
  const before = parent.textBetween(Math.max(0, $from.parentOffset - length), $from.parentOffset);
  // One step of the history: the text goes and the reference comes.
  const from = length > 0 && before === replaces ? $from.pos - length : $from.pos;
  return done(state.tr.replaceWith(from, $from.pos, link));
}

function planRemoveLink(state: EditorState): Plan {
  const type = state.schema.marks['link'];
  if (type === undefined) return refuse('not-applicable', NO_BLOCK);
  const tr = state.tr;
  if (state.selection.empty) {
    const range = getMarkRange(state.selection.$from, type);
    if (range === undefined) return refuse('not-applicable', 'Put the cursor in a link.');
    tr.removeMark(range.from, range.to, type);
  } else {
    for (const range of state.selection.ranges) {
      tr.removeMark(range.$from.pos, range.$to.pos, type);
    }
  }
  return tr.docChanged ? done(tr) : refuse('not-applicable', 'There is no link in the selection.');
}

function planCharacterStyle(state: EditorState, name: StyleName, stylesheet: Stylesheet): Plan {
  const type = state.schema.marks['style'];
  if (type === undefined) return refuse('not-applicable', NO_BLOCK);
  if (!stylesheet.characterStyles.has(name)) {
    return refuse('unknown-style', `"${name}" is not a character style of the stylesheet.`);
  }
  const mark = type.create({ name });
  const { selection } = state;
  const has = selection.empty
    ? mark.isInSet(state.storedMarks ?? selection.$from.marks())
    : selection.ranges.some((range) => {
        let found = false;
        state.doc.nodesBetween(range.$from.pos, range.$to.pos, (node) => {
          if (node.isText && mark.isInSet(node.marks)) found = true;
        });
        return found;
      });
  const tr = state.tr;
  if (!has && selectedBlocks(state).some(({ node }) => node.type.name === 'codeBlock')) {
    return refuse('mark-not-allowed', 'Code blocks take no marks.');
  }
  if (selection.empty) {
    if (has) tr.removeStoredMark(mark);
    else tr.addStoredMark(mark);
    return done(tr);
  }
  for (const range of selection.ranges) {
    if (has) tr.removeMark(range.$from.pos, range.$to.pos, mark);
    else tr.addMark(range.$from.pos, range.$to.pos, mark);
  }
  return done(tr);
}

/** The blocks to change kind: paragraphs and headings, where the parent accepts the new kind. */
function retypeable(
  state: EditorState,
  kinds: readonly string[],
  to: string,
): { readonly blocks: readonly Located[]; readonly type: NodeType } | Refusal {
  const blocks = selectedBlocks(state);
  const type = state.schema.nodes[to];
  if (type === undefined || blocks.length === 0) return refuse('not-applicable', NO_BLOCK);
  for (const { node, pos } of blocks) {
    const $pos = state.doc.resolve(pos);
    if (
      !kinds.includes(node.type.name) ||
      !$pos.parent.canReplaceWith($pos.index(), $pos.index() + 1, type)
    ) {
      return refuse('not-applicable', `This cannot be a ${to} here.`);
    }
  }
  return { blocks, type };
}

/** The level of the last heading before a top-level block, or undefined where there is none. */
function headingBefore(state: EditorState, pos: number): HeadingLevel | undefined {
  for (let index = state.doc.resolve(pos).index(0) - 1; index >= 0; index -= 1) {
    const node = state.doc.child(index);
    const level: unknown = node.attrs['level'];
    if (node.type.name === 'heading' && typeof level === 'number') return level as HeadingLevel;
  }
  return undefined;
}

function planHeading(state: EditorState, level: HeadingLevel): Plan {
  const found = retypeable(state, ['paragraph', 'heading'], 'heading');
  if ('ok' in found) return found;
  const [first] = found.blocks;
  if (first !== undefined) {
    const previous = headingBefore(state, first.pos);
    const max = maxHeadingLevel(previous);
    const own: unknown = first.node.type.name === 'heading' ? first.node.attrs['level'] : undefined;
    // A heading is never refused for staying as deep as it is or for going up.
    if (level > max && !(typeof own === 'number' && level <= own)) {
      return refuse(
        'heading-level',
        previous === undefined
          ? 'The first heading of a document is level 1.'
          : `A heading here is at most level ${String(max)}, one deeper than the heading before it (level ${String(previous)}).`,
      );
    }
  }
  const tr = state.tr;
  for (const { node, pos } of found.blocks) {
    // Style names belong to a kind of block, so the new block has the default style.
    tr.setNodeMarkup(pos, found.type, { id: idOf(node), level, style: null });
  }
  return done(tr);
}

/** The depth of the list item at the cursor, and whether its list is inside another item. */
function listItemAt(state: EditorState): { readonly nested: boolean } | undefined {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const name = $from.node(depth).type.name;
    if (name === 'tableCell' || name === 'tableHeader') return undefined;
    if (name !== 'listItem') continue;
    for (let outer = depth - 1; outer > 0; outer -= 1) {
      if ($from.node(outer).type.name === 'listItem') return { nested: true };
    }
    return { nested: false };
  }
  return undefined;
}

/**
 * A heading and its section one level up or down, or a list item with its nested items (item 327).
 * The section of a heading runs to the next heading of the same or a higher level. Going down is
 * refused where the heading would be more than one level deeper than the heading before it, as
 * `set-heading` refuses it, or where a heading of the section would go past level 6; going up is
 * refused for a level 1 heading. A named style stays: no style is tied to a level.
 */
function planMoveLevel(state: EditorState, direction: 'out' | 'in'): Plan {
  const item = state.schema.nodes['listItem'];
  const inList = listItemAt(state);
  if (item !== undefined && inList !== undefined) {
    if (direction === 'in') {
      return fromCommand(
        state,
        sinkListItem(item),
        'The first item of a list cannot go in a level.',
      );
    }
    if (!inList.nested) {
      return refuse('not-applicable', 'The item is at the outer level of its list already.');
    }
    return fromCommand(state, liftListItem(item), 'Put the cursor in a list item.');
  }
  const { $from } = state.selection;
  const heading = $from.depth === 1 ? $from.parent : undefined;
  const own: unknown = heading?.attrs['level'];
  if (heading?.type.name !== 'heading' || typeof own !== 'number') {
    return refuse('not-applicable', 'Put the cursor in a heading or a list item.');
  }
  const start = $from.index(0);
  const section: { readonly pos: number; readonly level: number }[] = [];
  let pos = $from.before(1);
  for (let index = start; index < state.doc.childCount; index += 1) {
    const node = state.doc.child(index);
    const level: unknown = node.attrs['level'];
    if (node.type.name === 'heading' && typeof level === 'number') {
      if (index > start && level <= own) break;
      section.push({ pos, level });
    }
    pos += node.nodeSize;
  }
  if (direction === 'out' && own === 1) {
    return refuse('heading-level', 'A level 1 heading cannot go up a level.');
  }
  if (direction === 'in') {
    const previous = headingBefore(state, $from.before(1));
    if (own + 1 > maxHeadingLevel(previous)) {
      return refuse(
        'heading-level',
        previous === undefined
          ? 'The first heading of a document is level 1.'
          : `A heading here is at most level ${String(maxHeadingLevel(previous))}, one deeper than the heading before it (level ${String(previous)}).`,
      );
    }
    if (section.some(({ level }) => level >= 6)) {
      return refuse('heading-level', 'A heading of this section is level 6, the deepest there is.');
    }
  }
  const step = direction === 'in' ? 1 : -1;
  const tr = state.tr;
  for (const { pos: at, level } of section) tr.setNodeAttribute(at, 'level', level + step);
  return done(tr);
}

function planParagraph(state: EditorState): Plan {
  const found = retypeable(state, ['paragraph', 'heading'], 'paragraph');
  if ('ok' in found) return found;
  const tr = state.tr;
  for (const { node, pos } of found.blocks) {
    if (node.type.name === 'heading') {
      tr.setNodeMarkup(pos, found.type, { id: idOf(node), style: null });
    } else if (node.attrs['style'] !== null) {
      // The paragraph of the default style, like Normal in Word.
      tr.setNodeAttribute(pos, 'style', null);
    }
  }
  return done(tr);
}

function planStyle(state: EditorState, style: StyleName | null, stylesheet: Stylesheet): Plan {
  // A selected break takes a break style (ADR 0117).
  const { selection } = state;
  if (selection instanceof NodeSelection && selection.node.type.name === 'break') {
    if (style !== null && !breakStyles(stylesheet).has(style)) {
      return refuse('unknown-style', `"${style}" is not a break style of the stylesheet.`);
    }
    return done(state.tr.setNodeAttribute(selection.from, 'style', style));
  }
  const blocks = selectedBlocks(state);
  if (blocks.length === 0) return refuse('not-applicable', NO_BLOCK);
  const places = blocks.map(({ pos }) => cellPlace(state.doc.resolve(pos)));
  if (places.includes('inside')) {
    return refuse(
      'not-applicable',
      'A list in a table cell takes the cell style of the table. Put the cursor in the text of the cell.',
    );
  }
  const cells = blocks.filter((_block, index) => places[index] === 'cell');
  const tr = state.tr;
  if (cells.length > 0) {
    if (cells.length !== blocks.length) {
      return refuse('not-applicable', 'Select text blocks or table cells, not both.');
    }
    if (style !== null && !stylesheet.tableStyles.has(style)) {
      return refuse('unknown-style', `"${style}" is not a table style of the stylesheet.`);
    }
    const tables = new Set(
      cells.map(({ pos }) => {
        const $pos = state.doc.resolve(pos);
        return $pos.before(tableDepth($pos));
      }),
    );
    for (const pos of tables) tr.setNodeAttribute(pos, 'style', style);
    return done(tr);
  }
  if (style !== null && !stylesheet.paragraphStyles.has(style)) {
    return refuse('unknown-style', `"${style}" is not a paragraph style of the stylesheet.`);
  }
  for (const { pos } of blocks) tr.setNodeAttribute(pos, 'style', style);
  return done(tr);
}

function planList(state: EditorState, kind: 'bulleted' | 'numbered'): Plan {
  const listType = state.schema.nodes[kind === 'bulleted' ? 'bulletList' : 'orderedList'];
  const itemType = state.schema.nodes['listItem'];
  if (listType === undefined || itemType === undefined) {
    return refuse('not-applicable', NO_BLOCK);
  }
  const depth = listDepth(state);
  if (depth < 0) return fromCommand(state, wrapInList(listType), 'A list cannot be made here.');
  const list = state.selection.$from.node(depth);
  if (list.type !== listType) {
    return done(state.tr.setNodeMarkup(state.selection.$from.before(depth), listType, list.attrs));
  }
  // The same kind again takes the item out of its list, through every level. The steps are one
  // transaction, so that no plugin runs between them and changes the document under the plan.
  let current = withoutPlugins(state);
  let combined: Transaction | undefined;
  for (let step = 0; step < 32 && listDepth(current) >= 0; step += 1) {
    const captured: Transaction[] = [];
    if (!liftListItem(itemType)(current, (tr) => captured.push(tr))) break;
    const [tr] = captured;
    if (tr === undefined) break;
    if (combined === undefined) combined = tr;
    else {
      for (const next of tr.steps) combined.step(next);
      combined.setSelection(tr.selection);
    }
    current = current.apply(tr);
  }
  return combined === undefined ? refuse('not-applicable', NO_BLOCK) : done(combined);
}

function planCodeBlock(state: EditorState, language: string | undefined): Plan {
  const blocks = selectedBlocks(state);
  const code = state.schema.nodes['codeBlock'];
  const paragraph = state.schema.nodes['paragraph'];
  if (code === undefined || paragraph === undefined || blocks.length === 0) {
    return refuse('not-applicable', NO_BLOCK);
  }
  const tr = state.tr;
  if (blocks.every(({ node }) => node.type === code)) {
    for (const { node, pos } of blocks)
      tr.setNodeMarkup(pos, paragraph, { id: idOf(node), style: null });
    return done(tr);
  }
  for (const { node, pos } of blocks) {
    if (node.type === code) continue;
    const $pos = state.doc.resolve(pos);
    if (
      node.type !== paragraph ||
      !$pos.parent.canReplaceWith($pos.index(), $pos.index() + 1, code)
    ) {
      return refuse('not-applicable', 'Only a paragraph can become a code block.');
    }
    const marked = Array.from({ length: node.childCount }, (_, index) => node.child(index)).some(
      (child) => child.marks.length > 0,
    );
    if (marked) {
      return refuse(
        'marks-not-allowed',
        'Remove the marks of the text first: a code block takes none.',
      );
    }
    tr.setNodeMarkup(pos, code, { id: idOf(node), style: null, language: language ?? null });
  }
  return done(tr);
}

/** Puts a new block after the top-level block of the selection, or in place of an empty paragraph. */
function insertBlock(state: EditorState, block: EditorNode): Plan {
  const { $from } = state.selection;
  if ($from.depth === 0) return refuse('not-applicable', NO_BLOCK);
  const top = $from.node(1);
  const start = $from.before(1);
  const empty = top.type.name === 'paragraph' && top.content.size === 0 && top.attrs['id'] === null;
  // Never between a figure or table and its caption (ADR 0102).
  const after = afterBlockAndCaption(state.doc, $from.index(0));
  const tr = state.tr;
  if (empty) tr.replaceWith(start, start + top.nodeSize, block);
  else tr.insert(after, block);
  tr.setSelection(TextSelection.near(tr.doc.resolve(empty ? start : after), 1));
  return done(tr);
}

/**
 * A break after the top-level block at the cursor, and after its caption (ADR 0117), with an empty
 * paragraph after it that takes the cursor. An empty paragraph at the cursor becomes the break, as
 * Enter makes it. Never next to another break.
 */
function planBreak(state: EditorState): Plan {
  const breakType = state.schema.nodes['break'];
  const paragraph = state.schema.nodes['paragraph'];
  const { $from } = state.selection;
  if (breakType === undefined || paragraph === undefined || $from.depth === 0) {
    return refuse('not-applicable', NO_BLOCK);
  }
  const index = $from.index(0);
  const top = $from.node(1);
  const empty = top.type.name === 'paragraph' && top.content.size === 0;
  const start = $from.before(1);
  const after = afterBlockAndCaption(state.doc, index);
  const before = empty ? state.doc.maybeChild(index - 1) : state.doc.resolve(after).nodeBefore;
  const next = state.doc.resolve(empty ? start + top.nodeSize : after).nodeAfter;
  if (before?.type === breakType || next?.type === breakType) {
    return refuse('break-repeated', BREAK_REPEATED_MESSAGE);
  }
  const tr = state.tr;
  const at = empty ? start : after;
  const blocks = [breakType.create(), paragraph.create()];
  if (empty) tr.replaceWith(start, start + top.nodeSize, blocks);
  else tr.insert(after, blocks);
  tr.setSelection(TextSelection.create(tr.doc, at + 2));
  return done(tr.scrollIntoView());
}

function planNumberReference(
  state: EditorState,
  target: string,
  label: string,
  replaces: string | undefined,
): Plan {
  const type = state.schema.nodes['numberRef'];
  if (type === undefined) return refuse('not-applicable', NO_BLOCK);
  if (!isNodeId(target)) return refuse('invalid-argument', `"${target}" is not the ID of a block.`);
  const { $from, $to } = state.selection;
  if (!$from.parent.isTextblock || $from.parent.type.spec.code === true) {
    return refuse('not-applicable', 'Put the cursor in text: a code block takes no reference.');
  }
  // The marks of the text around it, but not a link or code: the reference is a link of its own.
  const marks = (state.storedMarks ?? $from.marks()).filter(
    (mark) => mark.type.name !== 'link' && mark.type.name !== 'code',
  );
  let from = $from.pos;
  if (
    replaces !== undefined &&
    state.selection.empty &&
    state.doc.textBetween(from - replaces.length, from) === replaces
  ) {
    from -= replaces.length;
  }
  const tr = state.tr.replaceWith(from, $to.pos, type.create({ target, label }, null, marks));
  tr.setSelection(TextSelection.create(tr.doc, from + 1));
  return done(tr);
}

/** The figure that is selected as a whole, as a click on it selects it. */
export function selectedFigure(state: EditorState): { node: EditorNode; pos: number } | undefined {
  const { selection } = state;
  return selection instanceof NodeSelection && selection.node.type.name === 'figure'
    ? { node: selection.node, pos: selection.from }
    : undefined;
}

/** The view that is selected as a whole (ADR 0111), as the inspector selects it. */
export function selectedView(state: EditorState): { node: EditorNode; pos: number } | undefined {
  const { selection } = state;
  return selection instanceof NodeSelection &&
    selection.node.type.name === 'stanzaBlock' &&
    selection.node.attrs['kind'] === VIEW_STANZA_KIND
    ? { node: selection.node, pos: selection.from }
    : undefined;
}

function planSetView(state: EditorState, text: string): Plan {
  const selected = selectedView(state);
  if (selected === undefined) return refuse('not-applicable', 'Select a view first.');
  if (selected.node.attrs['text'] === text)
    return refuse('not-applicable', 'The view is unchanged.');
  const tr = state.tr.setNodeMarkup(selected.pos, undefined, { ...selected.node.attrs, text });
  tr.setSelection(NodeSelection.create(tr.doc, selected.pos));
  return done(tr);
}

interface FigureFields {
  readonly src: string;
  /** The source of a diagram, in place of `src` (ADR 0104). */
  readonly mermaid?: string;
  readonly alt: string;
  readonly decorative: boolean;
  readonly size: FigureSize;
}

/** The same rules as the checks of the document, so that a figure is never made wrong. */
function figureProblem(fields: FigureFields): string | undefined {
  const diagram = fields.mermaid !== undefined;
  if (diagram && fields.mermaid.trim() === '') return 'A diagram needs its Mermaid source.';
  if (!diagram && fields.src.trim() === '') return 'A figure needs an image.';
  if (!fields.decorative && fields.alt.trim() === '') {
    return `Say what the ${diagram ? 'diagram' : 'image'} shows, or mark it as decorative.`;
  }
  return undefined;
}

const figureAttrs = (fields: FigureFields): Record<string, unknown> => ({
  ...(fields.mermaid !== undefined ? { mermaid: fields.mermaid, src: '' } : { src: fields.src }),
  // A decorative figure has no alt text (ADR 0102).
  alt: fields.decorative ? '' : fields.alt.trim(),
  decorative: fields.decorative ? true : null,
  size: fields.size === 'half' ? 'half' : null,
});

function planInsertFigure(
  state: EditorState,
  command: Extract<EditorCommand, { type: 'insert-figure' | 'insert-diagram' }>,
): Plan {
  const type = state.schema.nodes['figure'];
  if (type === undefined) return refuse('not-applicable', NO_BLOCK);
  const fields: FigureFields = {
    ...(command.type === 'insert-diagram'
      ? { src: '', mermaid: command.mermaid }
      : { src: command.src }),
    alt: command.alt,
    decorative: command.decorative === true,
    size: command.size ?? 'full',
  };
  const problem = figureProblem(fields);
  if (problem !== undefined) return refuse('invalid-argument', problem);
  // After the top-level block of the selection, or after the selected figure.
  const selected = selectedFigure(state);
  const { $from } = state.selection;
  if (selected === undefined && $from.depth === 0) return refuse('not-applicable', NO_BLOCK);
  const start = selected?.pos ?? $from.before(1);
  const block = selected?.node ?? $from.node(1);
  const empty =
    block.type.name === 'paragraph' && block.content.size === 0 && block.attrs['id'] === null;
  // Never between a figure or table and its caption (ADR 0102).
  const after = afterBlockAndCaption(state.doc, state.doc.resolve(start).index(0));
  const tr = state.tr;
  const figure = type.create(figureAttrs(fields));
  if (empty) tr.replaceWith(start, start + block.nodeSize, figure);
  else tr.insert(after, figure);
  tr.setSelection(NodeSelection.create(tr.doc, empty ? start : after));
  return done(tr);
}

/** The top-level figure or table that a caption would belong to, at the selection. */
function captionTarget(state: EditorState): { node: EditorNode; pos: number } | undefined {
  const figure = selectedFigure(state) ?? selectedView(state);
  if (figure !== undefined) return figure;
  const { $from } = state.selection;
  if ($from.depth === 0) return undefined;
  const top = $from.node(1);
  return top.type.name === 'table' ? { node: top, pos: $from.before(1) } : undefined;
}

function planInsertCaption(state: EditorState, stylesheet: Stylesheet): Plan {
  const paragraph = state.schema.nodes['paragraph'];
  const target = captionTarget(state);
  if (paragraph === undefined || target === undefined) {
    return refuse('not-applicable', 'Select a figure or a view, or put the cursor in a table.');
  }
  const caption = state.schema.nodes['caption'];
  if (caption === undefined) return refuse('not-applicable', NO_BLOCK);
  const positions = captionPositions(stylesheet);
  const owner = state.doc.resolve(target.pos).index(0);
  const existing = captionIndex(state.doc, owner);
  const tr = state.tr;
  if (existing !== undefined) {
    let start = 0;
    for (let index = 0; index < existing; index += 1) start += state.doc.child(index).nodeSize;
    tr.setSelection(TextSelection.create(tr.doc, start + state.doc.child(existing).nodeSize - 1));
    return done(tr);
  }
  // Where the stylesheet draws captions of this kind (ADR 0102); a view's are a table's (ADR 0111).
  const kind = target.node.type.name === 'figure' ? 'figure' : 'table';
  const side = positions[kind];
  const at = side === 'above' ? target.pos : target.pos + target.node.nodeSize;
  tr.insert(at, caption.create({ side }));
  tr.setSelection(TextSelection.create(tr.doc, at + 1));
  return done(tr);
}

function planSetFigure(
  state: EditorState,
  command: Extract<EditorCommand, { type: 'set-figure' }>,
): Plan {
  const selected = selectedFigure(state);
  if (selected === undefined) return refuse('not-applicable', 'Select a figure first.');
  const { attrs } = selected.node;
  // A diagram is drawn from its source (ADR 0104); it has no image to replace.
  const diagram = typeof attrs['mermaid'] === 'string';
  if (diagram && command.src !== undefined) {
    return refuse(
      'not-applicable',
      'A diagram is drawn from its source; it has no image to replace.',
    );
  }
  if (!diagram && command.mermaid !== undefined) {
    return refuse('not-applicable', 'Only a diagram has a Mermaid source.');
  }
  const decorative = command.decorative ?? attrs['decorative'] === true;
  const fields: FigureFields = {
    src: command.src ?? String(attrs['src']),
    ...(diagram ? { mermaid: command.mermaid ?? String(attrs['mermaid']) } : {}),
    alt: command.alt ?? String(attrs['alt']),
    decorative,
    size: command.size ?? (attrs['size'] === 'half' ? 'half' : 'full'),
  };
  const problem = figureProblem(fields);
  if (problem !== undefined) return refuse('invalid-argument', problem);
  const tr = state.tr.setNodeMarkup(selected.pos, undefined, {
    ...attrs,
    ...figureAttrs(fields),
  });
  tr.setSelection(NodeSelection.create(tr.doc, selected.pos));
  return done(tr);
}

const KIND = /^[a-z][a-z0-9-]*$/;

function planStanzaBlock(state: EditorState, kind: string, text: string): Plan {
  const type = state.schema.nodes['stanzaBlock'];
  if (type === undefined) return refuse('not-applicable', NO_BLOCK);
  if (!KIND.test(kind)) {
    return refuse(
      'invalid-argument',
      'The kind of a stanza block is lowercase letters, digits and hyphens.',
    );
  }
  return insertBlock(state, type.create({ kind, text }));
}

const MAX_COLUMNS = 20;
const MAX_ROWS = 200;

function planInsertTable(state: EditorState, columns: number, rows: number): Plan {
  const { table, tableRow, tableHeader, tableCell } = state.schema.nodes;
  if (
    table === undefined ||
    tableRow === undefined ||
    tableHeader === undefined ||
    tableCell === undefined
  ) {
    return refuse('not-applicable', NO_BLOCK);
  }
  if (!Number.isInteger(columns) || columns < 1 || columns > MAX_COLUMNS) {
    return refuse('invalid-argument', `A table has from 1 to ${String(MAX_COLUMNS)} columns.`);
  }
  if (!Number.isInteger(rows) || rows < 1 || rows > MAX_ROWS) {
    return refuse(
      'invalid-argument',
      `A table has from 1 to ${String(MAX_ROWS)} rows besides the header.`,
    );
  }
  const row = (cell: typeof tableCell): EditorNode | null => {
    const cells = Array.from({ length: columns }, () => cell.createAndFill());
    return cells.every((made) => made !== null) ? tableRow.create(null, cells) : null;
  };
  const head = row(tableHeader);
  const body = Array.from({ length: rows }, () => row(tableCell));
  if (head === null || body.some((made) => made === null))
    return refuse('not-applicable', NO_BLOCK);
  return insertBlock(state, table.create(null, [head, ...(body as EditorNode[])]));
}

/** A table of the label and value cells, the first row in header cells, as a form of a type. */
function formTable(
  state: EditorState,
  type: RecordType,
  rows: readonly (readonly [string, EditorNode | undefined])[],
  attrs: Record<string, unknown>,
): EditorNode | undefined {
  const { table, tableRow, tableHeader, tableCell, paragraph } = state.schema.nodes;
  if (
    table === undefined ||
    tableRow === undefined ||
    tableHeader === undefined ||
    tableCell === undefined ||
    paragraph === undefined
  ) {
    return undefined;
  }
  const made = rows.map(([label, value], index) => {
    const cell = index === 0 ? tableHeader : tableCell;
    return tableRow.create(null, [
      cell.create(null, paragraph.create(null, state.schema.text(label))),
      value === undefined
        ? cell.create(null, paragraph.create())
        : cell.create(null, value.content),
    ]);
  });
  return table.create({ ...attrs, form: type.name }, made);
}

function planInsertForm(state: EditorState, type: RecordType): Plan {
  if (type.fields.length === 0) {
    return refuse('invalid-argument', `The record type ${type.name} has no fields to fill in.`);
  }
  const form = formTable(
    state,
    type,
    type.fields.map((field) => [field.label, undefined] as const),
    {},
  );
  if (form === undefined) return refuse('not-applicable', NO_BLOCK);
  const plan = insertBlock(state, form);
  if (isRefusal(plan)) return plan;
  for (const tr of plan.transactions) tr.setMeta(FORM_STRUCTURE, true);
  return plan;
}

/**
 * A table of two columns as a form of a type (ADR 0113): every label names a field, by its name or
 * its label; the rows are put in the order of the type, with the labels of the fields, and a field
 * without a row gets one, empty.
 */
function planTurnIntoForm(state: EditorState, type: RecordType): Plan {
  if (!isInTable(state)) return refuse('not-applicable', NOT_IN_TABLE);
  const rect = selectedRect(state);
  const { table } = rect;
  if (formOf(table) !== undefined) return refuse('not-applicable', 'The table is a form already.');
  if (typeof table.attrs['recordType'] === 'string') {
    return refuse(
      'not-applicable',
      'The table holds records of a type, a row each; a form holds one record.',
    );
  }
  const rows: EditorNode[] = [];
  table.forEach((row) => rows.push(row));
  if (rows.some((row) => row.childCount !== 2)) {
    return refuse('not-applicable', 'A form has two columns: a label and a value.');
  }
  const labels = rows.map((row) => (row.firstChild === null ? '' : cellText(row.firstChild)));
  const fields = matchFields(labels, type);
  const unknown = labels.filter((_, index) => fields[index] === undefined);
  if (unknown.length > 0) {
    return refuse(
      'invalid-argument',
      `${unknown.map((label) => `"${label}"`).join(', ')} ${unknown.length === 1 ? 'names' : 'name'} no field of ${type.name}.`,
    );
  }
  const values = new Map(
    rows.map((row, index) => [fields[index]?.name ?? '', row.maybeChild(1) ?? undefined]),
  );
  const form = formTable(
    state,
    type,
    type.fields.map((field) => [field.label, values.get(field.name)] as const),
    table.attrs,
  );
  if (form === undefined) return refuse('not-applicable', NO_BLOCK);
  const pos = rect.tableStart - 1;
  const tr = state.tr.replaceWith(pos, pos + table.nodeSize, form).setMeta(FORM_STRUCTURE, true);
  tr.setSelection(TextSelection.near(tr.doc.resolve(pos + 1)));
  return done(tr);
}

const firstRowIsHeader = (table: EditorNode): boolean =>
  table.firstChild?.firstChild?.type.name === 'tableHeader';

const NOT_IN_TABLE = 'Put the cursor in a table.';

function planTable(state: EditorState, command: EditorCommand): Plan {
  if (!isInTable(state)) return refuse('not-applicable', NOT_IN_TABLE);
  const rect = selectedRect(state);
  const onHeader = rect.top === 0 && firstRowIsHeader(rect.table);
  const fail = 'This cannot be done here.';
  // The record type decides the rows of a form (ADR 0113); the form as a whole can go.
  if (formOf(rect.table) !== undefined && command.type !== 'delete-table') {
    return refuse(
      'not-applicable',
      'A form has a row for each field of its record type; its rows and columns stay as they are.',
    );
  }
  switch (command.type) {
    case 'add-row':
      if (command.where === 'before' && onHeader) {
        return refuse('header-row', 'A row cannot be added above the header row.');
      }
      return fromCommand(state, command.where === 'before' ? addRowBefore : addRowAfter, fail);
    case 'add-column':
      return fromCommand(
        state,
        command.where === 'before' ? addColumnBefore : addColumnAfter,
        fail,
      );
    case 'delete-row':
      if (onHeader) return refuse('header-row', 'The header row of a table cannot be deleted.');
      return fromCommand(state, deleteRow, 'The last row cannot be deleted. Delete the table.');
    case 'delete-column':
      return fromCommand(
        state,
        deleteColumn,
        'The last column cannot be deleted. Delete the table.',
      );
    default:
      return fromCommand(state, deleteTable, fail);
  }
}

function plan(
  state: EditorState,
  command: EditorCommand,
  stylesheet: Stylesheet,
  schemes: LinkSchemes,
): Plan {
  switch (command.type) {
    case 'toggle-mark':
      return planToggleMark(state, command.mark, stylesheet);
    case 'set-link':
      return planLink(state, command.href, schemes);
    case 'set-reference':
      return planReference(state, command.id, command.text, command.replaces);
    case 'remove-link':
      return planRemoveLink(state);
    case 'insert-number-reference':
      return planNumberReference(state, command.target, command.label, command.replaces);
    case 'toggle-character-style':
      return planCharacterStyle(state, command.style, stylesheet);
    case 'set-heading':
      return planHeading(state, command.level);
    case 'set-paragraph':
      return planParagraph(state);
    case 'set-style':
      return command.style !== null && !isStyleName(command.style)
        ? refuse('invalid-argument', `"${String(command.style)}" is not a style name.`)
        : planStyle(state, command.style, stylesheet);
    case 'toggle-list':
      return planList(state, command.kind);
    case 'sink-list-item': {
      const item = state.schema.nodes['listItem'];
      return item === undefined
        ? refuse('not-applicable', NO_BLOCK)
        : fromCommand(
            state,
            sinkListItem(item),
            'Put the cursor in a list item that has one before it.',
          );
    }
    case 'lift-list-item': {
      const item = state.schema.nodes['listItem'];
      return item === undefined
        ? refuse('not-applicable', NO_BLOCK)
        : fromCommand(state, liftListItem(item), 'Put the cursor in a list item.');
    }
    case 'move-level':
      return planMoveLevel(state, command.direction);
    case 'toggle-code-block':
      return planCodeBlock(state, command.language);
    case 'insert-stanza-block':
      return planStanzaBlock(state, command.kind, command.text);
    case 'insert-break':
      return planBreak(state);
    case 'insert-table':
      return planInsertTable(state, command.columns, command.rows);
    case 'insert-form':
      return planInsertForm(state, command.recordType);
    case 'turn-into-form':
      return planTurnIntoForm(state, command.recordType);
    case 'insert-record': {
      const made = insertRecord(state, command.records);
      return typeof made === 'string' ? refuse('not-applicable', made) : done(made);
    }
    case 'insert-figure':
    case 'insert-diagram':
      return planInsertFigure(state, command);
    case 'set-figure':
      return planSetFigure(state, command);
    case 'set-view':
      return planSetView(state, command.text);
    case 'insert-caption':
      return planInsertCaption(state, stylesheet);
    default:
      return planTable(state, command);
  }
}

const MARK_COMMANDS: ReadonlySet<EditorCommand['type']> = new Set([
  'toggle-mark',
  'set-link',
  'set-reference',
  'toggle-character-style',
]);

/** Plans a command and checks it against the stylesheet: what to do, or why not. */
function evaluate(
  state: EditorState,
  command: EditorCommand,
  stylesheet: Stylesheet,
  schemes: LinkSchemes,
): Plan {
  const planned = plan(state, command, stylesheet, schemes);
  if (isRefusal(planned)) return planned;
  let result = withoutPlugins(state);
  for (const tr of planned.transactions) result = result.apply(tr);
  const introduced = introducedViolations(state.doc, result.doc, stylesheet, recordsIn(state));
  const [first] = introduced;
  if (first === undefined) return planned;
  const marks = (style: StyleName): string =>
    VARIANT_MARKS.filter((mark: VariantMark) =>
      introduced.some((violation) => violation.style === style && violation.mark === mark),
    ).join(', ');
  return MARK_COMMANDS.has(command.type)
    ? refuseMark(
        stylesheet,
        'mark-not-allowed',
        `The style "${first.style}" does not allow ${marks(first.style)}.`,
        first.style,
        first.mark,
      )
    : refuseMark(
        stylesheet,
        'marks-not-allowed',
        `The text has marks that the style "${first.style}" does not allow: ${marks(first.style)}. Remove them first.`,
        first.style,
        first.mark,
      );
}

/** What `runCommand` would answer, with nothing changed. */
export function checkCommand(
  state: EditorState,
  command: EditorCommand,
  stylesheet: Stylesheet,
  schemes: LinkSchemes = {},
): CommandResult {
  const planned = evaluate(state, command, stylesheet, schemes);
  return isRefusal(planned) ? planned : { ok: true };
}

/**
 * Runs a command. It is refused, and changes nothing, when it would give a block a mark that its
 * style does not allow: a mark that the style does not offer (ADR 0006) is never added, and a
 * change of style or kind is not allowed to leave one behind. Marks that are already wrong are
 * left for validation, and removing a mark is always possible. A refusal that a declared variant
 * would remove carries that fix (ADR 0026).
 */
export function runCommand(
  state: EditorState,
  dispatch: (tr: Transaction) => void,
  command: EditorCommand,
  stylesheet: Stylesheet,
  schemes: LinkSchemes = {},
): CommandResult {
  const planned = evaluate(state, command, stylesheet, schemes);
  if (isRefusal(planned)) return planned;
  for (const tr of planned.transactions) dispatch(tr);
  return { ok: true };
}
