import {
  isSpaceToFill,
  KEY_FIELD_NAME,
  checkRecordSet,
  inlineText,
  type Block,
  type Document,
  type ListItemBlock,
  type RowCandidate,
  type DataRecord,
  type Diagnostic,
  type Inline,
  type RawValue,
  type RecordField,
  type RecordType,
  type Table,
  type TableCell,
} from '@stanza/core';
import { serializeCellMarkdown } from './serialize.js';

/**
 * Where each column's values go: a field of the type by its name, the key of Stanza's own, or a
 * name that is no field, which `core` reports as `unknown-field` (ADR 0108).
 */
export type Column =
  | { readonly kind: 'field'; readonly field: RecordField }
  | { readonly kind: 'key' }
  | { readonly kind: 'unknown'; readonly name: string };

const fold = (text: string): string => text.trim().toLowerCase();

/**
 * The column of Stanza's own key in a table of a type without a key field (ADR 0108), which the
 * editor and the DOCX do not show (ADR 0145); undefined when the type has a key field or the
 * table has no such column.
 */
export function ownKeyColumn(table: Table, type: RecordType): number | undefined {
  if (type.key !== undefined) return undefined;
  const at = matchColumns(table.header.map(cellText), type).findIndex(
    (column) => column.kind === 'key',
  );
  return at < 0 ? undefined : at;
}

/**
 * Matches a header to a field: its name first, then its label, both ignoring case and spaces at
 * the ends; `key` is Stanza's own key. Headers are matched once each, in order.
 */
export function matchColumns(headers: readonly string[], type: RecordType): readonly Column[] {
  const taken = new Set<string>();
  return headers.map((header): Column => {
    const wanted = fold(header);
    if (wanted === KEY_FIELD_NAME && !taken.has(KEY_FIELD_NAME)) {
      taken.add(KEY_FIELD_NAME);
      return { kind: 'key' };
    }
    const field =
      type.fields.find((f) => !taken.has(f.name) && fold(f.name) === wanted) ??
      type.fields.find((f) => !taken.has(f.name) && fold(f.label) === wanted);
    if (field === undefined) return { kind: 'unknown', name: header.trim() };
    taken.add(field.name);
    return { kind: 'field', field };
  });
}

/** A list written in one cell or one CSV value: its values separated by `,` (ADR 0108). */
export function splitList(text: string): readonly string[] {
  return text
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

const plainText = (inlines: readonly Inline[]): string => inlines.map(inlineText).join('');

/** The text of a cell: its paragraphs joined by spaces, and the items of a list. */
export function cellText(cell: TableCell): string {
  return cell.blocks
    .map((block) =>
      block.type === 'paragraph'
        ? plainText(block.content)
        : block.items
            .map((item) =>
              item.blocks
                .map((b) => (b.type === 'paragraph' ? plainText(b.content) : ''))
                .join(' '),
            )
            .join(', '),
    )
    .join(' ')
    .trim();
}

/** The values of a list field in a cell: the items of a bullet list, or the text split at `,`. */
function cellList(cell: TableCell): readonly string[] {
  const [first, ...rest] = cell.blocks;
  if (first?.type === 'list' && rest.length === 0) {
    return first.items
      .map((item) =>
        item.blocks
          .map((b) => (b.type === 'paragraph' ? plainText(b.content) : ''))
          .join(' ')
          .trim(),
      )
      .filter((item) => item !== '');
  }
  return splitList(cellText(cell));
}

/** The raw value of a field in a cell, as a table of records or a form holds it. */
export function cellValue(field: RecordField, cell: TableCell): RawValue {
  if (field.type.kind === 'list') return cellList(cell);
  if (field.type.kind === 'rich-text') return serializeCellMarkdown(cell);
  return cellText(cell);
}

/**
 * The records of a table of a record type (ADR 0108): its header holds the labels or names of
 * the fields, and each row is a record, which the table's ID locates.
 */
export function tableRecords(table: Table, type: RecordType): readonly DataRecord[] {
  const columns = matchColumns(table.header.map(cellText), type);
  return table.rows.map((row, rowIndex) => {
    const values = new Map<string, RawValue>();
    const byHand = new Set<string>();
    let key: string | undefined;
    row.forEach((cell, index) => {
      const column = columns[index];
      if (column === undefined) return;
      // An empty cell to fill in by hand passes the required check (ADR 0172).
      if (column.kind === 'field' && isSpaceToFill(table, cell, index))
        byHand.add(column.field.name);
      if (column.kind === 'key') key = cellText(cell);
      else if (column.kind === 'field')
        values.set(column.field.name, cellValue(column.field, cell));
      else if (cellText(cell) !== '') values.set(column.name, cellText(cell));
    });
    return {
      values,
      ...(key !== undefined && key !== '' ? { key } : {}),
      ...(table.id !== undefined ? { nodeId: table.id } : {}),
      row: rowIndex,
      ...(byHand.size > 0 ? { byHand } : {}),
    };
  });
}

export type RecordsResult = {
  readonly records: readonly DataRecord[];
  readonly diagnostics: readonly Diagnostic[];
};

/** The tables of some blocks, with those in list items, in order. */
function tablesIn(blocks: readonly (Block | ListItemBlock)[]): Table[] {
  return blocks.flatMap((block) =>
    block.type === 'table'
      ? [block]
      : block.type === 'list'
        ? block.items.flatMap((item) => tablesIn(item.blocks))
        : [],
  );
}

/**
 * The rows of the tables of record types in a document, which a reference can point at (ADR
 * 0121): each with its key as the project reads it, and the first text field of its type that is
 * not the key as its title. A form is no table of rows, and a row without a key is no target.
 */
export function referableRows(
  document: Document,
  types: readonly RecordType[],
): readonly RowCandidate[] {
  const rows: RowCandidate[] = [];
  for (const table of tablesIn(document.blocks)) {
    const type = types.find((candidate) => candidate.name === table.recordType);
    if (type === undefined || table.id === undefined || table.form !== undefined) continue;
    const { set } = checkRecordSet({
      name: table.id,
      type,
      records: tableRecords(table, type),
      writesKeys: true,
    });
    // A row with Stanza's own key, which is not shown, goes by its first column with text (ADR
    // 0145), or by its place, so that a reference never shows that key (B-484).
    const own = type.key === undefined;
    const shown = matchColumns(table.header.map(cellText), type).map(
      (column) => column.kind !== 'key',
    );
    const ownTitle = (row: number): string =>
      table.rows[row]?.map(cellText).find((text, index) => shown[index] === true && text !== '') ??
      `${type.label}, row ${String(row + 1)}`;
    const titleField = own
      ? undefined
      : type.fields.find((field) => field.name !== type.key && field.type.kind === 'text');
    for (const [index, record] of set.records.entries()) {
      if (record.key === undefined) continue;
      const title = titleField === undefined ? undefined : record.values.get(titleField.name);
      rows.push({
        table: table.id,
        key: record.key,
        title: own
          ? ownTitle(record.record.row ?? index)
          : typeof title === 'string'
            ? title
            : typeof title === 'number'
              ? String(title)
              : '',
        type: type.name,
        label: type.label,
        ...(own ? { ownKey: true as const } : {}),
      });
    }
  }
  return rows;
}
