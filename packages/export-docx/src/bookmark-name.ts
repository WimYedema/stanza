import type { NodeId } from '@stanza/core';

/** Word bookmark names must start with a letter, and IDs can start with a digit. */
export function bookmarkName(id: NodeId): string {
  return `stanza_${id}`;
}

/**
 * The bookmark of a row of a table of a record type (ADR 0121): the table's ID and a hash of the
 * key, since a name holds only letters, digits and `_`, and at most 40 characters.
 */
export function rowBookmarkName(table: string, key: string): string {
  // FNV-1a over the UTF-16 code units: short, and the same in every export.
  let hash = 0x811c9dc5;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `stanza_${table}_${hash.toString(16).padStart(8, '0')}`;
}
