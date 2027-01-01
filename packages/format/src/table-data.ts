import {
  HEADING_KEY,
  KEY_FIELD_NAME,
  guessFieldType,
  guessUnit,
  guessedFieldType,
  inlineText,
  isRecordName,
  labelledField,
  plainCell,
  withoutUnit,
  type Inline,
  type RecordField,
  type RecordFieldType,
  type RecordType,
  type Table,
  type TableCell,
} from '@stanza/core';
import { fillKeys } from './record-tables.js';
import { cellText } from './records.js';

/**
 * A table becomes data from its columns (ADR 0145): a record type with a field per column, each
 * column's type guessed from all its values, the first column as the key when it can be one, and
 * a name from the caption or the heading above. The column menu writes the plan as it is, with the
 * column the author chose; Set column types shows it to be changed first.
 */

/** A field of the plan, as `keimeno.yaml` will declare it. */
export interface PlannedField {
  readonly name: string;
  /** The header as written, which is the label a typed table's header must be (ADR 0108). */
  readonly label: string;
  readonly type: RecordFieldType;
  readonly required: boolean;
}

export interface TableDataPlan {
  /** The name of the record type and of the set. */
  readonly name: string;
  /** The label of the record type: the caption or the heading the name came from. */
  readonly label: string;
  readonly fields: readonly PlannedField[];
  /** The field that is the key, or undefined for Stanza's own key (ADR 0108). */
  readonly key?: string;
}

/** What the author chose in the column menu: a type, or that a value is required. */
export interface ColumnChoice {
  readonly column: number;
  readonly type?: RecordFieldType;
  readonly required?: boolean;
}

/** A table guesses a choice with at least this many rows, */
const CHOICE_ROWS = 4;
/** and at most this many different values. */
const CHOICE_VALUES = 12;

/** Lowercase words joined by hyphens, as names are; empty when the text has no letter or digit. */
export function nameOf(text: string): string {
  const name = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  // A name starts with a letter.
  return /^[a-z]/.test(name) ? name : name === '' ? '' : `n-${name}`;
}

