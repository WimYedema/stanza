import {
  checkRecordSet,
  checkReferences,
  documentSet,
  parseDataSource,
  recordAreas,
  type Block,
  type CheckedSet,
  type DataRecord,
  type DataSource,
  type Diagnostic,
  type Document,
  type ListItemBlock,
  type NodeId,
  type ProjectSettings,
  type RecordType,
  type Table,
  REVISIONS_SET,
  REVISION_TYPE,
  VIEW_STANZA_KIND,
  revisionRecords,
} from '@stanza/core';
import {
  dataFileFormat,
  formProblems,
  formRecord,
  headerMismatches,
  readDataFile,
  readViewBlock,
  sectionRecords,
  tableRecords,
} from '@stanza/format';
import { inFile, type ProjectDiagnostic } from './diagnostics.js';
import { PROJECT_FILE } from './files.js';
import type { ProjectStorage } from './storage.js';

/**
 * The sets of data of a project (ADR 0108): the sets the catalogue names, read from their tables
 * and files and checked against their types, and the typed tables that it does not name, which
 * are the set their annotation names, or the set named after their type (ADR 0151). A form the
 * catalogue does not name is a set of its own. References are checked across all of them.
 */

/** Where the records of a set are: a table, a data file, or the documents of a type (ADR 0109). */
export type SetSource =
  | DataSource
  /**
   * Typed tables that the catalogue does not name, in the set their annotation or their type
   * names (ADR 0151): the tables in the order of the documents, and the table of each record.
   */
  | {
      readonly kind: 'tables';
      readonly type: string;
      readonly tables: readonly { readonly document: string; readonly id: NodeId }[];
      /** The index in `tables` of the table of each record, in order. */
      readonly of: readonly number[];
    }
  | { readonly kind: 'documents'; readonly type: string; readonly paths: readonly string[] }
  /** The sections of documents of some types (ADR 0118), with the document of each record. */
  | {
      readonly kind: 'sections';
      readonly types: readonly string[];
      readonly paths: readonly string[];
    }
  /**
   * The sections under headings that name their record type (ADR 0176), in the set that the heading
   * or its type names: the headings in the order of the documents, and the heading of each record.
   */
  | {
      readonly kind: 'headings';
      readonly type: string;
      readonly headings: readonly { readonly document: string; readonly id: NodeId }[];
      /** The index in `headings` of the heading of each record, in order. */
      readonly of: readonly number[];
    }
  /** The version tags of Git, the set `revisions` that Stanza makes (ADR 0173); no file holds it. */
  | { readonly kind: 'git' };

/** The document of each record of a set of sections, in order. */
export const sectionPaths = (
  source: Extract<SetSource, { kind: 'sections' | 'headings' }>,
): readonly string[] =>
  source.kind === 'sections'
    ? source.paths
    : source.of.map((index) => source.headings[index]?.document ?? '');

export interface LoadedDataSet {
  /**
   * The name in the catalogue; `<document>#<table ID>` for a typed table it does not name, and
   * `documents:<type>` for the documents of a type it does not name.
   */
  readonly name: string;
  /** True when the catalogue names the set. */
  readonly catalogued: boolean;
  readonly source: SetSource;
  /**
   * The file the records are in: the document of a table, or the data file. The records of a set
   * of documents are each in their own document, which `source.paths` gives in order.
   */
  readonly file: string;
  /** Set for a data file that Stanza owns and writes (ADR 0112). */
  readonly owned?: true;
  readonly set: CheckedSet;
  /** True when its records have errors of their own (ADR 0108), so a view of it may be wrong. */
  readonly hasErrors: boolean;
  /**
   * The problems of the set, in the files they are shown in: those of reading its table or file,
   * then those of its records and their references, with the place of the record they are about.
   */
  readonly problems: readonly SetProblem[];
}

/** A problem of a set (ADR 0114), with the one-based place of its record when it is about one. */
export interface SetProblem {
  readonly diagnostic: ProjectDiagnostic;
  readonly place?: number;
}

/** The place of the record a diagnostic of a set is about: the number after the set's name. */
function placeIn(set: string, diagnostic: Diagnostic): number | undefined {
  if (diagnostic.path?.startsWith(`${set}.`) !== true) return undefined;
  const place = Number(diagnostic.path.slice(set.length + 1).split('.')[0]);
  return Number.isInteger(place) && place > 0 ? place : undefined;
}

