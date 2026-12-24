import {
  indexReferences,
  parseRowTarget,
  type Diagnostic,
  type Document,
  type NodeId,
  type ProjectReferenceIndex,
} from '@stanza/core';
import type { LoadedDataSet } from './data.js';
import { inFile, type ProjectDiagnostic } from './diagnostics.js';

/** The tables of record types, by their ID: the index of the row of each key (ADR 0121). */
export type TableRows = ReadonlyMap<NodeId, ReadonlyMap<string, number>>;

/**
 * The rows of the tables of record types, from the sets read from them. A form is a table too,
 * but its rows are fields, not records, so it is left out. The first row with a key is the row
 * of that key; a second one is a `duplicate-key` of the set.
 */
export function tableRows(data: readonly LoadedDataSet[]): TableRows {
  const rows = new Map<NodeId, Map<string, number>>();
  const keep = (table: NodeId, key: string | undefined, row: number | undefined): void => {
    const keys = rows.get(table) ?? new Map<string, number>();
    rows.set(table, keys);
    if (key !== undefined && row !== undefined && !keys.has(key)) keys.set(key, row);
  };
  for (const loaded of data) {
    const { source } = loaded;
    const records = loaded.set.records;
    if (records.some((record) => record.record.row === undefined)) continue;
    if (source.kind === 'table') {
      if (rows.has(source.id)) continue;
      rows.set(source.id, new Map());
      for (const record of records) keep(source.id, record.key, record.record.row);
    } else if (source.kind === 'tables') {
      // The rows of each of the set's tables (ADR 0151).
      for (const table of source.tables) if (!rows.has(table.id)) rows.set(table.id, new Map());
      records.forEach((record, index) => {
        const table = source.tables[source.of[index] ?? -1];
        if (table !== undefined) keep(table.id, record.key, record.record.row);
      });
    }
  }
  return rows;
}

/**
 * Checks that each reference to a row names a table of a record type and a key it has (ADR
 * 0121). A table that is not in the project, and a block in the same document that is not a
 * table, are reported by the checks of the document.
 */
export function checkRowReferences(
  documents: readonly { readonly path: string; readonly document: Document }[],
  index: ProjectReferenceIndex,
  rows: TableRows,
): readonly ProjectDiagnostic[] {
  const diagnostics: ProjectDiagnostic[] = [];
  for (const { path, document } of documents) {
    const found: Diagnostic[] = [];
    for (const reference of indexReferences(document).references) {
      const row = reference.computed === true ? undefined : parseRowTarget(reference.target);
      if (row === undefined) continue;
      const target = index.duplicates.has(row.table) ? undefined : index.targets.get(row.table);
      if (target === undefined) continue;
      const keys = rows.get(row.table);
      let message: string | undefined;
      if (target.kind !== 'table') {
        if (target.file !== path) {
          message = `The reference "${reference.text}" points at a row of ${row.table}, which is not a table.`;
        }
      } else if (keys === undefined) {
        message = `The reference "${reference.text}" points at a row of the table ${row.table}, which is not a table of a record type, so its rows have no keys.`;
      } else if (!keys.has(row.key)) {
        message = `The reference "${reference.text}" points at the row "${row.key}" of the table ${row.table}, which has no row with that key.`;
      }
      if (message === undefined) continue;
      found.push({
        severity: 'error',
        code: reference.property === true ? 'property-reference-unknown' : 'broken-reference',
        message,
        path: reference.path,
        ...(reference.blockId !== undefined ? { nodeId: reference.blockId } : {}),
      });
    }
    diagnostics.push(...inFile(path, found));
  }
  return diagnostics;
}

/**
 * The rows that a reference of the project points at, by the ID of their table: the key of each
 * row by its index. The DOCX of a table's document gives each a bookmark (ADR 0121).
 */
export function referredRows(
  documents: readonly { readonly document: Document }[],
  rows: TableRows,
): ReadonlyMap<string, ReadonlyMap<number, string>> {
  const referred = new Map<string, Map<number, string>>();
  for (const { document } of documents) {
    for (const reference of indexReferences(document).references) {
      const row = reference.computed === true ? undefined : parseRowTarget(reference.target);
      const index = row === undefined ? undefined : rows.get(row.table)?.get(row.key);
      if (row === undefined || index === undefined) continue;
      const keys = referred.get(row.table) ?? new Map<number, string>();
      keys.set(index, row.key);
      referred.set(row.table, keys);
    }
  }
  return referred;
}
