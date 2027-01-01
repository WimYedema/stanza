/**
 * The alignment a column of a table is drawn with (ADR 0154): what its `align` says, or, where it
 * says nothing, right for a column of a number field of the table's record type, and else the
 * alignment of the paragraph style.
 */
import type { ColumnAlign, Table, TableCell } from './document.js';
import { inlineText } from './document.js';
import type { RecordType } from './record-types.js';

/** The plain text of a header cell, as its label. */
const headerText = (cell: TableCell): string =>
  cell.blocks
    .map((block) => (block.type === 'paragraph' ? block.content.map(inlineText).join('') : ''))
    .join(' ')
    .trim();

/**
 * The alignment of each column as it is drawn, from the `align` of the table, the texts of its
 * header and its record type; `default` leaves it to the paragraph style.
 */
export function alignColumns(
  align: readonly ColumnAlign[] | undefined,
  headers: readonly string[],
  type?: RecordType,
): readonly ColumnAlign[] {
  return headers.map((text, index) => {
    const own = align?.[index];
    if (own !== undefined && own !== 'default') return own;
    if (type === undefined) return 'default';
    const field = type.fields.find(
      (each) => each.label === text.trim() || each.name === text.trim(),
    );
    return field?.type.kind === 'number' ? 'right' : 'default';
  });
}

/** The alignment of each column of a table as it is drawn. */
export function columnAlignments(table: Table, type?: RecordType): readonly ColumnAlign[] {
  return alignColumns(table.align, table.header.map(headerText), type);
}