/** The problems of a set's records, each in the file it is shown in, with its place. */
function located(
  name: string,
  source: SetSource,
  file: string,
  diagnostics: readonly Diagnostic[],
): SetProblem[] {
  const moved =
    source.kind === 'documents'
      ? inDocuments(name, source.paths, diagnostics)
      : source.kind === 'sections' || source.kind === 'headings'
        ? inSections(name, sectionPaths(source), diagnostics)
        : source.kind === 'tables'
          ? inTables(name, source, diagnostics)
          : inFile(file, diagnostics);
  return moved.map((diagnostic, index) => {
    const raw = diagnostics[index];
    const place = raw === undefined ? undefined : placeIn(name, raw);
    return { diagnostic, ...(place !== undefined ? { place } : {}) };
  });
}

/**
 * The diagnostics of a set of documents, each moved to the document of its record: a path
 * `<set>.<place>.<field>` becomes `<field>` in the document at that place.
 */
function inDocuments(
  name: string,
  paths: readonly string[],
  diagnostics: readonly Diagnostic[],
): ProjectDiagnostic[] {
  return diagnostics.map((diagnostic) => {
    const rest =
      diagnostic.path?.startsWith(`${name}.`) === true
        ? diagnostic.path.slice(name.length + 1)
        : undefined;
    const dot = rest?.indexOf('.') ?? -1;
    const place = Number(dot === -1 ? rest : rest?.slice(0, dot));
    const file = Number.isInteger(place) ? paths[place - 1] : undefined;
    if (file === undefined) return { ...diagnostic, file: PROJECT_FILE };
    // In its own document, a record needs no "Record 2 of "adrs": " to say which it is.
    const moved: ProjectDiagnostic = {
      severity: diagnostic.severity,
      code: diagnostic.code,
      message: diagnostic.message
        .replace(/^Record \d+ of "[^"]*": /, '')
        .replace(
          /^Record \d+ of "[^"]*" has the key "([^"]*)" of record (\d+)\.$/,
          (_, key: string, earlier: string) =>
            `${paths[Number(earlier) - 1] ?? 'Another document'} has the key "${key}" as well.`,
        ),
      file,
      ...(dot === -1 || rest === undefined ? {} : { path: rest.slice(dot + 1) }),
      ...(diagnostic.fix !== undefined ? { fix: diagnostic.fix } : {}),
    };
    return moved;
  });
}

/**
 * The diagnostics of a set of sections, each moved to the document of its record, at the record's
 * heading, which the diagnostic names by its ID (ADR 0118).
 */
function inSections(
  name: string,
  paths: readonly string[],
  diagnostics: readonly Diagnostic[],
): ProjectDiagnostic[] {
  return diagnostics.map((diagnostic) => {
    const place = placeIn(name, diagnostic);
    const file = place === undefined ? undefined : paths[place - 1];
    if (file === undefined) return { ...diagnostic, file: PROJECT_FILE };
    const { path, ...rest } = diagnostic;
    // At its heading, a record needs no "Record 2 of "backlog": " to say which it is.
    const message = rest.message
      .replace(/^Record \d+ of "[^"]*": /, '')
      .replace(
        /^Record \d+ of "[^"]*" has the key "([^"]*)" of record (\d+)\.$/,
        (_, key: string, earlier: string) =>
          `Another record, in ${paths[Number(earlier) - 1] ?? 'the set'}, has the key "${key}" as well.`,
      );
    return {
      ...rest,
      message,
      file,
      ...(rest.nodeId === undefined && path !== undefined ? { path } : {}),
    };
  });
}

/**
 * The diagnostics of a set of tables, each moved to the document of its record's table, with the
 * place of the record counted in its table, as the row of a table of one set is (ADR 0151).
 */
function inTables(
  name: string,
  source: Extract<SetSource, { kind: 'tables' }>,
  diagnostics: readonly Diagnostic[],
): ProjectDiagnostic[] {
  // The place of each record in its own table, from 1.
  const counted = new Map<number, number>();
  const within = source.of.map((table) => {
    const place = (counted.get(table) ?? 0) + 1;
    counted.set(table, place);
    return place;
  });
  return diagnostics.map((diagnostic) => {
    const place = placeIn(name, diagnostic);
    const table = place === undefined ? undefined : source.tables[source.of[place - 1] ?? -1];
    if (place === undefined || table === undefined) {
      return { ...diagnostic, file: source.tables[0]?.document ?? PROJECT_FILE };
    }
    const rest = diagnostic.path?.slice(`${name}.${String(place)}`.length) ?? '';
    return {
      ...diagnostic,
      file: table.document,
      path: `${name}.${String(within[place - 1] ?? place)}${rest}`,
    };
  });
}

interface DocumentInput {
  readonly path: string;
  readonly document: Document;
}

/** Whether some documents have a view of the revisions, `data: revisions` (ADR 0173). */
function showsRevisions(documents: readonly { readonly document: Document }[]): boolean {
  const shows = (blocks: readonly (Block | ListItemBlock)[]): boolean =>
    blocks.some((block) =>
      block.type === 'stanza'
        ? block.kind === VIEW_STANZA_KIND && readViewBlock(block.text).view?.data === REVISIONS_SET
        : block.type === 'list' && block.items.some((item) => shows(item.blocks)),
    );
  return documents.some(({ document }) => shows(document.blocks));
}

/**
 * The records of a typed table, or the one record of a form (ADR 0113), with what is wrong with
 * its header or its rows.
 */
function recordsOf(
  table: Table,
  type: RecordType,
): { readonly records: readonly DataRecord[]; readonly problems: readonly Diagnostic[] } {
  return table.form !== undefined
    ? { records: [formRecord(table, type)], problems: formProblems(table, type) }
    : { records: tableRecords(table, type), problems: headerMismatches(table, type) };
}

/** The record type a table names, as a table of records or as a form. */
const typeOfTable = (table: Table): string | undefined => table.recordType ?? table.form;

/** The tables of a document, with those in list items, in order. */
function tablesOf(blocks: readonly (Block | ListItemBlock)[]): Table[] {
  return blocks.flatMap((block) =>
    block.type === 'table'
      ? [block]
      : block.type === 'list'
        ? block.items.flatMap((item) => tablesOf(item.blocks))
        : [],
  );
}

export async function loadData(
  storage: ProjectStorage,
  settings: ProjectSettings,
  documents: readonly DocumentInput[],
): Promise<{
  readonly sets: readonly LoadedDataSet[];
  readonly diagnostics: readonly ProjectDiagnostic[];
}> {
  const types = new Map((settings.recordTypes ?? []).map((type) => [type.name, type]));
  const diagnostics: ProjectDiagnostic[] = [];
  const sets: Omit<LoadedDataSet, 'hasErrors' | 'problems'>[] = [];
  const problems = new Map<string, SetProblem[]>();
  const invalid = new Set<string>();
  const byPath = new Map(documents.map((d) => [d.path, d.document]));
  const named = new Set<string>();

  const add = (
    name: string,
    catalogued: boolean,
    source: SetSource,
    file: string,
    type: RecordType,
    records: readonly DataRecord[],
    writesKeys: boolean,
    reading: readonly ProjectDiagnostic[] = [],
  ): void => {
    const checked = checkRecordSet({ name, type, records, writesKeys });
    if (checked.diagnostics.some((d) => d.severity === 'error')) invalid.add(name);
    const found = located(name, source, file, checked.diagnostics);
    diagnostics.push(...found.map((problem) => problem.diagnostic));
    problems.set(name, [...reading.map((diagnostic) => ({ diagnostic })), ...found]);
    // Only the records of a file that Stanza owns get keys written.
    const owned = source.kind === 'file' && writesKeys ? { owned: true as const } : {};
    sets.push({ name, catalogued, source, file, ...owned, set: checked.set });
  };
  const unknownType = (file: string, name: string, where: Partial<Diagnostic>): void => {
    diagnostics.push({
      file,
      severity: 'error',
      code: 'unknown-record-type',
      message: `"${name}" is no record type of ${PROJECT_FILE}.`,
      ...where,
    });
  };

  // The documents of a type are a set (ADR 0109): the one the catalogue names, or one of their own.
  const documentTypes = settings.documentTypes ?? [];
  const namedTypes = new Set<string>();
  const addDocuments = (name: string, catalogued: boolean, typeName: string): void => {
    const documentType = documentTypes.find((type) => type.name === typeName);
    const record = documentType?.record === undefined ? undefined : types.get(documentType.record);
    // A type that does not exist, or has no record, was reported with the settings.
    if (documentType === undefined || record === undefined) return;
    const set = documentSet(name, documentType, record, documents);
    const source: SetSource = { kind: 'documents', type: typeName, paths: set.paths };
    add(name, catalogued, source, PROJECT_FILE, set.type, set.records, false);
  };

  // The records in the sections of documents of some types are a set (ADR 0118).
  const sectionTypes = new Set<string>();
  const addSections = (name: string, catalogued: boolean, typeNames: readonly string[]): void => {
    const records: DataRecord[] = [];
    const paths: string[] = [];
    const reading: ProjectDiagnostic[] = [];
    let recordType: RecordType | undefined;
    for (const { path, document } of documents) {
      const documentType = documentTypes.find((type) => type.name === document.meta.type);
      if (documentType === undefined || !typeNames.includes(documentType.name)) continue;
      const rule = documentType.records;
      const type = rule === undefined ? undefined : types.get(rule.type);
      // A type without records, or of an unknown record type, was reported with the settings.
      if (type === undefined || (recordType !== undefined && recordType !== type)) continue;
      recordType = type;
      const read = sectionRecords(document, documentType, type);
      records.push(...read.records);
      paths.push(...read.records.map(() => path));
      reading.push(...inFile(path, read.problems));
    }
    if (recordType === undefined) return;
    diagnostics.push(...reading);
    const source: SetSource = { kind: 'sections', types: typeNames, paths };
    add(name, catalogued, source, PROJECT_FILE, recordType, records, true, reading);
  };

  for (const entry of settings.data ?? []) {
    if (entry.sections !== undefined) {
      for (const type of entry.sections) sectionTypes.add(type);
      addSections(entry.name, true, entry.sections);
      continue;
    }
    if (entry.documents !== undefined) {
      namedTypes.add(entry.documents);
      addDocuments(entry.name, true, entry.documents);
      continue;
    }
    // A set without a source, or one that is no path, was reported with the settings.
    const source = entry.source === undefined ? undefined : parseDataSource(entry.source);
    if (source === undefined) continue;
    const at = { path: `data.${entry.name}.source` };
    if (source.kind === 'table') {
      const document = byPath.get(source.document);
      const table =
        document === undefined
          ? undefined
          : tablesOf(document.blocks).find((t) => t.id === source.id);
      if (table === undefined) {
        diagnostics.push({
          file: PROJECT_FILE,
          severity: 'error',
          code: 'invalid-source',
          message:
            document === undefined
              ? `"${source.document}" is no document of the project.`
              : `${source.document} has no table with the ID ${source.id}.`,
          ...at,
        });
        continue;
      }
      named.add(`${source.document}#${source.id}`);
      const typeName = typeOfTable(table) ?? entry.type;
      if (typeName === undefined) {
        diagnostics.push({
          file: source.document,
          severity: 'error',
          code: 'unknown-record-type',
          message: `The table of the set "${entry.name}" has no record type; give it type="…" in its annotation.`,
          nodeId: source.id,
        });
        continue;
      }
      if (
        entry.type !== undefined &&
        typeOfTable(table) !== undefined &&
        entry.type !== typeOfTable(table)
      ) {
        diagnostics.push({
          file: PROJECT_FILE,
          severity: 'error',
          code: 'invalid-data-set',
          message: `The set "${entry.name}" names the type ${entry.type}, but its table is of ${typeOfTable(table) ?? ''}.`,
          path: `data.${entry.name}.type`,
        });
      }
      const type = types.get(typeName);
      // A type the catalogue names and that does not exist was reported with the settings.
      if (type === undefined) {
        if (typeOfTable(table) !== undefined) {
          unknownType(source.document, typeName, { nodeId: source.id });
        }
        continue;
      }
      // A typed table names its set itself (ADR 0151): the entry is not needed.
      if (table.recordType !== undefined && entry.type === undefined) {
        const message =
          entry.name === table.recordType
            ? `The set "${entry.name}" is a table of the type ${entry.name}, which names its set by its type; the entry can be taken out of the catalogue.`
            : `The set "${entry.name}" is a typed table, which can name its set itself: give the table set="${entry.name}" and take the entry out of the catalogue.`;
        diagnostics.push({
          file: PROJECT_FILE,
          severity: 'info',
          code: 'set-in-catalogue',
          message,
          path: `data.${entry.name}`,
        });
      }
      const read = recordsOf(table, type);
      const reading = inFile(source.document, read.problems);
      diagnostics.push(...reading);
      add(entry.name, true, source, source.document, type, read.records, true, reading);
      continue;
    }

    const type = entry.type === undefined ? undefined : types.get(entry.type);
    const format = dataFileFormat(source.path);
    if (type === undefined || format === undefined) continue;
    let bytes: Uint8Array;
    try {
      bytes = await storage.readBytes(source.path);
    } catch {
      diagnostics.push({
        file: PROJECT_FILE,
        severity: 'error',
        code: 'data-file-unreadable',
        message: `The data file "${source.path}" of the set "${entry.name}" cannot be read.`,
        ...at,
      });
      continue;
    }
    const read = readDataFile(bytes, {
      format,
      type,
      ...(entry.read !== undefined ? { read: entry.read } : {}),
      ...(entry.records !== undefined ? { records: entry.records } : {}),
    });
    const reading = inFile(source.path, read.diagnostics);
    diagnostics.push(...reading);
    // An owned file gets keys of Stanza's own, as a table does (ADR 0112).
    add(entry.name, true, source, source.path, type, read.records, entry.owned === true, reading);
  }

  // The typed tables that the catalogue does not name are the set their annotation names, or
  // the set named after their type (ADR 0151); a form is a set of its own.
  const catalogue = new Set((settings.data ?? []).map((entry) => entry.name));
  const groups = new Map<
    string,
    { type: RecordType; tables: { path: string; table: Table & { id: NodeId } }[] }
  >();
  for (const { path, document } of documents) {
    for (const table of tablesOf(document.blocks)) {
      // A table without an ID is reported by the checks of the document (ADR 0024).
      const typeName = typeOfTable(table);
      const id = table.id;
      if (typeName === undefined || id === undefined) continue;
      if (named.has(`${path}#${id}`)) continue;
      const type = types.get(typeName);
      if (type === undefined) {
        unknownType(path, typeName, { nodeId: id });
        continue;
      }
      if (table.form !== undefined) {
        const source: DataSource = { kind: 'table', document: path, id };
        const read = recordsOf(table, type);
        const reading = inFile(path, read.problems);
        diagnostics.push(...reading);
        add(`${path}#${id}`, false, source, path, type, read.records, true, reading);
        continue;
      }
      const setName = table.set ?? typeName;
      if (catalogue.has(setName)) {
        diagnostics.push({
          file: path,
          severity: 'error',
          code: 'invalid-data-set',
          message: `The set "${setName}" of this table is named in ${PROJECT_FILE} too; take it out of the catalogue, or give the table set="…" with another name.`,
          nodeId: id,
        });
        continue;
      }
      const group = groups.get(setName);
      if (group !== undefined && group.type !== type) {
        diagnostics.push({
          file: path,
          severity: 'error',
          code: 'invalid-data-set',
          message: `The set "${setName}" holds rows of the type ${group.type.name}, and this table is of ${type.name}; give it set="…" with another name.`,
          nodeId: id,
        });
        continue;
      }
      const tables = group?.tables ?? [];
      tables.push({ path, table: { ...table, id } });
      if (group === undefined) groups.set(setName, { type, tables });
    }
  }
  for (const [setName, { type, tables }] of groups) {
    const records: DataRecord[] = [];
    const of: number[] = [];
    const reading: ProjectDiagnostic[] = [];
    tables.forEach(({ path, table }, index) => {
      const read = recordsOf(table, type);
      records.push(...read.records);
      of.push(...read.records.map(() => index));
      reading.push(...inFile(path, read.problems));
    });
    diagnostics.push(...reading);
    const source: SetSource = {
      kind: 'tables',
      type: type.name,
      tables: tables.map(({ path, table }) => ({ document: path, id: table.id })),
      of,
    };
    const file = tables[0]?.path ?? PROJECT_FILE;
    // A view can show the set by its name, as one of the catalogue (ADR 0151).
    add(setName, true, source, file, type, records, true, reading);
  }

  // The sections under headings that name their record type are the set that the heading or the
  // type names (ADR 0176), as typed tables are.
  const parts = new Map<
    string,
    {
      type: RecordType;
      headings: { document: string; id: NodeId }[];
      of: number[];
      records: DataRecord[];
      reading: ProjectDiagnostic[];
    }
  >();
  for (const { path, document } of documents) {
    const found = recordAreas(document, { recordTypes: [...types.values()], documentTypes });
    diagnostics.push(...inFile(path, found.problems));
    for (const area of found.areas) {
      const type = types.get(area.name);
      if (type === undefined) continue;
      const nameless = (message: string): void => {
        diagnostics.push({
          file: path,
          severity: 'error',
          code: 'invalid-data-set',
          message,
          nodeId: area.under,
        });
      };
      if (catalogue.has(area.set)) {
        nameless(
          `The set "${area.set}" of these sections is named in ${PROJECT_FILE} too; take it out of the catalogue, or give the heading set="…" with another name.`,
        );
        continue;
      }
      if (groups.has(area.set)) {
        nameless(
          `The set "${area.set}" holds the rows of a table already, and a set is of tables or of sections; give the heading or the table set="…" with another name.`,
        );
        continue;
      }
      const part = parts.get(area.set) ?? { type, headings: [], of: [], records: [], reading: [] };
      if (part.type !== type) {
        nameless(
          `The set "${area.set}" holds records of the type ${part.type.name}, and these sections are of ${type.name}; give the heading set="…" with another name.`,
        );
        continue;
      }
      parts.set(area.set, part);
      const read = sectionRecords(document, area, type);
      part.records.push(...read.records);
      part.of.push(...read.records.map(() => part.headings.length));
      part.headings.push({ document: path, id: area.under });
      part.reading.push(...inFile(path, read.problems));
    }
  }
  for (const [name, { type, headings, of, records, reading }] of parts) {
    diagnostics.push(...reading);
    const source: SetSource = { kind: 'headings', type: type.name, headings, of };
    add(name, true, source, headings[0]?.document ?? PROJECT_FILE, type, records, true, reading);
  }

  for (const documentType of documentTypes) {
    if (!namedTypes.has(documentType.name)) {
      addDocuments(`documents:${documentType.name}`, false, documentType.name);
    }
    if (documentType.records !== undefined && !sectionTypes.has(documentType.name)) {
      addSections(`sections:${documentType.name}`, false, [documentType.name]);
    }
  }

  // The revisions from Git, when a view shows them and the project has no set of that name
  // (ADR 0173). Git is read only then.
  if (!sets.some((loaded) => loaded.name === REVISIONS_SET) && showsRevisions(documents)) {
    const tags = (await storage.versionTags?.()) ?? [];
    const records = revisionRecords(tags);
    add(REVISIONS_SET, true, { kind: 'git' }, PROJECT_FILE, REVISION_TYPE, records, false);
    if (records.length === 0) {
      const first = documents.find(({ document }) => showsRevisions([{ document }]));
      diagnostics.push({
        file: first?.path ?? PROJECT_FILE,
        severity: 'info',
        code: 'no-revisions',
        message: 'No revisions: the project has no version tags in Git.',
      });
    }
  }

  const checked = sets.map((loaded) => loaded.set);
  for (const loaded of sets) {
    const found = checkReferences(checked, loaded.set);
    if (found.some((d) => d.severity === 'error')) invalid.add(loaded.name);
    const references = located(loaded.name, loaded.source, loaded.file, found);
    diagnostics.push(...references.map((problem) => problem.diagnostic));
    problems.set(loaded.name, [...(problems.get(loaded.name) ?? []), ...references]);
  }
  return {
    sets: sets.map((loaded) => ({
      ...loaded,
      hasErrors: invalid.has(loaded.name),
      problems: problems.get(loaded.name) ?? [],
    })),
    diagnostics,
  };
}
