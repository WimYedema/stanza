/**
 * The cell style of a value of a choice field (ADR 0181): what the record type names for the value,
 * as each place that draws a value needs it. The stylesheet says how the style looks.
 */
import { inlineText, type Table, type TableCell } from './document.js';
import { recordField, type RecordField, type RecordType } from './record-types.js';
import { isStyleName, type StyleName } from './style-name.js';

/** The cell style of a value of a field; none for a value without one, or a field with several. */
export function valueCellStyle(field: RecordField, value: string): StyleName | undefined {
  if (field.type.kind !== 'choice' || field.styles === undefined) return undefined;
  const name = Object.hasOwn(field.styles, value) ? field.styles[value] : undefined;
  return name !== undefined && isStyleName(name) ? name : undefined;
}

/** Whether a type gives any value a cell style, so that its tables need to be looked at. */
export const hasCellStyles = (type: RecordType): boolean =>
  type.fields.some((field) => field.styles !== undefined);

/** The field that a header cell or the label of a form names. */
export function labelledField(type: RecordType, label: string): RecordField | undefined {
  const text = label.trim();
  return type.fields.find((field) => field.label === text) ?? recordField(type, text);
}

const textOf = (cell: TableCell | undefined): string =>
  (cell?.blocks ?? [])
    .map((block) => (block.type === 'paragraph' ? block.content.map(inlineText).join('') : ''))
    .join(' ')
    .trim();

/** A table of data or a form with the cell style of each of its values, for a build. */
export function withValueStyles(table: Table, type: RecordType): Table {
  if (!hasCellStyles(type)) return table;
  const styled = (cell: TableCell, field: RecordField | undefined): TableCell => {
    const style = field === undefined ? undefined : valueCellStyle(field, textOf(cell));
    return style === undefined ? cell : { ...cell, style };
  };
  if (table.form !== undefined) {
    // A form has its first field in the header row, a label and its value in each.
    const row = (cells: readonly TableCell[]): TableCell[] =>
      cells.map((cell, at) =>
        at === 1 ? styled(cell, labelledField(type, textOf(cells[0]))) : cell,
      );
    return { ...table, header: row(table.header), rows: table.rows.map(row) };
  }
  const fields = table.header.map((cell) => labelledField(type, textOf(cell)));
  return {
    ...table,
    rows: table.rows.map((row) => row.map((cell, at) => styled(cell, fields[at]))),
  };
}
