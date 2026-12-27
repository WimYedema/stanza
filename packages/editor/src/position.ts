import {
  NodeSelection,
  Selection,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import type { Node } from '@tiptap/pm/model';

/**
 * Where the cursor is, in a way that survives replacing the content: the number of the top-level
 * block, and how many characters of text come before the cursor in it. A host uses this to put the
 * cursor back after the document changed outside the editor.
 */
export interface EditorPosition {
  readonly block: number;
  readonly offset: number;
}

export function editorPosition(state: EditorState): EditorPosition {
  const { $head } = state.selection;
  if ($head.depth === 0) return { block: $head.index(), offset: 0 };
  const offset = state.doc.textBetween($head.start(1), $head.pos, '\n', '\n').length;
  return { block: $head.index(0), offset };
}

/**
 * Where the last change between two documents ends, in the second one: after the text that was
 * inserted, or at the place where text was taken out. That is where the cursor goes after an undo,
 * a redo or any other change from outside. Undefined when the documents are the same.
 */
export function changeEnd(before: Node, after: Node): number | undefined {
  const start = before.content.findDiffStart(after.content);
  if (start === null) return undefined;
  const end = before.content.findDiffEnd(after.content);
  if (end === null) return undefined;
  // The common start and the common end may overlap, as in "aa" becoming "aaa".
  const overlap = start - Math.min(end.a, end.b);
  return overlap > 0 ? end.b + overlap : end.b;
}

/** A transaction that puts the cursor at a place in the document, or at the nearest text before it. */
export function moveToPosition(state: EditorState, pos: number): Transaction {
  const { doc } = state;
  const at = Math.max(0, Math.min(pos, doc.content.size));
  return state.tr.setSelection(Selection.near(doc.resolve(at), -1)).scrollIntoView();
}

/**
 * A transaction that puts a selection of `before` back on the same text in the document that took
 * its place (ADR 0202): what stands before the change keeps its place, and what stands after it
 * moves along. In the changed part itself the cursor goes to `position`, as near as it can. It does
 * not scroll, since the author did not move.
 */
export function moveWithText(
  selection: Selection,
  before: Node,
  state: EditorState,
  position: EditorPosition,
): Transaction {
  const { doc } = state;
  const start = before.content.findDiffStart(doc.content) ?? before.content.size;
  const end = before.content.findDiffEnd(doc.content);
  const moved = end === null ? 0 : end.b - end.a;
  // The common start and the common end may overlap, as in "aa" becoming "aaa".
  const after = end === null ? start : Math.max(end.a, start, start - moved);
  const place = (pos: number): number | undefined =>
    pos <= start ? pos : pos >= after ? pos + moved : undefined;
  const anchor = place(selection.anchor);
  const head = place(selection.head);
  if (anchor === undefined || head === undefined) {
    return state.tr.setSelection(moveTo(state, position).selection);
  }
  const node = doc.nodeAt(anchor);
  if (selection instanceof NodeSelection && node !== null && NodeSelection.isSelectable(node)) {
    return state.tr.setSelection(NodeSelection.create(doc, anchor));
  }
  return state.tr.setSelection(TextSelection.between(doc.resolve(anchor), doc.resolve(head)));
}

/** A transaction that puts the cursor at a position, or as near to it as the document allows. */
export function moveTo(state: EditorState, position: EditorPosition): Transaction {
  const { doc } = state;
  if (doc.childCount === 0) return state.tr;
  const index = Math.max(0, Math.min(position.block, doc.childCount - 1));
  let start = 0;
  for (let child = 0; child < index; child += 1) start += doc.child(child).nodeSize;
  const node = doc.child(index);
  const from = start + 1;
  const to = start + node.nodeSize - 1;
  let target = Math.min(from, to);
  for (let pos = from; pos <= to; pos += 1) {
    target = pos;
    if (doc.textBetween(from, pos, '\n', '\n').length >= position.offset) break;
  }
  const near = node.isLeaf ? start : target;
  return state.tr.setSelection(Selection.near(doc.resolve(near), 1)).scrollIntoView();
}

/**
 * Where a row of the table at a top-level block of the editor starts, and a transaction that puts
 * the cursor in its first cell (ADR 0121). The row counts the rows of the table's body, as the
 * document does, so the header row is passed over. Undefined when the block is no table or has no
 * such row.
 */
export function moveToRow(
  state: EditorState,
  block: number,
  row: number,
): { readonly pos: number; readonly tr: Transaction } | undefined {
  const { doc } = state;
  if (block < 0 || block >= doc.childCount || row < 0) return undefined;
  let start = 0;
  for (let child = 0; child < block; child += 1) start += doc.child(child).nodeSize;
  const table = doc.child(block);
  if (table.type.name !== 'table') return undefined;
  const header = table.firstChild?.firstChild?.type.name === 'tableHeader' ? 1 : 0;
  const index = row + header;
  if (index >= table.childCount) return undefined;
  let pos = start + 1;
  for (let child = 0; child < index; child += 1) pos += table.child(child).nodeSize;
  // Into the row, then into its first cell.
  const tr = state.tr.setSelection(Selection.near(doc.resolve(pos + 2), 1)).scrollIntoView();
  return { pos, tr };
}
