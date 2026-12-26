/**
 * Changing the records of a set (ADR 0175): one field or more of one record, a new record, or a
 * record moved among the others (ADR 0185), for
 * the command line and the data editor alike. Nothing is written: the answer holds the new text of
 * each file, and what the values do wrong is a case of its own, so that a caller cannot miss it.
 */
import {
  RECORD_TITLE_FIELD,
  collectBlockIds,
  nextInSequence,
  parseDataSource,
  parseSequence,
  recordField,
  type CheckedSet,
  type Document,
  type FieldValue,
  type NodeId,
  type RawValue,
} from '@stanza/core';
import {
  addSectionRecord,
  addTableRecord,
  moveSectionRecord,
  moveTableRecord,
  dataFileFormat,
  parseDocument,
  serializeDocument,
  setSectionRecord,
  setTableRecord,
  splitList,
  type DocumentEdit,
} from '@stanza/format';
import { loadData, type LoadedDataSet, type SetSource } from './data.js';
import type { ProjectDiagnostic } from './diagnostics.js';
import { planDocumentAppend } from './document-list.js';
import { PROJECT_FILE } from './files.js';
import { completeRecords } from './format.js';
import type { LoadedDocument, LoadedProject } from './load.js';
import { planTypedDocument } from './new-document.js';
import { areasOf } from './record-areas.js';
import {
  addToOwnedFile,
  moveOwnedRecord,
  setRecordFields,
  type OwnedFile,
  type RecordEdit,
  type ShownRecord,
} from './record-edit.js';
import type { ProjectStorage } from './storage.js';
import { hasView, viewData, writeDocumentViews } from './views.js';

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
  /**
   * The values that the caller last saw, in their canonical form, an empty text for none: when the
   * record has others by now, the change is refused with `stale`.
   */
  readonly seen?: RecordValues;
}

export interface NewRecord {
  /** The set, by the name that `data` of a view gives it. */
  readonly set: string;
  /** A key among them is used; without one, the record gets the next key of its field's sequence. */
  readonly values: RecordValues;
  /**
   * A new random ID at each call, as `nodeIdFromRandomBytes` of core makes them: for a new heading,
   * and for the key of a record whose type has no key field.
   */
  readonly generate: () => string;
  /**
   * The document that a record in a section or a table goes into, by its path in the project. It is
   * needed only when the set is in more than one.
   */
  readonly into?: string;
}

export interface RecordMove {
  /** The set, by the name that `data` of a view gives it. */
  readonly set: string;
  readonly record: RecordName;
  /** The record it goes before; none for the end of the file, the table or its group. */
  readonly before?: RecordName;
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
  /** For a change of values: those that the fields had, as they were written. */
  readonly was?: RecordValues;
  /**
   * The files that change, by their path in the project; none when the values were there already.
   * Besides the file at `path` these are the documents whose written views show the change, and the
   * project file when it lists a new document.
   */
  readonly files: readonly ChangedFile[];
}

/**
 * - `changed`: the values fit, and `files` can be written.
 * - `unfit`: `files` could be written, but the project would then have these errors, which it does
 *   not have now: a value that its field does not allow, a required field without a value, a key
 *   that is taken, a reference to a record that is not there. An editor that shows them where they
 *   are mended may write them; a command does not.
 * - `refused`: there is nothing to write, and the message says why: no such set, field or record, a
 *   key that more records have, a file that Stanza does not own or cannot read whole, a document
 *   that `stanza format` would change, or something that the place of the record cannot hold.
 */
export type RecordAnswer =
  | ({ readonly outcome: 'changed' } & Written)
  | ({ readonly outcome: 'unfit'; readonly problems: readonly ProjectDiagnostic[] } & Written)
  | {
      readonly outcome: 'refused';
      readonly message: string;
      /** A value is not the one that the caller saw. */
      readonly stale?: true;
    };

