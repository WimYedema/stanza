/**
 * The commands on tables: insert one, a form of a record type, and the changes of rows and columns.
 */
import { nextInSequence, parseSequence, recordField, type RecordType } from '@stanza/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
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
  type TableRect,
} from '@tiptap/pm/tables';
import { FORM_STRUCTURE, cellText, formOf, matchFields } from '../forms.js';
import { NO_BLOCK, type Plan, done, fromCommand, isRefusal, refuse } from './plan.js';
import { insertBlock } from './blocks.js';
import { columnBeside, movableRows, moveColumn, moveRows } from '../move-cells.js';
import { groupRowCount, groupRowProblem, holdsRecordsNode, rowKindOf } from '../marked-rows.js';
import { rangeWithCaption } from '../captions.js';
import { splicedColumns } from '../table-shape.js';
import type { EditorCommand } from '../commands.js';

const MAX_COLUMNS = 20;
const MAX_ROWS = 200;

export function planInsertTable(state: EditorState, columns: number, rows: number): Plan {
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

export function planInsertForm(state: EditorState, type: RecordType): Plan {
  if (type.fields.length === 0) {
    return refuse('invalid-argument', `The type ${type.label} has no properties to fill in.`);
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
export function planTurnIntoForm(state: EditorState, type: RecordType): Plan {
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
  const all: EditorNode[] = [];
  table.forEach((row) => all.push(row));
  if (all.some((row) => row.childCount !== 2)) {
    return refuse('not-applicable', 'A form has two columns: a label and a value.');
  }
  // Rows with nothing in them are left out, such as the empty header row of a new table (B-407).
  const filled = (row: EditorNode): boolean => {
    let any = false;
    row.forEach((cell) => {
      if (cellText(cell).trim() !== '') any = true;
    });
    return any;
  };
  const rows = all.filter(filled);
  if (rows.length === 0) {
    return refuse('not-applicable', 'The table is empty: write the labels in its first column.');
  }
  const labels = rows.map((row) => (row.firstChild === null ? '' : cellText(row.firstChild)));
  const fields = matchFields(labels, type);
  const unknown = labels.filter((_, index) => fields[index] === undefined);
  if (unknown.length > 0) {
    return refuse(
      'invalid-argument',
      `${unknown.map((label) => `"${label}"`).join(', ')} ${unknown.length === 1 ? 'is not a property' : 'are not properties'} of ${type.label}.`,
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

/**
 * Writes the next key of the sequence into the key cell of the row at `index` of the table at
 * `tableAt`, in a table of records whose key field has one (B-393), as Insert record does for a
 * record in a section. Other tables, and a row whose key cell has text, are left as they are.
 */
function writeNextKey(
  tr: Transaction,
  tableAt: number,
  index: number,
  types: readonly RecordType[],
): void {
  const table = tr.doc.nodeAt(tableAt);
  const name: unknown = table?.attrs['recordType'];
  const type = types.find((each) => each.name === name);
  if (table === null || type?.key === undefined) return;
  const field = recordField(type, type.key);
  const sequence = field?.sequence === undefined ? undefined : parseSequence(field.sequence);
  if (field === undefined || sequence === undefined) return;
  const header = table.firstChild;
  if (header === null) return;
  const column = [...Array(header.childCount).keys()].find((at) => {
    const text = header.child(at).textContent.trim();
    return text === field.label || text === field.name;
  });
  if (column === undefined || index <= 0 || index >= table.childCount) return;
  const keys: string[] = [];
  let cellPos: number | undefined;
  let pos = tableAt + 1;
  table.forEach((row, _offset, at) => {
    let cellAt = pos + 1;
    row.forEach((cell, _cellOffset, place) => {
      if (place === column) {
        if (at === index) cellPos = cell.textContent.trim() === '' ? cellAt : undefined;
        else if (at > 0) keys.push(cell.textContent.trim());
      }
      cellAt += cell.nodeSize;
    });
    pos += row.nodeSize;
  });
  if (cellPos === undefined) return;
  const cell = tr.doc.nodeAt(cellPos);
  const paragraph = cell?.firstChild;
  if (cell === null || paragraph?.type.name !== 'paragraph') return;
  tr.insertText(nextInSequence(sequence, keys), cellPos + 2);
}

/**
 * Puts the cursor in the first empty cell of the row at `index` of the table at `tableAt`, so a
 * new row is filled in at once (B-404): after its key in a table of records, else in its first
 * cell. A row with no empty cell gets the cursor in its first cell.
 */
function toFirstEmptyCell(tr: Transaction, tableAt: number, index: number): void {
  const table = tr.doc.nodeAt(tableAt);
  if (table === null || index < 0 || index >= table.childCount) return;
  let rowAt = tableAt + 1;
  for (let at = 0; at < index; at++) rowAt += table.child(at).nodeSize;
  const row = table.child(index);
  let target: number | undefined;
  let first: number | undefined;
  let cellAt = rowAt + 1;
  row.forEach((cell) => {
    first ??= cellAt;
    if (target === undefined && cell.textContent.trim() === '') target = cellAt;
    cellAt += cell.nodeSize;
  });
  const cell = target ?? first;
  if (cell === undefined) return;
  tr.setSelection(TextSelection.near(tr.doc.resolve(cell + 1)));
}

const firstRowIsHeader = (table: EditorNode): boolean =>
  table.firstChild?.firstChild?.type.name === 'tableHeader';

const NOT_IN_TABLE = 'Put the cursor in a table.';

/** Where + Column adds a column: a top-level table's ID and type, and the place after the cursor. */
export interface ColumnPlace {
  readonly table: string;
  /** The place of a new column after the selection, from 0. */
  readonly column: number;
  /** The record type of the table's rows (ADR 0108), if it is data. */
  readonly recordType?: string;
  /** Whether the table is a form (ADR 0113). */
  readonly form: boolean;
}

/** Where + Column would add a column at the selection, for a top-level table with an ID. */
export function columnPlace(state: EditorState): ColumnPlace | undefined {
  if (!isInTable(state)) return undefined;
  const rect = selectedRect(state);
  const $table = state.doc.resolve(rect.tableStart - 1);
  if ($table.depth !== 0) return undefined;
  const id: unknown = rect.table.attrs['id'];
  const type: unknown = rect.table.attrs['recordType'];
  if (typeof id !== 'string') return undefined;
  return {
    table: id,
    column: rect.right,
    ...(typeof type === 'string' ? { recordType: type } : {}),
    form: rect.table.attrs['form'] != null,
  };
}

/** A table that loses its footer row has none, rather than the row above it (ADR 0184). */
function withoutFooter(plan: Plan, { table, bottom, tableStart }: TableRect): Plan {
  if (isRefusal(plan) || rowKindOf(table, bottom - 1) !== 'footer') return plan;
  const [tr] = plan.transactions;
  tr?.setNodeAttribute(tableStart - 1, 'footerRow', null);
  return plan;
}

/**
 * Group rows and the footer row, on or off from the row at the cursor (ADR 0184). A mark is one of
 * the table: every row with text only in its first cell is a group row, so the note says how many
 * there are.
 */
function planMarkedRow(
  state: EditorState,
  command: 'toggle-group-rows' | 'toggle-footer-row',
): Plan {
  const { table, top, bottom, tableStart } = selectedRect(state);
  const what = command === 'toggle-group-rows' ? 'group rows' : 'footer row';
  if (holdsRecordsNode(table)) {
    return refuse(
      'not-applicable',
      `Each row of this table is a record, so it has no ${what}. Show the records in a view to group them.`,
    );
  }
  if (top === 0 && firstRowIsHeader(table)) {
    return refuse('header-row', 'Put the cursor in a row below the header row.');
  }
  if (bottom - top !== 1) return refuse('not-applicable', 'Put the cursor in one row.');
  const set = (name: 'groupRows' | 'footerRow', on: boolean, note?: string): Plan => ({
    transactions: [state.tr.setNodeAttribute(tableStart - 1, name, on ? true : null)],
    ...(note !== undefined ? { note } : {}),
  });
  const kind = rowKindOf(table, top);
  if (command === 'toggle-footer-row') {
    if (kind === 'footer') return set('footerRow', false);
    return top === table.childCount - 1
      ? set('footerRow', true)
      : refuse('not-applicable', 'The footer is the last row. Put the cursor there.');
  }
  if (kind === 'footer') return refuse('not-applicable', 'The footer row is not a group row.');
  const count = groupRowCount(table);
  const rows = (is: string, are: string): string =>
    count === 1 ? `1 row ${is}` : `${String(count)} rows ${are}`;
  if (kind === 'group') {
    return set(
      'groupRows',
      false,
      count > 1 ? `${rows('is', 'are')} no longer group rows.` : undefined,
    );
  }
  if (table.child(top).childCount < 2) {
    return refuse('not-applicable', 'A table with group rows has two columns or more.');
  }
  switch (groupRowProblem(table.child(top))) {
    case 'other-text':
      return refuse(
        'not-applicable',
        'A group row has text in its first cell only. Empty the other cells first.',
      );
    case 'no-name':
      return refuse('not-applicable', 'Write the name of the group in the first cell.');
    case undefined:
      return set(
        'groupRows',
        true,
        count > 1
          ? `${rows('is', 'are')} group rows now: each row with text only in its first cell. Undo takes it back.`
          : undefined,
      );
  }
}

/** The widths, the alignment and the space to fill in follow a column that comes or goes (B-512). */
function withColumns(
  plan: Plan,
  { table, tableStart }: TableRect,
  at: number,
  removed: number,
  added: number,
): Plan {
  if (isRefusal(plan)) return plan;
  const attrs = splicedColumns(table.attrs, at, removed, added);
  const [tr] = plan.transactions;
  if (attrs !== undefined) tr?.setNodeMarkup(tableStart - 1, undefined, attrs);
  return plan;
}

/** The row at the cursor, or the selected rows, one up or down (ADR 0185). */
function planMoveRow(state: EditorState, direction: 'up' | 'down'): Plan {
  const { table, tableStart, top, bottom } = selectedRect(state);
  const { first, end } = movableRows(table);
  if (top < first) return refuse('header-row', 'The header row stays first.');
  if (bottom > end) return refuse('not-applicable', 'The footer row stays last.');
  if (direction === 'up' && top === first) return refuse('first-row', 'First row');
  if (direction === 'down' && bottom === end) return refuse('last-row', 'Last row');
  const tr = moveRows(
    state,
    tableStart - 1,
    top,
    bottom,
    direction === 'up' ? top - 1 : bottom + 1,
  );
  return tr === undefined ? refuse('not-applicable', 'This cannot be done here.') : done(tr);
}

/** A column of the table with an ID one to the left or the right (ADR 0185). */
export function planMoveColumn(
  state: EditorState,
  command: Extract<EditorCommand, { type: 'move-column' }>,
): Plan {
  let found: { node: EditorNode; pos: number } | undefined;
  state.doc.descendants((node, pos) => {
    if (found !== undefined) return false;
    if (node.type.name === 'table' && node.attrs['id'] === command.table) found = { node, pos };
    return found === undefined;
  });
  if (found === undefined) return refuse('not-applicable', 'The table is not in the document.');
  const { node, pos } = found;
  const { column, direction } = command;
  if (node.attrs['form'] != null) {
    return refuse('not-applicable', 'The columns of a form stay where they are.');
  }
  if (!Number.isInteger(column) || column < 0 || column >= (node.firstChild?.childCount ?? 0)) {
    return refuse('invalid-argument', 'The table has no such column.');
  }
  const to = columnBeside(node, column, direction, command.recordTypes ?? []);
  const tr = to === undefined ? undefined : moveColumn(state, pos, column, to);
  return tr === undefined
    ? refuse(
        'not-applicable',
        direction === 'left' ? 'It is the first column.' : 'It is the last column.',
      )
    : done(tr);
}

export function planTable(state: EditorState, command: EditorCommand): Plan {
  if (!isInTable(state)) return refuse('not-applicable', NOT_IN_TABLE);
  const rect = selectedRect(state);
  const onHeader = rect.top === 0 && firstRowIsHeader(rect.table);
  const fail = 'This cannot be done here.';
  // The record type decides the rows of a form (ADR 0113); the form as a whole can go.
  if (formOf(rect.table) !== undefined && command.type !== 'delete-table') {
    return refuse(
      'not-applicable',
      'A form has a row for each property of its type; its rows and columns stay as they are.',
    );
  }
  switch (command.type) {
    case 'move-row':
      return planMoveRow(state, command.direction);
    case 'toggle-group-rows':
    case 'toggle-footer-row':
      return planMarkedRow(state, command.type);
    case 'add-row': {
      if (command.where === 'before' && onHeader) {
        return refuse('header-row', 'A row cannot be added above the header row.');
      }
      // A row after the footer row goes above it, so that the footer stays the last (ADR 0184).
      const before =
        command.where === 'before' || rowKindOf(rect.table, rect.bottom - 1) === 'footer';
      const plan = fromCommand(state, before ? addRowBefore : addRowAfter, fail);
      if (isRefusal(plan)) return plan;
      const row = before ? rect.top : rect.bottom;
      const tableAt = rect.tableStart - 1;
      for (const tr of plan.transactions) {
        writeNextKey(tr, tableAt, row, command.recordTypes ?? []);
        toFirstEmptyCell(tr, tableAt, row);
      }
      return plan;
    }
    case 'add-column':
      return withColumns(
        fromCommand(state, command.where === 'before' ? addColumnBefore : addColumnAfter, fail),
        rect,
        command.where === 'before' ? rect.left : rect.right,
        0,
        1,
      );
    case 'delete-row':
      if (onHeader) return refuse('header-row', 'The header row of a table cannot be deleted.');
      return withoutFooter(
        fromCommand(state, deleteRow, 'The last row cannot be deleted. Delete the table.'),
        rect,
      );
    case 'delete-column':
      return withColumns(
        fromCommand(state, deleteColumn, 'The last column cannot be deleted. Delete the table.'),
        rect,
        rect.left,
        rect.right - rect.left,
        0,
      );
    default: {
      // A table at the top level goes with its caption, which the schema keeps next to it (ADR 0137).
      const tableAt = rect.tableStart - 1;
      const $table = state.doc.resolve(tableAt);
      const range = $table.depth === 0 ? rangeWithCaption(state.doc, $table.index(0)) : undefined;
      if (range !== undefined) return done(state.tr.delete(range.from, range.to).scrollIntoView());
      return fromCommand(state, deleteTable, fail);
    }
  }
}
