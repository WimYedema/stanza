/**
 * Numbers with units (ADR 0188): a number field may have a `unit` and a number of `decimals`. The
 * data holds the plain number; here is what is drawn after it: zeros up to the decimals, the
 * padding that puts the decimal marks of a column in line, and the unit.
 */
import type { Inline, Table, TableCell } from './document.js';
import { inlineText } from './document.js';
import { alignColumns } from './column-align.js';
import { labelledField } from './cell-styles.js';
import type { RecordField, RecordFieldType, RecordType, ValueType } from './record-types.js';

export type NumberType = Extract<ValueType, { kind: 'number' }>;

/** Where the columns of a stylesheet show the unit: once in the header, or after each value. */
export type UnitPlace = 'header' | 'value';

/** The most decimals a field can ask for. */
export const MAX_DECIMALS = 10;

const FIGURE_SPACE = '\u2007';
const PUNCTUATION_SPACE = '\u2008';
/** Keeps the spaces before it from hanging past the margin in Word online (`spike-findings`). */
const ZERO_WIDTH_NO_BREAK_SPACE = '\uFEFF';
const NO_BREAK_SPACE = '\u00A0';

const PLAIN_NUMBER = /^-?\d+(?:\.(\d+))?$/;

/** The digits after the mark of a canonical number, or undefined for text that is no number. */
export function fractionOf(value: string): string | undefined {
  const match = PLAIN_NUMBER.exec(value);
  return match === null ? undefined : (match[1] ?? '');
}

/** Whether a text can be a unit: one line that no part of a number can run into. */
export const isUnit = (unit: string): boolean => /^[^\s\d.,+-](?:[^\r\n]*\S)?$/.test(unit);

/** The unit as it follows a value: after a no-break space, except `%` and `°`. */
export const unitAfter = (unit: string | undefined): string =>
  unit === undefined ? '' : unit === '%' || unit === '°' ? unit : NO_BREAK_SPACE + unit;

/** The label of a column whose header has the unit, such as "Mass (kg)". */
export const labelWithUnit = (label: string, type: RecordFieldType): string =>
  label + unitInHeader(type);

/** What a header has after its label for the unit of its column: " (kg)", or nothing. */
export const unitInHeader = (type: RecordFieldType): string =>
  type.kind === 'number' && type.unit !== undefined ? ` (${type.unit})` : '';

/**
 * The zeros a canonical number gets up to the decimals of its field, with the mark when it is
 * whole. A value with more decimals stays as it is: Stanza never rounds.
 */
export function zerosAfter(value: string, type: NumberType): string {
  const fraction = fractionOf(value);
  const missing = (type.decimals ?? 0) - (fraction?.length ?? 0);
  if (fraction === undefined || missing <= 0) return '';
  return (fraction === '' ? '.' : '') + '0'.repeat(missing);
}

/**
 * The padding after each number of a column that is aligned right, so that the decimal marks are
 * in line: figure spaces up to the longest fraction, then a zero-width no-break space. Nothing
 * when all have the same number of decimals; what is no number has none, and does not count.
 */
export function columnPadding(values: readonly string[]): readonly string[] {
  const lengths = values.map((value) => fractionOf(value)?.length);
  const longest = Math.max(0, ...lengths.map((length) => length ?? 0));
  if (lengths.every((length) => length === undefined || length === longest)) {
    return values.map(() => '');
  }
  return lengths.map((length) =>
    length === undefined
      ? ''
      : (length === 0 ? PUNCTUATION_SPACE : '') +
        FIGURE_SPACE.repeat(longest - length) +
        ZERO_WIDTH_NO_BREAK_SPACE,
  );
}

/** What is drawn after a number, in its order. */
export interface AfterNumber {
  readonly zeros: string;
  readonly padding: string;
  readonly unit: string;
}

/**
 * What is drawn after each number of a column: `padded` for one that is aligned right, and the
 * unit when `unit` says it is after the value. Undefined for what is no number.
 */
export function afterNumbers(
  values: readonly string[],
  type: NumberType,
  { padded, unit }: { readonly padded: boolean; readonly unit: boolean },
): readonly (AfterNumber | undefined)[] {
  const zeros = values.map((value) => zerosAfter(value, type));
  const padding = columnPadding(values.map((value, index) => value + (zeros[index] ?? '')));
  return values.map((value, index) =>
    fractionOf(value) === undefined
      ? undefined
      : {
          zeros: zeros[index] ?? '',
          padding: padded ? (padding[index] ?? '') : '',
          unit: unit ? unitAfter(type.unit) : '',
        },
  );
}

