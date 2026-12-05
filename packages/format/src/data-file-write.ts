import {
  KEY_FIELD_NAME,
  isEmptyValue,
  readFieldValue,
  type DataRecord,
  type RawValue,
  type RecordField,
  type RecordType,
  type ValueType,
} from '@stanza/core';
import type { DataFileFormat } from './data-files.js';
import { fillKeys } from './record-tables.js';

/**
 * The normal form of a data file that Stanza owns (ADR 0112). Each record is written with its key
 * of Stanza's own first, when it has one, then its fields in the order of the record type, then
 * the names that are no field, as they were. A value that fits its field is written in its
 * canonical form (ADR 0108); one that does not is written as it was read, for the checks to
 * report. The records keep their order.
 */

/** A value as it is written: text, a number, yes or no, or a list of them. */
type Written =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'number'; readonly text: string }
  | { readonly kind: 'yes-no'; readonly yes: boolean }
  | { readonly kind: 'list'; readonly items: readonly Written[] };

/** A number that JSON and YAML both read as one; `0108` is written as text, so it stays `0108`. */
const PLAIN_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;

function canonical(type: ValueType, text: string): Written {
  if (type.kind === 'yes-no') return { kind: 'yes-no', yes: text === 'yes' };
  if (type.kind === 'number' && PLAIN_NUMBER.test(text)) return { kind: 'number', text };
  return { kind: 'text', text };
}

/** A value as it was read, for a value that does not fit its field or a name that is no field. */
function asRead(raw: RawValue): Written | undefined {
  if (raw === null) return undefined;
  if (typeof raw === 'boolean') return { kind: 'yes-no', yes: raw };
  if (typeof raw === 'number') return { kind: 'number', text: String(raw) };
  if (typeof raw === 'string') return { kind: 'text', text: raw };
  const items = raw.map(asRead).filter((item) => item !== undefined);
  return { kind: 'list', items };
}

function fieldValue(field: RecordField, raw: RawValue): Written | undefined {
  const read = readFieldValue(field.type, raw);
  if (!read.ok) return asRead(raw);
  const { type } = field;
  if (type.kind === 'list') {
    const items = (read.value as readonly string[]).map((item) => canonical(type.of, item));
    return items.length === 0 ? undefined : { kind: 'list', items };
  }
  return canonical(type, read.value as string);
}

/** The names and values of a record, in the order they are written. */
function entries(record: DataRecord, type: RecordType): [string, Written][] {
  const written: [string, Written][] = [];
  if (record.key !== undefined && record.key !== '') {
    written.push([KEY_FIELD_NAME, { kind: 'text', text: record.key }]);
  }
  for (const field of type.fields) {
    const raw = record.values.get(field.name);
    if (raw === undefined || isEmptyValue(raw)) continue;
    const value = fieldValue(field, raw);
    if (value !== undefined) written.push([field.name, value]);
  }
  for (const [name, raw] of record.values) {
    if (type.fields.some((field) => field.name === name)) continue;
    const value = asRead(raw);
    if (value !== undefined) written.push([name, value]);
  }
  return written;
}

// ---------------------------------------------------------------------------------------------
// JSON

function jsonValue(value: Written, indent: string): string {
  switch (value.kind) {
    case 'text':
      return JSON.stringify(value.text);
    case 'number':
      return value.text;
    case 'yes-no':
      return String(value.yes);
    case 'list': {
      if (value.items.length === 0) return '[]';
      const inner = `${indent}  `;
      return `[\n${value.items.map((item) => inner + jsonValue(item, inner)).join(',\n')}\n${indent}]`;
    }
  }
}

function writeJson(records: readonly [string, Written][][]): string {
  if (records.length === 0) return '[]\n';
  const objects = records.map((fields) =>
    fields.length === 0
      ? '  {}'
      : `  {\n${fields
          .map(([name, value]) => `    ${JSON.stringify(name)}: ${jsonValue(value, '    ')}`)
          .join(',\n')}\n  }`,
  );
  return `[\n${objects.join(',\n')}\n]\n`;
}

// ---------------------------------------------------------------------------------------------
// YAML

