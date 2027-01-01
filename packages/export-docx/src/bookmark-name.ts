import type { NodeId } from '@stanza/core';

/**
 * Bookmarks are hidden, their names starting with `_` (ADR 0140), so Word's list of bookmarks does
 * not show one for every block. The prefix also keeps a name from starting with a digit, as an ID
 * can.
 */
export const BOOKMARK_PREFIX = '_keimeno_';

/**
 * The bookmark that the entry of a table of contents or of a list of figures or tables links to,
 * beside the block's own (ADR 0141). When Word updates the list it deletes the bookmarks that the
 * old entries link to, so they must not be the ones that references and comments need.
 */
export function tocBookmarkName(id: NodeId): string {
  return `_Toc_${id}`;
}

/** The bookmark of a block with an ID. */
export function bookmarkName(id: NodeId): string {
  return `${BOOKMARK_PREFIX}${id}`;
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
  return `${BOOKMARK_PREFIX}${table}_${hash.toString(16).padStart(8, '0')}`;
}
