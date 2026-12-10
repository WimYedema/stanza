import { rowTarget, type Document, type RecordType } from '@stanza/core';
import { referableRows } from '@stanza/format';

/**
 * The keys of the rows of a document's typed tables, which typed text can name (ADR 0135), with
 * the target of a reference to each (ADR 0121). A key that two tables both have names no one row,
 * so it is left out.
 */
export function rowKeysOf(
  document: Document,
  types: readonly RecordType[],
): ReadonlyMap<string, string> {
  const keys = new Map<string, string>();
  const twice = new Set<string>();
  for (const row of referableRows(document, types)) {
    if (keys.has(row.key)) twice.add(row.key);
    keys.set(row.key, rowTarget(row.table, row.key));
  }
  for (const key of twice) keys.delete(key);
  return keys;
}

/** Whether two sets of keys are the same, so that the hints need not be looked for again. */
export function sameRowKeys(
  a: ReadonlyMap<string, string>,
  b: ReadonlyMap<string, string>,
): boolean {
  if (a.size !== b.size) return false;
  for (const [key, target] of a) if (b.get(key) !== target) return false;
  return true;
}
