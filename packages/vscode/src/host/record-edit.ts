import { checkRecordSet, type DataRecord, type RawValue, type RecordType } from '@stanza/core';
import {
  completeDataRecords,
  readDataFile,
  writeDataFile,
  type DataFileFormat,
} from '@stanza/format';
import type { FieldValue, ShownRecord } from '../shared/data-protocol.js';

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

/**
 * The index of the record that the page shows, in the records as they are now: the one with its
 * key, wherever it is. A key that is missing, or that more records have, names none, so then it is
 * the one at its place, as long as no record came or went.
 */
function indexOf(
  records: readonly DataRecord[],
  file: OwnedFile,
  shown: ShownRecord,
): { ok: true; index: number } | { ok: false; message: string } {
  const keys = checkRecordSet({
    name: file.path,
    type: file.type,
    records,
    writesKeys: true,
  }).set.records.map((record) => record.key);
  if (shown.key !== undefined) {
    const index = keys.indexOf(shown.key);
    if (index < 0) {
      return {
        ok: false,
        message: `${file.path} has no record ${shown.key} any more, so nothing was changed.`,
      };
    }
    if (keys.lastIndexOf(shown.key) === index) return { ok: true, index };
  }
  const index = shown.place - 1;
  return records.length === shown.of && index < keys.length && keys[index] === shown.key
    ? { ok: true, index }
    : {
        ok: false,
        message: `The records of ${file.path} changed in the meantime, so nothing was changed. Try again.`,
      };
}

/** True when a value is left empty, so the field is written without one. */
const isEmpty = (value: FieldValue): boolean =>
  typeof value === 'string' ? value.trim() === '' : value.every((item) => item.trim() === '');

/**
 * The file with the field of the record that the page shows set to `value`; an empty value
 * removes it. The record's other values, its key of Stanza's own and names that are no field are
 * kept.
 */
export function editRecordValue(
  text: string,
  file: OwnedFile,
  shown: ShownRecord,
  field: string,
  value: FieldValue,
): RecordEdit {
  if (!file.type.fields.some((each) => each.name === field)) {
    return { ok: false, message: `${file.type.name} has no field "${field}".` };
  }
  const read = readWhole(text, file);
  if (!read.ok) return read;
  const found = indexOf(read.records, file, shown);
  if (!found.ok) return found;
  const values = new Map<string, RawValue>(read.records[found.index]?.values);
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
    index === found.index ? { ...each, values } : each,
  );
  return { ok: true, text: writeDataFile(records, file), place: found.index + 1 };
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

/** The file without the record that the page shows. */
export function removeRecord(text: string, file: OwnedFile, shown: ShownRecord): RecordEdit {
  const read = readWhole(text, file);
  if (!read.ok) return read;
  const found = indexOf(read.records, file, shown);
  if (!found.ok) return found;
  const records = read.records.filter((_, index) => index !== found.index);
  return { ok: true, text: writeDataFile(records, file), place: found.index + 1 };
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
