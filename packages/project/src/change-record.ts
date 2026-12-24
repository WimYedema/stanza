/**
 * Changing the records of a set (ADR 0175): one field or more of one record, or a new record, for
 * the command line and the data editor alike. Nothing is written: the answer holds the new text of
 * each file, and what the values do wrong is a case of its own, so that a caller cannot miss it.
 */
import { parseDataSource, recordField, type FieldValue } from '@stanza/core';
import { dataFileFormat, splitList } from '@stanza/format';
import { loadData, type LoadedDataSet } from './data.js';
import type { ProjectDiagnostic } from './diagnostics.js';
import type { LoadedProject } from './load.js';
import {
  addToOwnedFile,
  setRecordFields,
  type OwnedFile,
  type RecordEdit,
  type ShownRecord,
} from './record-edit.js';
import type { ProjectStorage } from './storage.js';

/** A record by its key, or, for one whose key is missing or not its own, as it was last read. */
export type RecordName = { readonly key: string } | ShownRecord;

/**
 * The values of some fields by their names, as Stanza writes them: a number in digits with a point,
 * a date as YYYY-MM-DD, yes or no, a reference as the key of the other record, rich text as
 * Markdown. Spaces around a value are taken off. The values of a list, given as an array or as text
 * with commas between them, replace the ones there. An empty text or list takes the field away.
 */
export type RecordValues = Readonly<Record<string, FieldValue>>;

export interface RecordChange {
  /** The set, by the name that `data` of a view gives it. */
  readonly set: string;
  readonly record: RecordName;
  /** The key field may be among them; references to the old key are not changed with it. */
  readonly values: RecordValues;
}

export interface NewRecord {
  /** The set, by the name that `data` of a view gives it. */
  readonly set: string;
  /** A key among them is used; without one, the record gets the next key of its field's sequence. */
  readonly values: RecordValues;
  /**
   * A new random ID at each call, as `nodeIdFromRandomBytes` of core makes them: the key of a record
   * whose type has no key field.
   */
  readonly generate: () => string;
}

/** A file of the project and the text it gets. */
export interface ChangedFile {
  readonly path: string;
  readonly text: string;
}

interface Written {
  /** The key of the record after the change, when it has one. */
  readonly key?: string;
  /** The file that the record is in, whether it changes or not. */
  readonly path: string;
  /** The place of the record in the set, counted from 1. */
  readonly place: number;
  /** The files that change, by their path in the project; none when the values were there already. */
  readonly files: readonly ChangedFile[];
}

/**
 * - `changed`: the values fit, and `files` can be written.
 * - `unfit`: `files` could be written, but the project would then have these errors, which it does
 *   not have now: a value that its field does not allow, a required field without a value, a key
 *   that is taken, a reference to a record that is not there. An editor that shows them where they
 *   are mended may write them; a command does not.
 * - `refused`: there is nothing to write, and the message says why: no such set, field or record, a
 *   key that more records have, a file that Stanza does not own or cannot read whole.
 */
export type RecordAnswer =
  | ({ readonly outcome: 'changed' } & Written)
  | ({ readonly outcome: 'unfit'; readonly problems: readonly ProjectDiagnostic[] } & Written)
  | { readonly outcome: 'refused'; readonly message: string };

const refused = (message: string): RecordAnswer => ({ outcome: 'refused', message });

/** The set of a name, or why there is none. */
function findSet(project: LoadedProject, name: string): LoadedDataSet | string {
  const named = project.data.filter((each) => each.catalogued);
  return (
    named.find((each) => each.name === name) ??
    `"${name}" is no set of the project; the sets are ${named.map((each) => each.name).join(', ')}.`
  );
}

/** The data file of a set, or undefined when Stanza does not own it (ADR 0112). */
function ownedFile(project: LoadedProject, set: LoadedDataSet): OwnedFile | undefined {
  const entry = project.settings?.data?.find((each) => each.name === set.name);
  const source = entry?.source === undefined ? undefined : parseDataSource(entry.source);
  if (entry?.owned !== true || source?.kind !== 'file') return undefined;
  const format = dataFileFormat(source.path);
  return format === undefined ? undefined : { path: source.path, format, type: set.set.type };
}

/** The storage with the new texts in place of the files as they are. */
function withFiles(storage: ProjectStorage, files: readonly ChangedFile[]): ProjectStorage {
  const texts = new Map(files.map(({ path, text }) => [path, text]));
  return {
    readText: (path) => {
      const text = texts.get(path);
      return text === undefined ? storage.readText(path) : Promise.resolve(text);
    },
    readBytes: (path) => {
      const text = texts.get(path);
      return text === undefined
        ? storage.readBytes(path)
        : Promise.resolve(new TextEncoder().encode(text));
    },
    list: (directory) => storage.list(directory),
    writeFile: (path, content) => storage.writeFile(path, content),
    writeText: (path, text) => storage.writeText(path, text),
    versionTags: () => storage.versionTags?.() ?? Promise.resolve(undefined),
  };
}