const refused = (message: string): RecordAnswer => ({ outcome: 'refused', message });

const sameValue = (a: FieldValue | undefined, b: FieldValue | undefined): boolean =>
  JSON.stringify([a ?? []].flat().filter((item) => item !== '')) ===
  JSON.stringify([b ?? []].flat().filter((item) => item !== ''));

/** A value as a file has it, as the text that a change takes. */
const writtenValue = (raw: RawValue | undefined): FieldValue =>
  Array.isArray(raw)
    ? (raw as readonly RawValue[]).map((item) => String(item ?? ''))
    : typeof raw === 'boolean'
      ? raw
        ? 'yes'
        : 'no'
      : String((raw as string | number | null | undefined) ?? '');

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

type Data = Awaited<ReturnType<typeof loadData>>;

/** A change before it is judged: the project as it is, and as it would be. */
interface Proposal {
  readonly set: string;
  readonly before: Data;
  readonly documents: readonly LoadedDocument[];
  /** The file of the record, and the files that change. */
  readonly path: string;
  readonly files: readonly ChangedFile[];
  /** The place of the record in the set after the change. */
  readonly place: (set: LoadedDataSet) => number;
  /** For a change of values: the change, and the place of the record before it. */
  readonly change?: { readonly asked: RecordChange; readonly place: number };
}

/** The answer for a change: the sets are read with it, to see what it makes wrong. */
async function answer(
  project: LoadedProject,
  storage: ProjectStorage,
  proposal: Proposal,
): Promise<RecordAnswer> {
  const { settings } = project;
  if (settings === undefined) return refused('The project file cannot be read.');
  const { path, files, change } = proposal;
  const record =
    change === undefined
      ? undefined
      : proposal.before.sets.find((each) => each.name === proposal.set)?.set.records[
          change.place - 1
        ];
  const { values = {}, seen = {} } = change?.asked ?? {};
  if (Object.entries(seen).some(([name, value]) => !sameValue(record?.values.get(name), value))) {
    return { outcome: 'refused', message: 'The record was changed in the meantime.', stale: true };
  }
  const was = Object.fromEntries(
    Object.keys(values).map((name) => [name, writtenValue(record?.record.values.get(name))]),
  );
  const changed = withFiles(storage, files);
  const after = await loadData(changed, settings, proposal.documents);
  const set = after.sets.find((each) => each.name === proposal.set);
  if (set === undefined) return refused(`The set "${proposal.set}" would be gone.`);
  const place = proposal.place(set);
  const key = set.set.records[place - 1]?.key;
  const written: Written = {
    ...(key !== undefined ? { key } : {}),
    path,
    place,
    ...(change !== undefined ? { was } : {}),
    files: files.length === 0 ? files : await withViews(project, changed, proposal, after),
  };
  const problems = newErrors(proposal.before.diagnostics, after.diagnostics);
  return problems.length === 0
    ? { outcome: 'changed', ...written }
    : { outcome: 'unfit', problems, ...written };
}

/**
 * The files with the documents whose written views show something else after the change (ADR 0120).
 * A document that was not in its normal form, or whose views were out of date already, is left for
 * `stanza format`.
 */
async function withViews(
  project: LoadedProject,
  storage: ProjectStorage,
  { before, documents, files }: Proposal,
  after: Data,
): Promise<readonly ChangedFile[]> {
  const result = new Map(files.map((file) => [file.path, file]));
  const drawn = (document: Document, path: string, data: Data): string =>
    serializeDocument(
      writeDocumentViews(document, path, viewData(data.sets), project.stylesheet?.values),
    );
  for (const { path, document } of documents) {
    if (!hasView(document.blocks)) continue;
    const text = await storage.readText(path);
    const now = normalized(text);
    if (serializeDocument(document) !== now || drawn(document, path, before) !== now) continue;
    const written = drawn(document, path, after);
    if (written !== now) result.set(path, { path, text: withLineEnds(written, text) });
  }
  return [...result.values()];
}

