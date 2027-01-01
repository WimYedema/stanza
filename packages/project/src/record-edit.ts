import {
  checkRecordSet,
  type DataRecord,
  type FieldValue,
  type RawValue,
  type RecordType,
} from '@stanza/core';
import {
  completeDataRecords,
  readDataFile,
  withMoved,
  writeDataFile,
  type DataFileFormat,
} from '@stanza/format';

/**
 * Edits of the records of a data file that Stanza owns (ADR 0112, ADR 0114): values of one record, a
 * new record at the end with the next key, one record less, or one moved. The file is read whole and written
 * back in its normal form, as `stanza format` writes it, so an edit never leaves it half written.
 * A file that cannot be read whole is refused. Nothing is saved here: the new text goes back to the
 * caller.
 */

/** The new text of the file with the place of the record, counted from 1; or why it is refused. */
export type RecordEdit =
  | { readonly ok: true; readonly text: string; readonly place: number }
  | { readonly ok: false; readonly message: string };

/** A data file that Stanza owns, as the catalogue of the project has it. */
export interface OwnedFile {
  readonly path: string;
  readonly format: DataFileFormat;
  readonly type: RecordType;
}

/**
 * A record as the caller last read it. The file may have changed since, so its key names it
 * (B-467); the place and the count serve a record whose key is missing or not its own.
 */
export interface ShownRecord {
  /** Its key, when it has one. */
  readonly key?: string;
  /** Its place in the file, counted from 1. */
  readonly place: number;
  /** How many records the file had. */
  readonly of: number;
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
 * The index of the record that the caller means, in the records as they are now: the one with its
 * key, wherever it is. A key that is missing, or that more records have, names none, so then it is
 * the one at its place, as long as no record came or went.
 */
function indexOf(
  records: readonly DataRecord[],
  file: OwnedFile,
  named: { readonly key: string } | ShownRecord,
): { ok: true; index: number } | { ok: false; message: string } {
  const keys = checkRecordSet({
    name: file.path,
    type: file.type,
    records,
    writesKeys: true,
  }).set.records.map((record) => record.key);
  const { key } = named;
  const count = keys.filter((each) => each === key).length;
  if (key !== undefined) {
    if (count === 0) {
      return {
        ok: false,
        message: `${file.path} has no record ${key} any more, so nothing was changed.`,
      };
    }
    if (count === 1) return { ok: true, index: keys.indexOf(key) };
  }
  if (!('place' in named)) {
    return {
      ok: false,
      message: `${file.path} has ${String(count)} records with the key ${key ?? ''}, so nothing was changed.`,
    };
  }
  const index = named.place - 1;
  return records.length === named.of && index < keys.length && keys[index] === key
    ? { ok: true, index }
    : {
        ok: false,
        message: `The records of ${file.path} changed in the meantime, so nothing was changed. Try again.`,
      };
}

/** True when a value is left empty, so the field is written without one. */
const isEmpty = (value: FieldValue): boolean =>
  typeof value === 'string' ? value.trim() === '' : value.every((item) => item.trim() === '');

/** The values with some of them set, trimmed; an empty one takes its field away. */
function withValues(
  values: ReadonlyMap<string, RawValue>,
  changes: Readonly<Record<string, FieldValue>>,
): ReadonlyMap<string, RawValue> {
  const result = new Map(values);
  for (const [field, value] of Object.entries(changes)) {
    if (isEmpty(value)) result.delete(field);
    else {
      result.set(
        field,
        typeof value === 'string'
          ? value.trim()
          : value.map((item) => item.trim()).filter((item) => item !== ''),
      );
    }
  }
  return result;
}

/**
 * The file with fields of one record changed. The record's other values, its key of Stanza's own
 * and names that are no field are kept. A value that does not fit its field is written too, for
 * the checks to report.
 */
export function setRecordFields(
  text: string,
  file: OwnedFile,
  record: { readonly key: string } | ShownRecord,
  changes: Readonly<Record<string, FieldValue>>,
): RecordEdit {
  const read = readWhole(text, file);
  if (!read.ok) return read;
  const found = indexOf(read.records, file, record);
  if (!found.ok) return found;
  const records = read.records.map((each, index) =>
    index === found.index ? { ...each, values: withValues(each.values, changes) } : each,
  );
  return { ok: true, text: writeDataFile(records, file), place: found.index + 1 };
}

/**
 * The file with a new record at the end. Without a key among its values it gets one: the next
 * number of the key field's sequence, or a key of Stanza's own from `generate` when the type has
 * no key field. A key field without a sequence is left empty, for the person to fill.
 */
export function addToOwnedFile(
  text: string,
  file: OwnedFile,
  values: Readonly<Record<string, FieldValue>>,
  generate: () => string,
): RecordEdit {
  const read = readWhole(text, file);
  if (!read.ok) return read;
  const added = [...read.records, { values: withValues(new Map(), values) }];
  const { records } = completeDataRecords(added, file.type, generate);
  return { ok: true, text: writeDataFile(records, file), place: records.length };
}

/** The file with a record put before another, or at the end (ADR 0185). */
export function moveOwnedRecord(
  text: string,
  file: OwnedFile,
  record: { readonly key: string } | ShownRecord,
  before?: { readonly key: string } | ShownRecord,
): RecordEdit {
  const read = readWhole(text, file);
  if (!read.ok) return read;
  const from = indexOf(read.records, file, record);
  if (!from.ok) return from;
  const next = before === undefined ? undefined : indexOf(read.records, file, before);
  if (next?.ok === false) return next;
  const to = next?.index ?? read.records.length;
  return {
    ok: true,
    text: writeDataFile(withMoved(read.records, from.index, to), file),
    place: to > from.index ? to : to + 1,
  };
}

/** The file without the record. */
export function removeRecord(text: string, file: OwnedFile, record: ShownRecord): RecordEdit {
  const read = readWhole(text, file);
  if (!read.ok) return read;
  const found = indexOf(read.records, file, record);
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