const SPACES = '[ \\u00A0\\u2007\\u2009\\u202F]';

/** A number and the unit written after it, as in "12.5 kg" or "40%", or undefined. */
export function splitUnit(
  text: string,
): { readonly number: string; readonly unit: string } | undefined {
  const match = new RegExp(`^(-?\\d+(?:\\.\\d+)?)(${SPACES}*)(\\S.*)$`).exec(text.trim());
  const [, number = '', , unit = ''] = match ?? [];
  return match === null || !isUnit(unit) ? undefined : { number, unit };
}

/** The number of a text that has the unit of its field after it; undefined for any other text. */
export function withoutUnit(text: string, type: RecordFieldType): string | undefined {
  if (type.kind !== 'number' || type.unit === undefined) return undefined;
  const split = splitUnit(text);
  return split?.unit === type.unit ? split.number : undefined;
}

/**
 * The unit of a column whose values all are a number and the same word, such as "12.5 kg" (ADR
 * 0188). A word that touches its number, as in "2nd", is no unit, except `%` and `°`; one value
 * alone says too little.
 */
export function guessUnit(values: readonly string[]): string | undefined {
  const split = values.map((value) => {
    const found = splitUnit(value);
    if (found === undefined || /\s/.test(found.unit)) return undefined;
    const apart = value.trim().length > found.number.length + found.unit.length;
    return apart || found.unit === '%' || found.unit === '°' ? found.unit : undefined;
  });
  const [first] = split;
  return first !== undefined && split.length > 1 && split.every((unit) => unit === first)
    ? first
    : undefined;
}

// ---------------------------------------------------------------------------------------------
// Tables of data and forms, as a build draws them

const textOf = (cell: TableCell | undefined): string =>
  (cell?.blocks ?? [])
    .map((block) => (block.type === 'paragraph' ? block.content.map(inlineText).join('') : ''))
    .join(' ')
    .trim();

/** A cell with text after its last run, in the marks of that run. */
function withTextAfter(cell: TableCell, text: string): TableCell {
  const [block] = cell.blocks;
  if (text === '' || cell.blocks.length !== 1 || block?.type !== 'paragraph') return cell;
  const last = block.content[block.content.length - 1];
  const content: Inline[] =
    last?.type === 'text'
      ? [...block.content.slice(0, -1), { ...last, text: last.text + text }]
      : [...block.content, { type: 'text', text, marks: [] }];
  return { ...cell, blocks: [{ ...block, content }] };
}

const joined = (after: AfterNumber | undefined): string =>
  after === undefined ? '' : after.zeros + after.padding + after.unit;

const isNumberField = (
  field: RecordField | undefined,
): field is RecordField & { type: NumberType } => field?.type.kind === 'number';

/**
 * A table of data or a form with its numbers as they are drawn, for a build: the decimal marks of
 * a column in line, and the unit where the stylesheet has it; after the value in a form.
 */
export function withDrawnNumbers(
  table: Table,
  type: RecordType,
  place: UnitPlace = 'header',
): Table {
  if (!type.fields.some(isNumberField)) return table;
  if (table.form !== undefined) {
    const row = (cells: readonly TableCell[]): readonly TableCell[] => {
      const field = labelledField(type, textOf(cells[0]));
      const value = cells[1];
      if (!isNumberField(field) || value === undefined) return cells;
      const [after] = afterNumbers([textOf(value)], field.type, { padded: false, unit: true });
      return cells.map((cell, at) => (at === 1 ? withTextAfter(cell, joined(after)) : cell));
    };
    return { ...table, header: row(table.header), rows: table.rows.map(row) };
  }
  const labels = table.header.map(textOf);
  const align = alignColumns(table.align, labels, type);
  const fields = labels.map((label) => labelledField(type, label));
  const after = fields.map((field, column) =>
    isNumberField(field)
      ? afterNumbers(
          table.rows.map((row) => textOf(row[column])),
          field.type,
          { padded: align[column] === 'right', unit: place === 'value' },
        )
      : undefined,
  );
  return {
    ...table,
    header: table.header.map((cell, column) => {
      const field = fields[column];
      return field !== undefined && place === 'header'
        ? withTextAfter(cell, unitInHeader(field.type))
        : cell;
    }),
    rows: table.rows.map((row, index) =>
      row.map((cell, column) => withTextAfter(cell, joined(after[column]?.[index]))),
    ),
  };
}