/** An edit of the records of an owned data file, read as it is now. */
async function editOwned(
  project: LoadedProject,
  storage: ProjectStorage,
  file: OwnedFile,
  set: string,
  edit: (text: string) => RecordEdit,
  asked?: RecordChange,
): Promise<RecordAnswer> {
  const { settings, documents } = project;
  if (settings === undefined) return refused('The project file cannot be read.');
  let text: string;
  try {
    text = await storage.readText(file.path);
  } catch {
    return refused(`${file.path} cannot be read.`);
  }
  const edited = edit(text);
  if (!edited.ok) return refused(edited.message);
  return answer(project, storage, {
    set,
    before: await loadData(storage, settings, documents),
    documents,
    path: file.path,
    files: edited.text === text ? [] : [{ path: file.path, text: edited.text }],
    place: () => edited.place,
    // Values change where the record is, so its place is the one it had.
    ...(asked !== undefined ? { change: { asked, place: edited.place } } : {}),
  });
}

// ---------------------------------------------------------------------------------------------
// Records in documents

const normalized = (text: string): string => text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

/** A new text with the line ends of the file it replaces. */
const withLineEnds = (text: string, before: string): string =>
  before.includes('\r\n') ? text.replaceAll('\n', '\r\n') : text;

/** The documents that hold the records of a set, or may get one. */
function documentsOf(project: LoadedProject, source: SetSource): readonly string[] {
  switch (source.kind) {
    case 'table':
      return [source.document];
    case 'tables':
      return [...new Set(source.tables.map((table) => table.document))];
    case 'headings':
      return [...new Set(source.headings.map((heading) => heading.document))];
    case 'documents':
      return source.paths;
    case 'sections':
      return project.documents
        .filter(({ document }) => source.types.includes(document.meta.type ?? ''))
        .map(({ path }) => path);
    case 'file':
    case 'git':
      return [];
  }
}

/** The project with the documents of a set as they are in the storage now, and its data. */
interface Fresh {
  readonly documents: readonly LoadedDocument[];
  readonly data: Data;
  readonly set: LoadedDataSet;
}

async function freshSet(
  project: LoadedProject,
  storage: ProjectStorage,
  set: LoadedDataSet,
): Promise<Fresh | string> {
  if (project.settings === undefined) return 'The project file cannot be read.';
  const paths = new Set(documentsOf(project, set.source));
  const documents: LoadedDocument[] = [];
  for (const loaded of project.documents) {
    if (!paths.has(loaded.path)) {
      documents.push(loaded);
      continue;
    }
    try {
      const text = normalized(await storage.readText(loaded.path));
      documents.push({ ...loaded, document: parseDocument(text).document });
    } catch {
      return `${loaded.path} cannot be read.`;
    }
  }
  const data = await loadData(storage, project.settings, documents);
  const now = data.sets.find((each) => each.name === set.name);
  return now === undefined
    ? `The set "${set.name}" is not there any more.`
    : { documents, data, set: now };
}

/** Where a record is: in a section or a row of a document, or the document itself. */
interface Place {
  readonly path: string;
  readonly table?: NodeId;
  /** The heading that the section is under, when that names the record type (ADR 0176). */
  readonly under?: NodeId;
}

function placeOf(source: SetSource, place: number): Place | undefined {
  switch (source.kind) {
    case 'table':
      return { path: source.document, table: source.id };
    case 'tables': {
      const table = source.tables[source.of[place - 1] ?? -1];
      return table === undefined ? undefined : { path: table.document, table: table.id };
    }
    case 'headings': {
      const heading = source.headings[source.of[place - 1] ?? -1];
      return heading === undefined ? undefined : { path: heading.document, under: heading.id };
    }
    case 'documents':
    case 'sections': {
      const path = source.paths[place - 1];
      return path === undefined ? undefined : { path };
    }
    case 'file':
    case 'git':
      return undefined;
  }
}

