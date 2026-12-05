import type { DataRecord, RawValue, RecordType } from '@stanza/core';
import {
  completeDataRecords,
  readDataFile,
  writeDataFile,
  type DataFileFormat,
} from '@stanza/format';
import type { FieldValue } from '../shared/data-protocol.js';

/**
 * Edits of the records of a data file that Stanza owns (ADR 0112, ADR 0114): a value of one field
 * of one record, or a new record at the end with the next key. The file is read whole and written
 * back in its normal form, as `stanza format` writes it, so an edit never leaves it half written.
 * A file that cannot be read whole is refused and left as it is. The edit is not saved: it waits,
 * as any other edit does, and is saved with `stanza.yaml`.
 */

export type RecordEdit =
  | { readonly ok: true; readonly text: string; readonly place: number }
  | { readonly ok: false; readonly message: string };

export interface OwnedFile {
  readonly path: string;
  readonly format: DataFileFormat;
  readonly type: RecordType;
}

function readWhole(
  text: string,
  file: OwnedFile,
): { ok: true; records: readonly DataRecord[] } | { ok: false; message: string } {
  const read = readDataFile(new TextEncoder().encode(text), {
    format: file.format,
    type: file.type,
  });
  if (read.diagnostics.length > 0) {
    const first = read.diagnostics[0]?.message ?? '';
    return {
      ok: false,
      message: `${file.path} cannot be read whole, so it is not written: ${first} Fix it as text first.`,
    };
  }
  return { ok: true, records: read.records };
}

/** True when a value is left empty, so the field is written without one. */
const isEmpty = (value: FieldValue): boolean =>
  typeof value === 'string' ? value.trim() === '' : value.every((item) => item.trim() === '');

/**
 * The file with the field of the record at `place`, counted from 1, set to `value`; an empty value
 * removes it. The record's other values, its key of Stanza's own and names that are no field are
 * kept.
 */
export function editRecordValue(
  text: string,
  file: OwnedFile,
  place: number,
  field: string,
  value: FieldValue,
): RecordEdit {
  if (!file.type.fields.some((each) => each.name === field)) {
    return { ok: false, message: `${file.type.name} has no field "${field}".` };
  }
  const read = readWhole(text, file);
  if (!read.ok) return read;
  const record = read.records[place - 1];
  if (record === undefined) {
    return { ok: false, message: `${file.path} has no record ${String(place)}.` };
  }
  const values = new Map<string, RawValue>(record.values);
  if (isEmpty(value)) values.delete(field);
  else {
    values.set(
      field,
      typeof value === 'string'
        ? value.trim()
        : value.map((item) => item.trim()).filter((item) => item !== ''),
    );
  }
  const records = read.records.map((each, index) =>
    index === place - 1 ? { ...each, values } : each,
  );
  return { ok: true, text: writeDataFile(records, file), place };
}

/**
 * The file with a new, empty record at the end, with its key: the next number of the key field's
 * sequence, or a key of Stanza's own from `generate` when the type has no key field. A key field
 * without a sequence is left empty, for the person to fill.
 */
export function addRecord(text: string, file: OwnedFile, generate: () => string): RecordEdit {
  const read = readWhole(text, file);
  if (!read.ok) return read;
  const added = [...read.records, { values: new Map<string, RawValue>() }];
  const { records } = completeDataRecords(added, file.type, generate);
  return { ok: true, text: writeDataFile(records, file), place: records.length };
}

/** The file without the record at `place`, counted from 1. */
export function removeRecord(text: string, file: OwnedFile, place: number): RecordEdit {
  const read = readWhole(text, file);
  if (!read.ok) return read;
  if (read.records[place - 1] === undefined) {
    return { ok: false, message: `${file.path} has no record ${String(place)}.` };
  }
  const records = read.records.filter((_, index) => index !== place - 1);
  return { ok: true, text: writeDataFile(records, file), place };
}

/**
 * How many records differ between the saved text of an owned file and the text being edited: a
 * record changed, added or removed counts once. A text that cannot be read whole counts as one.
 */
export function recordChangeCount(saved: string, current: string, file: OwnedFile): number {
  if (saved === current) return 0;
  const before = readWhole(saved, file);
  const after = readWhole(current, file);
  if (!before.ok || !after.ok) return 1;
  const text = (record: DataRecord | undefined): string =>
    record === undefined ? '' : JSON.stringify([record.key, [...record.values]]);
  const length = Math.max(before.records.length, after.records.length);
  let count = 0;
  for (let index = 0; index < length; index += 1) {
    if (text(before.records[index]) !== text(after.records[index])) count += 1;
  }
  // A change of the layout alone is still a change of the file.
  return Math.max(1, count);
}
