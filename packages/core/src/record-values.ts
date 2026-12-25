import { splitUnit } from './number-columns.js';
import type { RecordFieldType, ValueType } from './record-types.js';

/**
 * A value as it was read, before it is checked against its type: the text of a cell, or a value
 * of JSON or YAML. A list comes as an array; `format` splits the cell of a list (ADR 0108).
 */
export type RawValue = string | number | boolean | null | readonly RawValue[];

/** A value in its canonical form (ADR 0108): the text a file Stanza writes holds, or a list of it. */
export type FieldValue = string | readonly string[];

export type ValueProblem = {
  readonly code: 'field-type-mismatch' | 'value-not-allowed';
  readonly message: string;
};

export type ReadValue =
  | { readonly ok: true; readonly value: FieldValue }
  | { readonly ok: false; readonly problem: ValueProblem };

/** True when a value counts as empty: absent, null, blank text or an empty list. */
export function isEmptyValue(raw: RawValue | undefined): boolean {
  if (raw === undefined || raw === null) return true;
  if (typeof raw === 'string') return raw.trim() === '';
  if (Array.isArray(raw)) return raw.length === 0;
  return false;
}

const NUMBER = /^-?\d+(?:\.\d+)?$/;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH = /^(\d{4})-(\d{2})$/;

function daysIn(year: number, month: number): number {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function isDay(text: string): boolean {
  const match = DAY.exec(text);
  if (match === null) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return month >= 1 && month <= 12 && day >= 1 && day <= daysIn(year, month);
}

function isMonth(text: string): boolean {
  const match = MONTH.exec(text);
  return match !== null && Number(match[2]) >= 1 && Number(match[2]) <= 12;
}

/** The canonical text of a number of JSON or YAML, or undefined when it has none. */
function numberText(value: number): string | undefined {
  if (!Number.isFinite(value)) return undefined;
  const text = String(value);
  return NUMBER.test(text) ? text : undefined;
}

const mismatch = (message: string): ReadValue => ({
  ok: false,
  problem: { code: 'field-type-mismatch', message },
});

const value = (text: string): ReadValue => ({ ok: true, value: text });

function describe(raw: RawValue): string {
  return typeof raw === 'string' ? `"${raw}"` : JSON.stringify(raw);
}

function readSingle(type: ValueType, raw: RawValue): ReadValue {
  if (raw === null || Array.isArray(raw)) return mismatch('must be a single value, not a list.');
  switch (type.kind) {
    case 'text':
      if (typeof raw !== 'string') return mismatch(`must be text, not ${describe(raw)}.`);
      return /[\r\n]/.test(raw) ? mismatch('must be one line of text.') : value(raw.trim());
    case 'rich-text':
      if (typeof raw !== 'string') return mismatch(`must be text, not ${describe(raw)}.`);
      return value(raw.trim());
    case 'number': {
      const text =
        typeof raw === 'number'
          ? numberText(raw)
          : typeof raw === 'string'
            ? raw.trim()
            : undefined;
      if (text === undefined || !NUMBER.test(text)) {
        const split = text === undefined ? undefined : splitUnit(text);
        if (split !== undefined && type.unit !== undefined) {
          return mismatch(
            split.unit === type.unit
              ? `is written without its unit: ${split.number}, not ${describe(raw)}.`
              : `is a number in ${type.unit}, not in ${split.unit}: ${describe(raw)} is not converted.`,
          );
        }
        return mismatch(`${describe(raw)} is not a number in digits with a point for decimals.`);
      }
      return value(text);
    }
    case 'choice': {
      if (typeof raw !== 'string') return mismatch(`must be one of ${type.values.join(', ')}.`);
      const text = raw.trim();
      if (!type.values.includes(text)) {
        return {
          ok: false,
          problem: {
            code: 'value-not-allowed',
            message: `"${text}" is not one of ${type.values.join(', ')}.`,
          },
        };
      }
      return value(text);
    }
    case 'date': {
      const text = typeof raw === 'string' ? raw.trim() : '';
      if (isDay(text) || (type.month && isMonth(text))) return value(text);
      return mismatch(
        `${describe(raw)} is not a date written YYYY-MM-DD${type.month ? ' or YYYY-MM' : ''}.`,
      );
    }
    case 'yes-no': {
      if (raw === true || raw === 'yes') return value('yes');
      if (raw === false || raw === 'no') return value('no');
      return mismatch(`${describe(raw)} is not yes or no.`);
    }
    case 'reference': {
      const text =
        typeof raw === 'string'
          ? raw.trim()
          : typeof raw === 'number'
            ? numberText(raw)
            : undefined;
      if (text === undefined || /[\r\n]/.test(text)) {
        return mismatch(`${describe(raw)} is not the key of a record.`);
      }
      return value(text);
    }
  }
}

/**
 * Checks a value against the type of its field and gives its canonical form (ADR 0108). The
 * value must not be empty; `isEmptyValue` tells whether it is, and a required field reports it.
 */
export function readFieldValue(type: RecordFieldType, raw: RawValue): ReadValue {
  if (type.kind !== 'list') return readSingle(type, raw);
  if (!Array.isArray(raw)) return mismatch('must be a list.');
  const values: string[] = [];
  for (const item of raw as readonly RawValue[]) {
    if (isEmptyValue(item)) continue;
    const read = readSingle(type.of, item);
    if (!read.ok) return read;
    values.push(read.value as string);
  }
  return { ok: true, value: values };
}