/** A name not in `taken`: the name, else with -2, -3 and on. */
export function unique(name: string, taken: ReadonlySet<string>): string {
  if (!taken.has(name)) return name;
  for (let count = 2; ; count += 1) {
    const candidate = `${name}-${String(count)}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** Whether a cell holds more than a line of text: paragraphs, or a list (ADR 0048). */
const isRich = (cell: TableCell): boolean =>
  cell.blocks.length > 1 || cell.blocks.some((block) => block.type !== 'paragraph');

/**
 * The type of a column from all its values: one kind that every value has; with `units`, a number
 * with the unit that every value has after it (ADR 0188); a choice when few
 * values repeat in many rows; a list when every value has a comma; text with paragraphs when a cell
 * has more than a line; else text.
 */
export function guessColumnType(
  cells: readonly TableCell[],
  { units = false }: { readonly units?: boolean } = {},
): RecordFieldType {
  if (cells.some(isRich)) return { kind: 'rich-text' };
  const values = cells.map(cellText).map((value) => value.trim());
  const filled = values.filter((value) => value !== '');
  if (filled.length === 0) return { kind: 'text' };
  const unit = units ? guessUnit(filled) : undefined;
  if (unit !== undefined) return { kind: 'number', unit };
  const guesses = new Set(filled.map(guessFieldType));
  const [only] = guesses;
  if (guesses.size === 1 && only !== undefined && only !== 'text' && only !== 'list') {
    return guessedFieldType(only);
  }
  const distinct = [...new Set(filled)];
  if (
    values.length >= CHOICE_ROWS &&
    distinct.length <= values.length / 2 &&
    distinct.length <= CHOICE_VALUES
  ) {
    return { kind: 'choice', values: distinct };
  }
  if (filled.every((value) => value.includes(','))) return guessedFieldType('list');
  return { kind: 'text' };
}

/** The text of a caption or a heading. */
const textOf = (inlines: readonly Inline[] | undefined): string =>
  (inlines ?? []).map(inlineText).join('').trim();

/**
 * The plan of a table that becomes data, or why not. `heading` is the text of the heading above
 * it, `taken` the names of the project's record types and sets.
 */
export function planTableData(
  table: Table,
  context: { readonly heading?: string; readonly taken: ReadonlySet<string> },
  choice?: ColumnChoice,
): TableDataPlan | { readonly refused: string } {
  if (table.recordType !== undefined || table.form !== undefined) {
    return { refused: 'The table is data already.' };
  }
  if (table.header.length === 0) return { refused: 'The table has no header row.' };
  if (table.rows.length === 0) return { refused: 'The table has no rows.' };
  const label = textOf(table.caption) || context.heading?.trim() || 'Table';
  const name = unique(nameOf(label) || 'table', context.taken);
  const names = new Set<string>([KEY_FIELD_NAME]);
  const fields = table.header.map((cell, column): PlannedField => {
    const header = cellText(cell).trim();
    const shown = header === '' ? `Column ${String(column + 1)}` : header;
    const field = unique(nameOf(shown) || `column-${String(column + 1)}`, names);
    names.add(field);
    const chosen = choice?.column === column ? choice : undefined;
    const type =
      chosen?.type ??
      guessColumnType(
        table.rows.map((row) => row[column] ?? { blocks: [] }),
        { units: true },
      );
    return { name: field, label: shown, type, required: chosen?.required === true };
  });
  // The first column is the key when every row has a value of the form of a key, all different.
  const first = table.rows.map((row) => cellText(row[0] ?? { blocks: [] }).trim());
  const [keyField, ...rest] = fields;
  if (
    keyField === undefined ||
    keyField.type.kind === 'rich-text' ||
    keyField.type.kind === 'list' ||
    !first.every((value) => HEADING_KEY.test(value)) ||
    new Set(first).size !== first.length
  ) {
    return { name, label, fields };
  }
  return {
    name,
    label,
    fields: [{ ...keyField, type: { kind: 'text' }, required: true }, ...rest],
    key: keyField.name,
  };
}

/**
 * The first record type of the project whose fields the headers of the table name, each header a
 * different field, by its label or its name (ADR 0145): the table can be a table of it, in place
 * of a new type. Fields the table has no column for are left empty.
 */
export function recordTypeOfHeaders(
  table: Table,
  types: readonly RecordType[],
): RecordType | undefined {
  const headers = table.header.map((cell) => cellText(cell).trim());
  if (headers.length === 0) return undefined;
  return types.find((type) => {
    const fields = headers.map((header) =>
      type.fields.findIndex((field) => field.label === header || field.name === header),
    );
    return fields.every((at) => at >= 0) && new Set(fields).size === fields.length;
  });
}

/** The name of the set of a table of a record type that exists: the type's, made unique. */
export const setNameOf = (type: string, sets: ReadonlySet<string>): string => unique(type, sets);

/** Whether a name can be a record type's and a set's. */
export const isPlanName = (name: string): boolean => isRecordName(name);

const keyCell = (text: string): TableCell =>
  plainCell(text === '' ? [] : [{ type: 'text', text, marks: [] }]);

/** The table with the plain number in each cell that has the unit of its field after it. */
function withoutUnits(
  table: Table,
  fields: readonly Pick<RecordField, 'name' | 'label' | 'type'>[],
): Table {
  const type: RecordType = {
    name: '',
    label: '',
    fields: fields.map((field) => ({ ...field, required: false })),
  };
  const columns = table.header.map((cell) => labelledField(type, cellText(cell))?.type);
  if (!columns.some((column) => column?.kind === 'number' && column.unit !== undefined)) {
    return table;
  }
  return {
    ...table,
    rows: table.rows.map((row) =>
      row.map((cell, at) => {
        const column = columns[at];
        const number = column === undefined ? undefined : withoutUnit(cellText(cell), column);
        return number === undefined ? cell : keyCell(number);
      }),
    ),
  };
}

/**
 * The table as data of the type `name` (ADR 0145). With `generateKey`, which a type without a key
 * field needs, each row gets a key of Stanza's own in a column `key` at the end, as `stanza format`
 * writes it (ADR 0108, ADR 0145), so that the rows are records at once and not errors until a
 * format. The editor and the DOCX do not show that column. A value written with the unit of its
 * field loses it (ADR 0188).
 */
export function withTableData(
  table: Table,
  name: string,
  generateKey?: () => string,
  fields: readonly Pick<RecordField, 'name' | 'label' | 'type'>[] = [],
): Table {
  const typed: Table = { ...withoutUnits(table, fields), recordType: name };
  if (generateKey === undefined) return typed;
  const { filled } = fillKeys(
    table.rows.map(() => ''),
    { name, label: name, fields: [] },
    generateKey,
  );
  return {
    ...typed,
    header: [...table.header, keyCell(KEY_FIELD_NAME)],
    rows: typed.rows.map((row, index) => [...row, keyCell(filled[index] ?? '')]),
    ...(table.widths !== undefined ? { widths: [...table.widths, Math.min(...table.widths)] } : {}),
  };
}

/**
 * The table without its type and its set, and without the key column that `withTableData` put at
 * the end.
 */
export function withoutTableData(table: Table, keyAdded: boolean): Table {
  const untyped = Object.fromEntries(
    Object.entries(table).filter(([field]) => field !== 'recordType' && field !== 'set'),
  ) as unknown as Table;
  const last = table.header.length - 1;
  if (!keyAdded || cellText(table.header[last] ?? { blocks: [] }) !== KEY_FIELD_NAME)
    return untyped;
  return {
    ...untyped,
    header: table.header.slice(0, last),
    rows: table.rows.map((row) => row.slice(0, last)),
    ...(table.widths !== undefined ? { widths: table.widths.slice(0, last) } : {}),
  };
}