/** The text of a document after an edit, or why it is not written. */
async function editDocument(
  project: LoadedProject,
  storage: ProjectStorage,
  path: string,
  edit: (document: Document) => DocumentEdit,
): Promise<
  { readonly ok: true; readonly file?: ChangedFile; readonly document: Document } | string
> {
  const { recordTypes, documentTypes } = project.settings ?? {};
  const types = {
    ...(recordTypes !== undefined ? { recordTypes } : {}),
    ...(documentTypes !== undefined ? { documentTypes } : {}),
  };
  const text = await storage.readText(path);
  const parsed = parseDocument(normalized(text));
  const same = serializeDocument(completeRecords(parsed.document, types).document);
  if (parsed.diagnostics.length > 0 || same !== normalized(text)) {
    return `${path} is not in its normal form, so more than the record would change; run stanza format first.`;
  }
  const edited = edit(parsed.document);
  if (!edited.ok) return `${path}: ${edited.message}`;
  const { document } = completeRecords(edited.document, types);
  const now = serializeDocument(document);
  return {
    ok: true,
    document: parseDocument(now).document,
    ...(now === same ? {} : { file: { path, text: withLineEnds(now, text) } }),
  };
}

const withDocument = (
  documents: readonly LoadedDocument[],
  path: string,
  document: Document,
): readonly LoadedDocument[] =>
  documents.map((each) => (each.path === path ? { ...each, document } : each));

/** Why a set cannot be changed, whatever the change. */
const notOurs = (set: LoadedDataSet): string =>
  set.source.kind === 'file'
    ? `The set "${set.name}" is in ${set.source.path}, which Stanza does not own, so it is not changed.`
    : `The set "${set.name}" comes from Git, so it is not changed.`;

/** The document with new values in its front matter; the title of a document stays. */
function withFrontMatter(document: Document, values: RecordValues): DocumentEdit {
  const fields: Record<string, string | readonly string[]> = { ...document.meta.fields };
  for (const [name, value] of Object.entries(values)) {
    const kept =
      typeof value === 'string'
        ? value.trim()
        : value.map((item) => item.trim()).filter((item) => item !== '');
    if (typeof kept === 'string' && /[\r\n]/.test(kept)) {
      return { ok: false, message: `${name} is one line in the front matter.` };
    }
    if (kept.length === 0) Reflect.deleteProperty(fields, name);
    else fields[name] = kept;
  }
  return { ok: true, document: { ...document, meta: { ...document.meta, fields } } };
}

/** The part of a document whose sections are records: under a heading, or the whole of it. */
const areaOf = (project: LoadedProject, document: Document, under?: NodeId) =>
  areasOf(document, project.settings ?? {}).find(({ area }) => area.under === under)?.area;

/** A record found by its key in the documents of its set as they are now. */
interface FoundRecord {
  readonly fresh: Fresh;
  readonly place: number;
  readonly at: Place;
}

async function findInDocuments(
  project: LoadedProject,
  storage: ProjectStorage,
  loaded: LoadedDataSet,
  key: string,
): Promise<FoundRecord | string> {
  const fresh = await freshSet(project, storage, loaded);
  if (typeof fresh === 'string') return fresh;
  const { set } = fresh.set;
  const found = set.records.filter((record) => record.key === key);
  const [record] = found;
  if (record === undefined) return `The set "${set.name}" has no record ${key}.`;
  if (found.length > 1) {
    return `${String(found.length)} records of "${set.name}" have the key ${key}.`;
  }
  const at = placeOf(fresh.set.source, record.place);
  return at === undefined ? notOurs(fresh.set) : { fresh, place: record.place, at };
}

/** The place of the record with a key in a set, or the one it had when the key is not its own. */
const placeOfKey = (set: LoadedDataSet, key: string, before: number): number => {
  const found = set.set.records.filter((record) => record.key === key);
  return found.length === 1 ? (found[0]?.place ?? before) : before;
};

