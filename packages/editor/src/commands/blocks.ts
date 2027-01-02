/**
 * The commands on blocks: headings, paragraph styles, lists and their levels, code blocks, breaks,
 * views and Stanza blocks.
 */
import {
  MAX_TOC_DEPTH,
  TOC_STANZA_KIND,
  breakStyles,
  levelsWithoutTocStyle,
  maxHeadingLevel,
  readTocOptions,
  tocStyleName,
  type ColumnAlign,
  type ColumnFill,
  type HeadingLevel,
  type NoteKind,
  type StyleName,
  type Stylesheet,
  VIEW_STANZA_KIND,
} from '@stanza/core';
import type { Node as EditorNode, NodeType } from '@tiptap/pm/model';
import { liftListItem, sinkListItem, wrapInList } from '@tiptap/pm/schema-list';
import {
  NodeSelection,
  Selection,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import { afterBlockAndCaption } from '../captions.js';
import { noteAt } from '../notes.js';
import { headingRecords } from '../records-source.js';
import { BREAK_REPEATED_MESSAGE } from '../breaks.js';
import { cellPlace, inNote, selectedBlocks, tableDepth, type Located } from '../selection.js';
import {
  NO_BLOCK,
  type Plan,
  type Refusal,
  done,
  fromCommand,
  keptOf,
  listDepth,
  refuse,
  withoutPlugins,
} from './plan.js';

/** The blocks to change kind, when all are of the given kinds, where the parent accepts the new kind. */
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

export function planHeading(state: EditorState, level: HeadingLevel): Plan {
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
    // Style names belong to a kind of block, so the new block has the default style. A heading that
    // makes the headings below it records says so at its new level too (ADR 0176).
    const records = headingRecords(node) ?? null;
    tr.setNodeMarkup(pos, found.type, { ...keptOf(node), level, style: null, records });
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
export function planMoveLevel(state: EditorState, direction: 'out' | 'in'): Plan {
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

export function planParagraph(state: EditorState): Plan {
  const found = retypeable(state, ['paragraph', 'heading', 'codeBlock'], 'paragraph');
  if ('ok' in found) return found;
  const tr = state.tr;
  for (const { node, pos } of found.blocks) {
    if (node.type.name !== 'paragraph') {
      tr.setNodeMarkup(pos, found.type, { ...keptOf(node), style: null });
    } else if (node.attrs['style'] !== null) {
      // The paragraph of the default style, like Normal in Word.
      tr.setNodeAttribute(pos, 'style', null);
    }
  }
  return done(tr);
}

export function planStyle(
  state: EditorState,
  style: StyleName | null,
  stylesheet: Stylesheet,
): Plan {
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

export function planList(state: EditorState, kind: 'bulleted' | 'numbered'): Plan {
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
      // The same document, but not the same object, which a selection must point at (B-520).
      combined.setSelection(Selection.fromJSON(combined.doc, tr.selection.toJSON()));
    }
    current = current.apply(tr);
  }
  return combined === undefined ? refuse('not-applicable', NO_BLOCK) : done(combined);
}

export function planCodeBlock(state: EditorState, language: string | undefined): Plan {
  const blocks = selectedBlocks(state);
  const code = state.schema.nodes['codeBlock'];
  const paragraph = state.schema.nodes['paragraph'];
  if (code === undefined || paragraph === undefined || blocks.length === 0) {
    return refuse('not-applicable', NO_BLOCK);
  }
  const tr = state.tr;
  if (blocks.every(({ node }) => node.type === code)) {
    for (const { node, pos } of blocks)
      tr.setNodeMarkup(pos, paragraph, { ...keptOf(node), style: null });
    return done(tr);
  }
  for (const { node, pos } of blocks) {
    if (node.type === code) continue;
    const $pos = state.doc.resolve(pos);
    // A note holds paragraphs and lists only (ADR 0157, B-442).
    if (inNote($pos)) return refuse('not-applicable', 'A note holds no code blocks.');
    // Nor does a list in a cell, whose items could hold one elsewhere (ADR 0048, B-518).
    if (cellPlace($pos) !== undefined) {
      return refuse('not-applicable', 'A table cell holds no code blocks.');
    }
    if (
      node.type !== paragraph ||
      !$pos.parent.canReplaceWith($pos.index(), $pos.index() + 1, code)
    ) {
      return refuse('not-applicable', 'Only a paragraph can become a code block.');
    }
    if (node.children.some((child) => !child.isText)) {
      return refuse(
        'not-applicable',
        'Remove the references from the text first: a code block holds only text.',
      );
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
    tr.setNodeMarkup(pos, code, { ...keptOf(node), style: null, language: language ?? null });
  }
  return done(tr);
}

/** Puts a new block after the top-level block of the selection, or in place of an empty paragraph. */
export function insertBlock(state: EditorState, block: EditorNode): Plan {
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
export function planBreak(state: EditorState): Plan {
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

/**
 * How many levels of headings a table of contents lists; undefined for any other block, also for a
 * list of figures, tables or terms, which has no levels.
 */
export function contentsDepthOf(node: EditorNode): number | undefined {
  if (node.type.name !== 'stanzaBlock' || node.attrs['kind'] !== TOC_STANZA_KIND) return undefined;
  const { depth, of, terms } = readTocOptions(String(node.attrs['text'])).options;
  return of === undefined && terms === undefined ? depth : undefined;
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

export function planSetView(state: EditorState, text: string): Plan {
  const selected = selectedView(state);
  if (selected === undefined) return refuse('not-applicable', 'Select a view first.');
  if (selected.node.attrs['text'] === text)
    return refuse('not-applicable', 'The view is unchanged.');
  const tr = state.tr.setNodeMarkup(selected.pos, undefined, { ...selected.node.attrs, text });
  tr.setSelection(NodeSelection.create(tr.doc, selected.pos));
  return done(tr);
}

/** Sets how many levels of headings the selected table of contents lists (ADR 0018). */
export function planContentsDepth(state: EditorState, depth: number, stylesheet: Stylesheet): Plan {
  const { selection } = state;
  const node = selection instanceof NodeSelection ? selection.node : undefined;
  const current = node === undefined ? undefined : contentsDepthOf(node);
  if (node === undefined || current === undefined) {
    return refuse('not-applicable', 'Select a table of contents first.');
  }
  if (!Number.isInteger(depth) || depth < 1 || depth > MAX_TOC_DEPTH) {
    return refuse(
      'invalid-argument',
      `A table of contents lists 1 to ${String(MAX_TOC_DEPTH)} levels of headings.`,
    );
  }
  const missing = levelsWithoutTocStyle(stylesheet, depth);
  if (missing.length > 0) {
    return refuse(
      'unknown-style',
      `The stylesheet has no style "${missing.map(tocStyleName).join('", "')}" for a table of contents.`,
    );
  }
  const text = `depth: ${String(depth)}`;
  if (node.attrs['text'] === text) {
    return refuse('not-applicable', 'The table of contents lists these levels already.');
  }
  const pos = selection.from;
  const tr = state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, text });
  tr.setSelection(NodeSelection.create(tr.doc, pos));
  return done(tr);
}

/**
 * Sets the alignment of a column of the table with an ID (ADR 0154), from the column's menu: the
 * other columns keep theirs, and a table whose columns are all `default` has no `align`.
 */
export function planColumnAlign(
  state: EditorState,
  table: string,
  column: number,
  align: ColumnAlign,
): Plan {
  let found: { node: EditorNode; pos: number } | undefined;
  state.doc.descendants((node, pos) => {
    if (found !== undefined) return false;
    if (node.type.name === 'table' && node.attrs['id'] === table) {
      found = { node, pos };
      return false;
    }
    return true;
  });
  if (found === undefined) return refuse('not-applicable', 'The table is not in the document.');
  const columns = found.node.firstChild?.childCount ?? 0;
  if (!Number.isInteger(column) || column < 0 || column >= columns) {
    return refuse('invalid-argument', 'The table has no such column.');
  }
  const before: unknown = found.node.attrs['align'];
  const current = Array.isArray(before) ? (before as ColumnAlign[]) : [];
  const next = Array.from({ length: columns }, (_, index) =>
    index === column ? align : (current[index] ?? 'default'),
  );
  const value = next.every((each) => each === 'default') ? null : next;
  if (JSON.stringify(value) === JSON.stringify(before ?? null)) {
    return refuse('not-applicable', 'The column is aligned so already.');
  }
  return done(state.tr.setNodeMarkup(found.pos, undefined, { ...found.node.attrs, align: value }));
}

/**
 * Makes a column of the table with an ID space to fill in by hand, or not (ADR 0172), from the
 * column's menu: the other columns keep theirs, and a table with none to fill in has no `fill`.
 */
export function planColumnFill(
  state: EditorState,
  table: string,
  column: number,
  byHand: boolean,
): Plan {
  let found: { node: EditorNode; pos: number } | undefined;
  state.doc.descendants((node, pos) => {
    if (found !== undefined) return false;
    if (node.type.name === 'table' && node.attrs['id'] === table) {
      found = { node, pos };
      return false;
    }
    return true;
  });
  if (found === undefined) return refuse('not-applicable', 'The table is not in the document.');
  if (found.node.attrs['form'] != null) {
    return refuse('not-applicable', 'A form has no columns to fill in by hand.');
  }
  const columns = found.node.firstChild?.childCount ?? 0;
  if (!Number.isInteger(column) || column < 0 || column >= columns) {
    return refuse('invalid-argument', 'The table has no such column.');
  }
  const before: unknown = found.node.attrs['fill'];
  const current = Array.isArray(before) ? (before as ColumnFill[]) : [];
  const next = Array.from({ length: columns }, (_, index): ColumnFill =>
    index === column ? (byHand ? 'by-hand' : 'none') : (current[index] ?? 'none'),
  );
  const value = next.every((each) => each === 'none') ? null : next;
  if (JSON.stringify(value) === JSON.stringify(before ?? null)) {
    return refuse(
      'not-applicable',
      byHand
        ? 'The column is to fill in by hand already.'
        : 'The column is not to fill in by hand.',
    );
  }
  return done(state.tr.setNodeMarkup(found.pos, undefined, { ...found.node.attrs, fill: value }));
}

/** Inserts an empty note of a kind after the block at the cursor, or in place of an empty one. */
export function planInsertNote(state: EditorState, kind: NoteKind): Plan {
  const note = state.schema.nodes['note'];
  const paragraph = state.schema.nodes['paragraph'];
  if (note === undefined || paragraph === undefined) return refuse('not-applicable', NO_BLOCK);
  return insertBlock(state, note.create({ kind }, paragraph.create()));
}

/** Changes the kind of the note the cursor is in (ADR 0157). */
export function planNoteKind(state: EditorState, kind: NoteKind): Plan {
  const at = noteAt(state);
  if (at === undefined) return refuse('not-applicable', 'Put the cursor in a note first.');
  if (at.kind === kind) return refuse('not-applicable', 'The note is of that kind already.');
  const node = state.doc.nodeAt(at.pos);
  if (node === null) return refuse('not-applicable', 'Put the cursor in a note first.');
  return done(state.tr.setNodeMarkup(at.pos, undefined, { ...node.attrs, kind }));
}

const KIND = /^[a-z][a-z0-9-]*$/;

export function planStanzaBlock(state: EditorState, kind: string, text: string): Plan {
  const type = state.schema.nodes['stanzaBlock'];
  if (type === undefined) return refuse('not-applicable', NO_BLOCK);
  if (!KIND.test(kind)) {
    return refuse(
      'invalid-argument',
      'The kind of a keimeno block is lowercase letters, digits and hyphens.',
    );
  }
  return insertBlock(state, type.create({ kind, text }));
}
