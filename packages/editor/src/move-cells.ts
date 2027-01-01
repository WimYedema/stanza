/**
 * Moving the rows and the columns of a table (ADR 0185): which rows and columns can move, and the
 * one transaction that moves them, with the selection staying in the cells it was in.
 */
import type { RecordType } from '@stanza/core';
import type { Node as EditorNode, ResolvedPos } from '@tiptap/pm/model';
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { CellSelection } from '@tiptap/pm/tables';
import { rowKindOf } from './marked-rows.js';
import { ownKeyColumnOf } from './own-keys.js';

/** The rows of a table that can move: from the first to before the end. The header and the footer cannot. */
export function movableRows(table: EditorNode): { readonly first: number; readonly end: number } {
  const header = table.firstChild?.firstChild?.type.name === 'tableHeader';
  const footer = rowKindOf(table, table.childCount - 1) === 'footer';
  return { first: header ? 1 : 0, end: table.childCount - (footer ? 1 : 0) };
}

/** The position of the row at `index` of the table at `tablePos`. */
export function rowPosition(table: EditorNode, tablePos: number, index: number): number {
  let pos = tablePos + 1;
  for (let at = 0; at < index; at += 1) pos += table.child(at).nodeSize;
  return pos;
}

/** The position of the cell at a row and a column of the table at `tablePos`. */
function cellPosition(table: EditorNode, tablePos: number, row: number, column: number): number {
  let pos = rowPosition(table, tablePos, row) + 1;
  const cells = table.child(row);
  for (let at = 0; at < column; at += 1) pos += cells.child(at).nodeSize;
  return pos;
}

/** A place in a table: its row, its column and how far it is from the start of the cell. */
interface CellPlace {
  readonly row: number;
  readonly column: number;
  readonly offset: number;
}

function placeIn($pos: ResolvedPos, tablePos: number): CellPlace | undefined {
  const $table = $pos.doc.resolve(tablePos + 1);
  const depth = $table.depth;
  if ($pos.depth < depth + 1 || $pos.before(depth) !== tablePos) return undefined;
  const column = $pos.index(depth + 1);
  const row = $pos.index(depth);
  return {
    row,
    column,
    offset: $pos.pos - cellPosition($table.parent, tablePos, row, column),
  };
}

/** Puts the selection of `state` in the same cells of the table, whose rows and columns have moved. */
function keepSelection(
  state: EditorState,
  tr: Transaction,
  tablePos: number,
  moved: (place: CellPlace) => CellPlace,
): void {
  const { selection } = state;
  const cells = selection instanceof CellSelection;
  const $anchor = cells ? selection.$anchorCell : selection.$anchor;
  const $head = cells ? selection.$headCell : selection.$head;
  const anchor = placeIn($anchor, tablePos);
  const head = placeIn($head, tablePos);
  const table = tr.doc.nodeAt(tablePos);
  if (anchor === undefined || head === undefined || table === null) return;
  const position = (place: CellPlace): number => {
    const { row, column, offset } = moved(place);
    return cellPosition(table, tablePos, row, column) + offset;
  };
  if (cells) tr.setSelection(CellSelection.create(tr.doc, position(anchor), position(head)));
  else if (selection instanceof TextSelection) {
    tr.setSelection(TextSelection.create(tr.doc, position(anchor), position(head)));
  }
}

/** Where an index is after the ones from `from` to before `to` have moved to before `target`. */
function indexAfter(index: number, from: number, to: number, target: number): number {
  const count = to - from;
  if (index >= from && index < to) return index + (target > from ? target - to : target - from);
  if (index >= to && index < target) return index - count;
  if (index < from && index >= target) return index + count;
  return index;
}

/**
 * Moves the rows from `from` to before `to` of the table at `tablePos` to before the row at
 * `target`, or to the end when it is the number of rows. Undefined when nothing would move, or a
 * row would pass the header or the footer.
 */
export function moveRows(
  state: EditorState,
  tablePos: number,
  from: number,
  to: number,
  target: number,
): Transaction | undefined {
  const table = state.doc.nodeAt(tablePos);
  if (table?.type.name !== 'table') return undefined;
  const { first, end } = movableRows(table);
  if (from < first || to > end || from >= to || target < first || target > end) return undefined;
  if (target >= from && target <= to) return undefined;
  const rows = Array.from({ length: to - from }, (_, at) => table.child(from + at));
  const tr = state.tr;
  tr.delete(rowPosition(table, tablePos, from), rowPosition(table, tablePos, to));
  tr.insert(tr.mapping.map(rowPosition(table, tablePos, target)), rows);
  keepSelection(state, tr, tablePos, (place) => ({
    ...place,
    row: indexAfter(place.row, from, to, target),
  }));
  return tr;
}

/**
 * The place a column of a table goes to one step to the left or the right, or undefined at the
 * side of the table. The column of Stanza's own key, which is not shown, is passed over.
 */
export function columnBeside(
  table: EditorNode,
  column: number,
  direction: 'left' | 'right',
  types: readonly RecordType[],
): number | undefined {
  const step = direction === 'left' ? -1 : 1;
  const own = ownKeyColumnOf(table, types);
  const next = column + step === own ? column + 2 * step : column + step;
  return next < 0 || next >= (table.firstChild?.childCount ?? 0) ? undefined : next;
}

/** An attribute of a table that has a value for each column, with the column at `from` now at `to`. */
function movedList(value: unknown, columns: number, from: number, to: number, none: unknown) {
  if (!Array.isArray(value)) return value;
  const list: unknown[] = Array.from(
    { length: columns },
    (_, at) => (value[at] as unknown) ?? none,
  );
  const [moved] = list.splice(from, 1);
  list.splice(to, 0, moved);
  return list;
}

/**
 * Moves the column at `from` of the table at `tablePos` to the place `to`, with its width, its
 * alignment and whether it is filled in by hand. A group row (ADR 0184) keeps its name in its first
 * cell, so it stays a group row.
 */
export function moveColumn(
  state: EditorState,
  tablePos: number,
  from: number,
  to: number,
): Transaction | undefined {
  const table = state.doc.nodeAt(tablePos);
  const columns = table?.firstChild?.childCount ?? 0;
  if (table?.type.name !== 'table' || from === to) return undefined;
  if (from < 0 || to < 0 || from >= columns || to >= columns) return undefined;
  const tr = state.tr;
  const groups = new Set<number>();
  table.forEach((row, offset, index) => {
    if (rowKindOf(table, index) === 'group') {
      groups.add(index);
      return;
    }
    if (row.childCount !== columns) return;
    const cells = Array.from({ length: columns }, (_, at) => row.child(at));
    const [moved] = cells.splice(from, 1);
    if (moved === undefined) return;
    cells.splice(to, 0, moved);
    // A row keeps its size, so the positions of the rows after it stay the same.
    const start = tablePos + 1 + offset + 1;
    tr.replaceWith(start, start + row.content.size, cells);
  });
  const { attrs } = table;
  tr.setNodeMarkup(tablePos, undefined, {
    ...attrs,
    widths: movedList(attrs['widths'], columns, from, to, null),
    align: movedList(attrs['align'], columns, from, to, 'default'),
    fill: movedList(attrs['fill'], columns, from, to, 'none'),
  });
  const target = to > from ? to + 1 : to;
  keepSelection(state, tr, tablePos, (place) =>
    groups.has(place.row)
      ? place
      : { ...place, column: indexAfter(place.column, from, from + 1, target) },
  );
  return tr;
}