async function changeInDocument(
  project: LoadedProject,
  storage: ProjectStorage,
  loaded: LoadedDataSet,
  key: string,
  asked: RecordChange,
): Promise<RecordAnswer> {
  const { values } = asked;
  const found = await findInDocuments(project, storage, loaded, key);
  if (typeof found === 'string') return refused(found);
  const { fresh, at } = found;
  const { set } = fresh.set;
  const recordType = set.type;
  const edited = await editDocument(project, storage, at.path, (document) => {
    const { table } = at;
    if (table !== undefined) return setTableRecord({ document, table, recordType }, key, values);
    if (fresh.set.source.kind === 'documents') return withFrontMatter(document, values);
    const area = areaOf(project, document, at.under);
    return area === undefined
      ? { ok: false, message: 'its sections are no records any more.' }
      : setSectionRecord({ document, area, recordType }, key, values);
  });
  if (typeof edited === 'string') return refused(edited);
  return answer(project, storage, {
    set: set.name,
    before: fresh.data,
    documents: withDocument(fresh.documents, at.path, edited.document),
    path: at.path,
    files: edited.file === undefined ? [] : [edited.file],
    change: { asked, place: found.place },
    // A change of its group moves the record (ADR 0185), and its key can be new.
    place: (after) => {
      const next = recordType.key === undefined ? undefined : values[recordType.key];
      return placeOfKey(after, typeof next === 'string' ? next.trim() : key, found.place);
    },
  });
}

async function moveInDocument(
  project: LoadedProject,
  storage: ProjectStorage,
  loaded: LoadedDataSet,
  key: string,
  before: string | undefined,
): Promise<RecordAnswer> {
  const found = await findInDocuments(project, storage, loaded, key);
  if (typeof found === 'string') return refused(found);
  const { fresh, at } = found;
  const { set, source } = fresh.set;
  if (before !== undefined) {
    const next = set.records.find((record) => record.key === before);
    const there = next === undefined ? undefined : placeOf(source, next.place);
    if (there === undefined) return refused(`The set "${set.name}" has no record ${before}.`);
    if (there.path !== at.path || there.table !== at.table || there.under !== at.under) {
      return refused(
        `${before} is in another ${there.path !== at.path ? 'document' : at.table === undefined ? 'section' : 'table'}, and a record moves only in its own.`,
      );
    }
  }
  const recordType = set.type;
  const edited = await editDocument(project, storage, at.path, (document) => {
    const { table } = at;
    if (table !== undefined) return moveTableRecord({ document, table, recordType }, key, before);
    const area = areaOf(project, document, at.under);
    return area === undefined
      ? { ok: false, message: 'its sections are no records any more.' }
      : moveSectionRecord({ document, area, recordType }, key, before);
  });
  if (typeof edited === 'string') return refused(edited);
  return answer(project, storage, {
    set: set.name,
    before: fresh.data,
    documents: withDocument(fresh.documents, at.path, edited.document),
    path: at.path,
    files: edited.file === undefined ? [] : [edited.file],
    place: (after) => placeOfKey(after, key, found.place),
  });
}

/** The values with the next key of the set, when its key field has a sequence and none is given. */
function withNextKey(set: CheckedSet, values: RecordValues): RecordValues {
  const field = set.type.key === undefined ? undefined : recordField(set.type, set.type.key);
  const sequence = field?.sequence === undefined ? undefined : parseSequence(field.sequence);
  if (field === undefined || sequence === undefined || (values[field.name] ?? '').length > 0) {
    return values;
  }
  const keys = set.records.flatMap((record) => (record.key === undefined ? [] : [record.key]));
  return { ...values, [field.name]: nextInSequence(sequence, keys) };
}

