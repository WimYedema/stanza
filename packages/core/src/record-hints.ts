import { inlineText, type Block } from './document.js';
import { fieldLines, splitRecordHeading } from './document-types.js';
import type { Hint } from './hints.js';

/**
 * The hints of records written by hand (ADR 0134, item 360): a heading with a key, or `name: value`
 * lists under headings, in a document without a type, offers Create records; a line of a record's
 * fields that names no field of its type offers Add field. Both open the Properties tab, since they
 * write `stanza.yaml` and ask for something first.
 */

/** What the record hints need to know of the document besides its blocks. */
export interface RecordHintContext {
  /** The document has a type: Create data set is not offered (ADR 0127). */
  readonly typed: boolean;
  /** The parts of the document whose sections are records: all of it, or some (ADR 0176). */
  readonly records?: readonly RecordHintPart[];
}

/** Sections that are records: the level of their headings, their record type and its fields. */
export interface RecordHintPart {
  readonly level: number;
  readonly recordType: string;
  readonly fields: ReadonlySet<string>;
  /** The index of its first block, and the index after its last. */
  readonly first: number;
  readonly last: number;
}

const textOf = (block: Block | undefined): string =>
  block?.type === 'heading' || block?.type === 'paragraph'
    ? block.content.map(inlineText).join('').trim()
    : '';

/** The lines of a list of fields under a heading, when every item is one `name: value`. */
function fieldList(block: Block | undefined) {
  if (block?.type !== 'list' || block.items.length === 0) return undefined;
  const lines = fieldLines(block);
  return lines.every((line) => line.ok) ? lines : undefined;
}

const CREATE_WHY = {
  key: 'A heading that starts with an ID, such as B-1, reads as an item of a list. With properties, the sections at this level get their IDs in order, their values are checked, and a table can list them.',
  lists:
    'Sections at this level each start with name: value lines, which read as properties. Set up as properties, their values are checked, the headings get IDs, and a table can list them.',
} as const;

/**
 * Create records, once per level, on the first heading that was touched or whose list was. A heading
 * in a part whose sections are records already is not looked at.
 */
function createHints(
  blocks: readonly Block[],
  parts: readonly RecordHintPart[],
  only: (index: number) => boolean,
): Hint[] {
  const done = (index: number): boolean =>
    parts.some((part) => index >= part.first && index < part.last);
  const listed = new Map<number, number>();
  blocks.forEach((block, index) => {
    if (block.type !== 'heading' || done(index)) return;
    if (fieldList(blocks[index + 1]) !== undefined) {
      listed.set(block.level, (listed.get(block.level) ?? 0) + 1);
    }
  });
  const offered = new Set<number>();
  const hints: Hint[] = [];
  blocks.forEach((block, index) => {
    if (block.type !== 'heading' || done(index) || offered.has(block.level)) return;
    const keyed = splitRecordHeading(textOf(block)) !== undefined;
    const lists = (listed.get(block.level) ?? 0) >= 2 && fieldList(blocks[index + 1]) !== undefined;
    const touched = only(index) || (lists && only(index + 1));
    if (!touched || (!keyed && !lists)) return;
    offered.add(block.level);
    hints.push({
      kind: 'create-records',
      first: index,
      last: index,
      label: 'Add properties to these sections…',
      why: keyed ? CREATE_WHY.key : CREATE_WHY.lists,
      conversion: { type: 'open', action: 'create-data-set' },
    });
  });
  return hints;
}

/** Add field, on the list of fields of a record that has lines naming no field of its type. */
function addFieldHints(
  blocks: readonly Block[],
  records: RecordHintPart,
  only: (index: number) => boolean,
): Hint[] {
  const hints: Hint[] = [];
  blocks.forEach((block, index) => {
    if (index < records.first || index >= records.last) return;
    const list = blocks[index + 1];
    if (block.type !== 'heading' || block.level !== records.level || list?.type !== 'list') return;
    if (!only(index + 1)) return;
    const unknown = fieldLines(list).flatMap((line) =>
      line.ok && !records.fields.has(line.name) ? [line.name] : [],
    );
    const [name] = unknown;
    if (name === undefined) return;
    hints.push({
      kind: 'add-field',
      first: index + 1,
      last: index + 1,
      label: unknown.length === 1 ? `Add property ${name}…` : 'Add properties…',
      why: `${unknown.length === 1 ? `The line ${name} is not a property` : `The lines ${unknown.join(', ')} are not properties`} of ${records.recordType} yet. Set up as properties, their values are kept, checked and shown in tables.`,
      conversion: { type: 'open', action: 'add-field' },
    });
  });
  return hints;
}

/**
 * The record hints of the blocks that `only` accepts, in the order of the document. Blocks that
 * are not looked at may be stand-ins, as long as the headings and the lists under them are there.
 */
export function findRecordHints(
  blocks: readonly Block[],
  context: RecordHintContext,
  only: (index: number) => boolean = () => true,
): Hint[] {
  const parts = context.records ?? [];
  const hints = parts.flatMap((part) => addFieldHints(blocks, part, only));
  if (context.typed) return hints;
  return [...hints, ...createHints(blocks, parts, only)].sort((a, b) => a.first - b.first);
}