/** Text that a YAML reader takes for something else, or that cannot be written plain. */
function needsQuotes(text: string): boolean {
  return (
    text === '' ||
    text !== text.trim() ||
    /[\r\n\t]/.test(text) ||
    /^[-?:,[\]{}#&*!|>'"%@`]/.test(text) ||
    /:(?: |$)| #/.test(text) ||
    /^(?:true|false|yes|no|on|off|y|n|null|~)$/i.test(text) ||
    /^[-+]?(?:\.?\d|0x|0o|\.inf$|\.nan$)/i.test(text)
  );
}

/**
 * Text in YAML: plain where it can be, else in single quotes, as Stanza writes its other YAML. Text
 * with a line break or another control character is in double quotes, a JSON string with its
 * escapes, since single quotes cannot hold one.
 */
function yamlText(text: string): string {
  if (!needsQuotes(text)) return text;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(text)) return JSON.stringify(text);
  return `'${text.replaceAll("'", "''")}'`;
}

function yamlScalar(value: Exclude<Written, { kind: 'list' }>): string {
  if (value.kind === 'yes-no') return String(value.yes);
  if (value.kind === 'number') return value.text;
  return yamlText(value.text);
}

function writeYaml(records: readonly [string, Written][][]): string {
  if (records.length === 0) return '[]\n';
  const lines: string[] = [];
  for (const fields of records) {
    if (fields.length === 0) {
      lines.push('- {}');
      continue;
    }
    fields.forEach(([name, value], index) => {
      const lead = `${index === 0 ? '-' : ' '} ${yamlText(name)}:`;
      if (value.kind !== 'list') {
        lines.push(`${lead} ${yamlScalar(value)}`);
      } else if (value.items.length === 0) {
        lines.push(`${lead} []`);
      } else {
        lines.push(lead);
        for (const item of value.items) {
          // A list in a list is never read, so an item is a scalar.
          lines.push(`    - ${item.kind === 'list' ? '[]' : yamlScalar(item)}`);
        }
      }
    });
  }
  return `${lines.join('\n')}\n`;
}

// ---------------------------------------------------------------------------------------------
// CSV

function csvText(value: Written): string {
  switch (value.kind) {
    case 'text':
    case 'number':
      return value.text;
    case 'yes-no':
      return value.yes ? 'yes' : 'no';
    case 'list':
      return value.items.map(csvText).join(', ');
  }
}

/** Quotes only where a reader needs them: around a delimiter, a quote, a line break or spaces. */
const csvCell = (text: string): string =>
  /[",\r\n]/.test(text) || text !== text.trim() ? `"${text.replaceAll('"', '""')}"` : text;

function writeCsv(records: readonly [string, Written][][], type: RecordType): string {
  const names: string[] = [];
  if (records.some((fields) => fields.some(([name]) => name === KEY_FIELD_NAME))) {
    names.push(KEY_FIELD_NAME);
  }
  names.push(...type.fields.map((field) => field.name));
  for (const fields of records) {
    for (const [name] of fields) if (!names.includes(name)) names.push(name);
  }
  const rows = records.map((fields) => {
    const byName = new Map(fields);
    return names.map((name) => {
      const value = byName.get(name);
      return value === undefined ? '' : csvCell(csvText(value));
    });
  });
  return `${[names.map(csvCell), ...rows].map((row) => row.join(',')).join('\n')}\n`;
}

/** The text of an owned data file in its normal form (ADR 0112). */
export function writeDataFile(
  records: readonly DataRecord[],
  options: { readonly format: DataFileFormat; readonly type: RecordType },
): string {
  const written = records.map((record) => entries(record, options.type));
  switch (options.format) {
    case 'json':
      return writeJson(written);
    case 'yaml':
      return writeYaml(written);
    case 'csv':
      return writeCsv(written, options.type);
  }
}

/**
 * The records of an owned file with their missing keys filled (ADR 0108): a key of Stanza's own
 * when the type has no key field, the next number of a sequence when its key field has one.
 */
export function completeDataRecords(
  records: readonly DataRecord[],
  type: RecordType,
  generate: () => string,
): { readonly records: readonly DataRecord[]; readonly keys: number } {
  const keyName = type.key;
  const keyOf = (record: DataRecord): string => {
    if (keyName === undefined) return record.key?.trim() ?? '';
    const value = record.values.get(keyName);
    return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
  };
  const current = records.map(keyOf);
  const { filled, keys } = fillKeys(current, type, generate);
  if (keys === 0) return { records, keys };
  return {
    records: records.map((record, index): DataRecord => {
      const key = filled[index] ?? '';
      if (current[index] !== '' || key === '') return record;
      if (keyName === undefined) return { ...record, key };
      return { ...record, values: new Map([...record.values, [keyName, key]]) };
    }),
    keys,
  };
}