/** An ID that no block of the project has. */
function freeId(documents: readonly LoadedDocument[], generate: () => string): NodeId {
  const taken = new Set<string>(
    documents.flatMap(({ document }) => collectBlockIds(document).map((block) => block.id)),
  );
  let id = generate();
  for (let tries = 0; taken.has(id) && tries < 100; tries += 1) id = generate();
  return id as NodeId;
}

async function addToDocument(
  project: LoadedProject,
  storage: ProjectStorage,
  loaded: LoadedDataSet,
  added: NewRecord,
  given: RecordValues,
): Promise<RecordAnswer> {
  const fresh = await freshSet(project, storage, loaded);
  if (typeof fresh === 'string') return refused(fresh);
  const { source, set } = fresh.set;
  const values = withNextKey(set, given);
  const id = freeId(fresh.documents, added.generate);

  const paths = documentsOf(project, source);
  const path = added.into ?? (paths.length === 1 ? paths[0] : undefined);
  if (path === undefined || !paths.includes(path)) {
    return refused(
      added.into === undefined
        ? `The set "${set.name}" is in more than one document; say into which the record goes: ${paths.join(', ')}.`
        : `The set "${set.name}" is not in ${added.into}; it is in ${paths.join(', ')}.`,
    );
  }
  // The tables or the headings of the set in the document; a document of records has neither.
  const ids =
    source.kind === 'tables'
      ? source.tables.filter((each) => each.document === path).map((each) => each.id)
      : source.kind === 'headings'
        ? source.headings.filter((each) => each.document === path).map((each) => each.id)
        : source.kind === 'table'
          ? [source.id]
          : [];
  if (ids.length > 1) {
    return refused(
      `${path} has ${String(ids.length)} ${source.kind === 'headings' ? 'sections' : 'tables'} of the set "${set.name}", so it is not clear which gets the record.`,
    );
  }
  const under = source.kind === 'headings' ? ids[0] : undefined;
  const table = source.kind === 'headings' ? undefined : ids[0];
  const recordType = set.type;
  const edited = await editDocument(project, storage, path, (document) => {
    if (table !== undefined) return addTableRecord({ document, table, recordType }, id, values);
    const area = areaOf(project, document, under);
    return area === undefined
      ? { ok: false, message: 'its sections are no records any more.' }
      : addSectionRecord({ document, area, recordType }, id, values);
  });
  if (typeof edited === 'string') return refused(edited);
  return answer(project, storage, {
    set: set.name,
    before: fresh.data,
    documents: withDocument(fresh.documents, path, edited.document),
    path,
    files: edited.file === undefined ? [] : [edited.file],
    place: (after) => {
      const { records } = after.set;
      if (table === undefined) return records.findIndex((each) => each.record.nodeId === id) + 1;
      return records.reduce(
        (last, each) => (placeOf(after.source, each.place)?.table === table ? each.place : last),
        0,
      );
    },
  });
}

/** Adds a record to a set of documents: a new document of their type (ADR 0109). */
async function addDocumentRecord(
  project: LoadedProject,
  storage: ProjectStorage,
  loaded: LoadedDataSet,
  type: string,
  added: NewRecord,
  given: RecordValues,
): Promise<RecordAnswer> {
  const fresh = await freshSet(project, storage, loaded);
  if (typeof fresh === 'string') return refused(fresh);
  const { [RECORD_TITLE_FIELD]: titled = '', ...values } = given;
  const title = (typeof titled === 'string' ? titled : titled.join(' ')).trim();
  if (title === '') return refused('A new document needs a title.');
  const filled = withFrontMatter({ meta: { fields: {} }, blocks: [] }, values);
  if (!filled.ok) return refused(filled.message);
  const planned = planTypedDocument(
    { settings: project.settings, documents: fresh.documents },
    {
      title,
      type,
      values: filled.document.meta.fields,
      id: () => freeId(fresh.documents, added.generate),
    },
  );
  if (!planned.ok) return refused(`"${type}" is no document type of the project.`);
  const { path, text } = planned;
  if (project.documents.some((each) => each.path === path)) {
    return refused(`${path} is there already; choose another title.`);
  }
  const document: LoadedDocument = { path, document: parseDocument(text).document, listed: true };
  let list;
  try {
    list = await planDocumentAppend(storage, path);
  } catch (error) {
    return refused(error instanceof Error ? error.message : String(error));
  }
  return answer(project, storage, {
    set: loaded.name,
    before: fresh.data,
    documents: [...fresh.documents, document],
    path,
    files: [
      { path, text },
      ...(list.before === list.after ? [] : [{ path: PROJECT_FILE, text: list.after }]),
    ],
    place: ({ source }) => (source.kind === 'documents' ? source.paths.indexOf(path) + 1 : 0),
  });
}

