import {
  plainCell,
  type DataRecord,
  type Diagnostic,
  type RawValue,
  type RecordField,
  type RecordType,
  type Table,
  type TableCell,
} from '@stanza/core';
import { cellText, cellValue, matchColumns } from './records.js';

/**
 * Forms (ADR 0113): a table with `form=` in its annotation is one record of a record type, a row
 * per field with its label and its value. The first field is the header row of the pipe table, so
 * the file stays a table that GitHub shows; the rows are read from the header row on.
 */

export interface FormRow {
  /** The text of the first cell. */
  readonly label: string;
  /** The cells of the row as written, the label first. */
  readonly cells: readonly TableCell[];
  /** The field the label names, by its name or its label, if any. */
  readonly field?: RecordField;
}

/** The rows of a form, from its header row on, each with the field its label names. */
export function formRows(table: Table, type: RecordType): readonly FormRow[] {
  const rows = [table.header, ...table.rows];
  const labels = rows.map((row) => cellText(row[0] ?? { blocks: [] }));
  // `key` is no row of a form: its key is the ID of its block or a field of the type.
  const columns = matchColumns(labels, type);
  return rows.map((cells, index) => {
    const column = columns[index];
    return {
      label: labels[index] ?? '',
      cells,
      ...(column?.kind === 'field' ? { field: column.field } : {}),
    };
  });
}

const textCell = (text: string): TableCell =>
  plainCell(text === '' ? [] : [{ type: 'text', text, marks: [] }]);

/**
 * What is wrong with the rows of a form (ADR 0113): a label that names no field, a field with no
 * row, rows out of the order of the type, and a label that is not the field's label. The two
 * columns and `form=` with `type=` are checked with the document.
 */
export function formProblems(table: Table, type: RecordType): readonly Diagnostic[] {
  const rows = formRows(table, type);
  const at = table.id !== undefined ? { nodeId: table.id } : {};
  const diagnostics: Diagnostic[] = [];
  const report = (severity: Diagnostic['severity'], code: string, message: string): void => {
    diagnostics.push({ severity, code, message, ...at });
  };
  for (const row of rows) {
    if (row.field === undefined) {
      report('error', 'form-row-unknown', `The row "${row.label}" names no field of ${type.name}.`);
    } else if (row.label !== row.field.label) {
      report(
        'warning',
        'form-label',
        `The row "${row.label}" is the field ${row.field.name}, whose label is "${row.field.label}"; stanza format writes the label.`,
      );
    }
  }
  const named = rows.flatMap((row) => (row.field === undefined ? [] : [row.field.name]));
  for (const field of type.fields) {
    if (!named.includes(field.name)) {
      report(
        'error',
        'form-row-missing',
        `The form has no row for ${field.label} (${field.name}); stanza format adds it, empty.`,
      );
    }
  }
  const order = type.fields.map((field) => field.name).filter((name) => named.includes(name));
  if (named.some((name, index) => name !== order[index])) {
    report(
      'warning',
      'form-row-order',
      `The rows are not in the order of the fields of ${type.name}; stanza format puts them in order.`,
    );
  }
  return diagnostics;
}

/**
 * The record of a form (ADR 0113): the value of each field from its row. Its key is the ID of the
 * block, unless the type has a key field, whose row holds it.
 */
export function formRecord(table: Table, type: RecordType): DataRecord {
  const values = new Map<string, RawValue>();
  for (const row of formRows(table, type)) {
    const cell = row.cells[1];
    if (row.field === undefined || cell === undefined || values.has(row.field.name)) continue;
    values.set(row.field.name, cellValue(row.field, cell));
  }
  return {
    values,
    ...(type.key === undefined && table.id !== undefined ? { key: table.id } : {}),
    ...(table.id !== undefined ? { nodeId: table.id } : {}),
  };
}

/**
 * A form as `stanza format` writes it (ADR 0113): a row for every field, in the order of the type,
 * with its label, a missing one added empty; rows that name no field follow, as they were.
 */
export function completeForm(table: Table, type: RecordType): Table {
  const rows = formRows(table, type);
  const ordered = type.fields.map((field): readonly TableCell[] => {
    const row = rows.find((each) => each.field?.name === field.name);
    if (row === undefined) return [textCell(field.label), textCell('')];
    const [, ...rest] = row.cells;
    return [
      row.label === field.label ? (row.cells[0] ?? textCell('')) : textCell(field.label),
      ...rest,
    ];
  });
  const unknown = rows.filter((row) => row.field === undefined).map((row) => row.cells);
  const [header = [], ...body] = [...ordered, ...unknown];
  return { ...table, header, rows: body };
}
