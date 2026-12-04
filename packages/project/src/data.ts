import {
  checkRecordSet,
  checkReferences,
  parseDataSource,
  type Block,
  type CheckedSet,
  type DataRecord,
  type DataSource,
  type Diagnostic,
  type Document,
  type ListItemBlock,
  type ProjectSettings,
  type RecordType,
  type Table,
} from '@stanza/core';
import { dataFileFormat, headerMismatches, readDataFile, tableRecords } from '@stanza/format';
import { inFile, type ProjectDiagnostic } from './diagnostics.js';
import { PROJECT_FILE } from './files.js';
import type { ProjectStorage } from './storage.js';

/**
 * The sets of data of a project (ADR 0108): the sets the catalogue names, read from their tables
 * and files and checked against their types, and the typed tables that it does not name, which
 * are checked too. References are checked across all of them.
 */

export interface LoadedDataSet {
  /** The name in the catalogue, or `<document>#<table ID>` for a typed table it does not name. */
  readonly name: string;
  /** True when the catalogue names the set. */
  readonly catalogued: boolean;
  readonly source: DataSource;
  /** The file the records are in: the document of a table, or the data file. */
  readonly file: string;
  readonly set: CheckedSet;
}

interface DocumentInput {
  readonly path: string;
  readonly document: Document;
}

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
  const sets: LoadedDataSet[] = [];
  const byPath = new Map(documents.map((d) => [d.path, d.document]));
  const named = new Set<string>();

  const add = (
    name: string,
    catalogued: boolean,
    source: DataSource,
    file: string,
    type: RecordType,
    records: readonly DataRecord[],
    writesKeys: boolean,
  ): void => {
    const checked = checkRecordSet({ name, type, records, writesKeys });
    diagnostics.push(...inFile(file, checked.diagnostics));
    sets.push({ name, catalogued, source, file, set: checked.set });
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

  for (const entry of settings.data ?? []) {
    const source = parseDataSource(entry.source);
    // A source that is no path was reported with the settings.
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
      const typeName = table.recordType ?? entry.type;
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
        table.recordType !== undefined &&
        entry.type !== table.recordType
      ) {
        diagnostics.push({
          file: PROJECT_FILE,
          severity: 'error',
          code: 'invalid-data-set',
          message: `The set "${entry.name}" names the type ${entry.type}, but its table is of ${table.recordType}.`,
          path: `data.${entry.name}.type`,
        });
      }
      const type = types.get(typeName);
      // A type the catalogue names and that does not exist was reported with the settings.
      if (type === undefined) {
        if (table.recordType !== undefined) {
          unknownType(source.document, typeName, { nodeId: source.id });
        }
        continue;
      }
      diagnostics.push(...inFile(source.document, headerMismatches(table, type)));
      add(entry.name, true, source, source.document, type, tableRecords(table, type), true);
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
    diagnostics.push(...inFile(source.path, read.diagnostics));
    add(entry.name, true, source, source.path, type, read.records, false);
  }

  // A typed table that the catalogue does not name is still a set of records of its type.
  for (const { path, document } of documents) {
    for (const table of tablesOf(document.blocks)) {
      // A table without an ID is reported by the checks of the document (ADR 0024).
      if (table.recordType === undefined || table.id === undefined) continue;
      const name = `${path}#${table.id}`;
      if (named.has(name)) continue;
      const type = types.get(table.recordType);
      if (type === undefined) {
        unknownType(path, table.recordType, { nodeId: table.id });
        continue;
      }
      const source: DataSource = { kind: 'table', document: path, id: table.id };
      diagnostics.push(...inFile(path, headerMismatches(table, type)));
      add(name, false, source, path, type, tableRecords(table, type), true);
    }
  }

  const checked = sets.map((loaded) => loaded.set);
  for (const loaded of sets) {
    diagnostics.push(...inFile(loaded.file, checkReferences(checked, loaded.set)));
  }
  return { sets, diagnostics };
}