// ---------------------------------------------------------------------------------------------
// The calls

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
  const values = withLists(set, change.values);
  const { record } = change;
  const file = ownedFile(project, set);
  if (file !== undefined) {
    return editOwned(
      project,
      storage,
      file,
      set.name,
      (text) => setRecordFields(text, file, record, values),
      { ...change, values },
    );
  }
  if (set.source.kind === 'file' || set.source.kind === 'git') return refused(notOurs(set));
  if (record.key === undefined) return refused('A record in a document is named by its key.');
  return changeInDocument(project, storage, set, record.key, { ...change, values });
}

/**
 * Adds a record: at the end of a data file or a table, at the end of its group in sections, and as
 * a new document in a set of documents. Its values may be none, and are then mostly `unfit`.
 */
export async function addRecord(
  project: LoadedProject,
  storage: ProjectStorage,
  added: NewRecord,
): Promise<RecordAnswer> {
  const set = findSet(project, added.set);
  if (typeof set === 'string') return refused(set);
  const { source } = set;
  // The title of a new document is no field of its type, but the document needs one.
  const { [RECORD_TITLE_FIELD]: title, ...others } = added.values;
  const checked = source.kind === 'documents' && title !== undefined ? others : added.values;
  const wrong = unknownField(set, checked);
  if (wrong !== undefined) return refused(wrong);
  const values = withLists(set, added.values);
  const file = ownedFile(project, set);
  if (file === undefined && (source.kind === 'file' || source.kind === 'git')) {
    return refused(notOurs(set));
  }
  if (added.into !== undefined && (file !== undefined || source.kind === 'documents')) {
    return refused(`A record of "${set.name}" does not go into a document.`);
  }
  if (file !== undefined) {
    return editOwned(project, storage, file, set.name, (text) =>
      addToOwnedFile(text, file, values, added.generate),
    );
  }
  return source.kind === 'documents'
    ? addDocumentRecord(project, storage, set, source.type, added, values)
    : addToDocument(project, storage, set, added, values);
}

/**
 * Moves a record to before another, or to the end (ADR 0185): of its data file, of its table, or of
 * its group in the sections of its document. Only the order of the lines of that file changes. The
 * documents of a set of documents have no order of their own, so there it is refused.
 */
export async function moveRecord(
  project: LoadedProject,
  storage: ProjectStorage,
  move: RecordMove,
): Promise<RecordAnswer> {
  const set = findSet(project, move.set);
  if (typeof set === 'string') return refused(set);
  const { record, before } = move;
  const file = ownedFile(project, set);
  if (file !== undefined) {
    return editOwned(project, storage, file, set.name, (text) =>
      moveOwnedRecord(text, file, record, before),
    );
  }
  if (set.source.kind === 'file' || set.source.kind === 'git') return refused(notOurs(set));
  if (set.source.kind === 'documents') {
    return refused(`The records of "${set.name}" are documents, which have no order of their own.`);
  }
  if (record.key === undefined || (before !== undefined && before.key === undefined)) {
    return refused('A record in a document is named by its key.');
  }
  return moveInDocument(project, storage, set, record.key, before?.key);
}
