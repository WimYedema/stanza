/**
 * Where a record type of the project is used (B-441, B-446): the tables and forms of its documents,
 * the document types and the headings whose sections are its records, the sets of the catalogue, and the fields of
 * other types that refer to it. A type with no use can be written again or changed freely.
 */
import type { Block, ListItemBlock, ValueType } from '@stanza/core';
import { PROJECT_FILE } from './files.js';
import type { LoadedProject } from './load.js';

/** One use of a record type: the file it is in and what uses it there. */
export interface RecordTypeUse {
  readonly path: string;
  readonly what: 'table' | 'form' | 'sections' | 'catalogue' | 'reference';
}

const blocksOf = (blocks: readonly (Block | ListItemBlock)[]): (Block | ListItemBlock)[] =>
  blocks.flatMap((block) =>
    block.type === 'list'
      ? [block, ...block.items.flatMap((item) => blocksOf(item.blocks))]
      : [block],
  );

/** The uses of the record type `name` in the project as it was loaded, in the order of its files. */
export function recordTypeUses(loaded: LoadedProject, name: string): readonly RecordTypeUse[] {
  const uses: RecordTypeUse[] = [];
  for (const { path, document } of loaded.documents) {
    for (const block of blocksOf(document.blocks)) {
      if (block.type === 'heading' && block.records?.type === name) {
        uses.push({ path, what: 'sections' });
      }
      if (block.type !== 'table') continue;
      if (block.recordType === name) uses.push({ path, what: 'table' });
      if (block.form === name) uses.push({ path, what: 'form' });
    }
  }
  const settings = loaded.settings;
  for (const type of settings?.documentTypes ?? []) {
    if (type.records?.type === name) uses.push({ path: PROJECT_FILE, what: 'sections' });
  }
  for (const entry of settings?.data ?? []) {
    if (entry.type === name) uses.push({ path: PROJECT_FILE, what: 'catalogue' });
  }
  const refersTo = (type: ValueType): boolean => type.kind === 'reference' && type.to === name;
  for (const type of settings?.recordTypes ?? []) {
    if (type.name === name) continue;
    for (const field of type.fields) {
      const value = field.type.kind === 'list' ? field.type.of : field.type;
      if (refersTo(value)) uses.push({ path: PROJECT_FILE, what: 'reference' });
    }
  }
  return uses;
}