/** What tells one problem from another, without the places, which shift when a record is added. */
const problemOf = (each: ProjectDiagnostic): string =>
  [
    each.file,
    each.code,
    each.message.replace(/\bRecord \d+\b|\brecord \d+\b/g, 'record'),
    each.path?.replace(/\.\d+(?=\.|$)/g, '') ?? '',
  ].join('\n');

/** The errors after a change that were not there before it. */
function newErrors(
  before: readonly ProjectDiagnostic[],
  after: readonly ProjectDiagnostic[],
): readonly ProjectDiagnostic[] {
  const had = new Map<string, number>();
  for (const each of before) had.set(problemOf(each), (had.get(problemOf(each)) ?? 0) + 1);
  return after.filter((each) => {
    if (each.severity !== 'error') return false;
    const left = had.get(problemOf(each)) ?? 0;
    if (left > 0) had.set(problemOf(each), left - 1);
    return left === 0;
  });
}

/** The answer for an edit: the sets are read with it and without, to see what it makes wrong. */
async function answer(
  project: LoadedProject,
  storage: ProjectStorage,
  setName: string,
  path: string,
  files: readonly ChangedFile[],
  place: number,
): Promise<RecordAnswer> {
  if (project.settings === undefined) return refused('The project file cannot be read.');
  const before = await loadData(storage, project.settings, project.documents);
  const after = await loadData(withFiles(storage, files), project.settings, project.documents);
  const key = after.sets.find((each) => each.name === setName)?.set.records[place - 1]?.key;
  const written: Written = { ...(key !== undefined ? { key } : {}), path, place, files };
  const problems = newErrors(before.diagnostics, after.diagnostics);
  return problems.length === 0
    ? { outcome: 'changed', ...written }
    : { outcome: 'unfit', problems, ...written };
}

/** An edit of the records of an owned data file, read as it is now. */
async function editOwned(
  project: LoadedProject,
  storage: ProjectStorage,
  set: LoadedDataSet,
  edit: (text: string, file: OwnedFile) => RecordEdit,
): Promise<RecordAnswer> {
  const file = ownedFile(project, set);
  if (file === undefined) {
    return refused(
      set.source.kind === 'file'
        ? `The set "${set.name}" is in ${set.source.path}, which Stanza does not own, so it is not changed.`
        : set.source.kind === 'git'
          ? `The set "${set.name}" comes from Git, so it is not changed.`
          : `The records of "${set.name}" are in documents, where they cannot be changed this way yet.`,
    );
  }
  let text: string;
  try {
    text = await storage.readText(file.path);
  } catch {
    return refused(`${file.path} cannot be read.`);
  }
  const edited = edit(text, file);
  if (!edited.ok) return refused(edited.message);
  const files = edited.text === text ? [] : [{ path: file.path, text: edited.text }];
  return answer(project, storage, set.name, file.path, files, edited.place);
}

/** The first of the names that is no field of the type, said as a message. */
function unknownField(set: LoadedDataSet, values: RecordValues): string | undefined {
  const { type } = set.set;
  const fields = type.fields.filter((field) => field.builtIn !== true).map((field) => field.name);
  const wrong = Object.keys(values).find((name) => !fields.includes(name));
  return wrong === undefined
    ? undefined
    : `"${wrong}" is no field of ${type.name}; its fields are ${fields.join(', ')}.`;
}

/** The values with the text of a list field as its items, as a file gives them. */
const withLists = (set: LoadedDataSet, values: RecordValues): RecordValues =>
  Object.fromEntries(
    Object.entries(values).map(([name, value]) => [
      name,
      typeof value === 'string' && recordField(set.set.type, name)?.type.kind === 'list'
        ? splitList(value)
        : value,
    ]),
  );

/**
 * Changes fields of one record. The files are read from the storage as they are now, so a record
 * that moved since the project was loaded is still found by its key. The sets and their types are
 * those of the project as it was loaded.
 */
export async function changeRecord(
  project: LoadedProject,
  storage: ProjectStorage,
  change: RecordChange,
): Promise<RecordAnswer> {
  const set = findSet(project, change.set);
  if (typeof set === 'string') return refused(set);
  const wrong = unknownField(set, change.values);
  if (wrong !== undefined) return refused(wrong);
  return editOwned(project, storage, set, (text, file) =>
    setRecordFields(text, file, change.record, withLists(set, change.values)),
  );
}

/** Adds a record at the end of its set. Its values may be none, and are then mostly `unfit`. */
export async function addRecord(
  project: LoadedProject,
  storage: ProjectStorage,
  added: NewRecord,
): Promise<RecordAnswer> {
  const set = findSet(project, added.set);
  if (typeof set === 'string') return refused(set);
  const wrong = unknownField(set, added.values);
  if (wrong !== undefined) return refused(wrong);
  return editOwned(project, storage, set, (text, file) =>
    addToOwnedFile(text, file, withLists(set, added.values), added.generate),
  );
}
