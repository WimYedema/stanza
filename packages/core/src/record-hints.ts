import { inlineText, type Block } from './document.js';
import { fieldLines, splitRecordHeading } from './document-types.js';
import type { Hint } from './hints.js';

/**
 * The hints of records written by hand (ADR 0134, item 360): a heading with a key, or `name: value`
 * lists under headings, offers Create records; a line of a record's
 * fields that names no field of its type offers Add field. Both open the Properties tab, since they
 * write `keimeno.yaml` and ask for something first.
 */

/** What the record hints need to know of the document besides its blocks. */
export interface RecordHintContext {
  /** The document has a type, so it cannot get one for all its sections (ADR 0127). */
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

/** Whether the block at an index is the heading of a record, in a part whose sections are records. */
export function isRecordHeadingAt(
  blocks: readonly Block[],
  { records = [] }: RecordHintContext,
  index: number,
): boolean {
  const block = blocks[index];
  return (
    block?.type === 'heading' &&
    records.some((part) => part.level === block.level && index >= part.first && index < part.last)
  );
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
 * The sections that a heading would get properties with (ADR 0177): those beside it, by the index
 * of the heading above them, or the whole document at its level, directly under the title or with
 * no heading above; undefined where it cannot get them, since it skips a level.
 */
function groupOf(blocks: readonly Block[], index: number): number | 'document' | undefined {
  const own = blocks[index];
  if (own?.type !== 'heading') return undefined;
  let at = index - 1;
  for (; at >= 0; at -= 1) {
    const block = blocks[at];
    if (block?.type === 'heading' && block.level < own.level) break;
  }
  const above = blocks[at];
  if (above?.type !== 'heading') return 'document';
  const headings = blocks.flatMap((block) => (block.type === 'heading' ? [block] : []));
  const titled =
    above === headings[0] &&
    above.level === 1 &&
    headings.every((each) => each === above || each.level > 1);
  if (titled) return 'document';
  return above.level === own.level - 1 ? at : undefined;
}

/**
 * Create records, once for the headings beside each other, on the first that was touched or whose
 * list was. A heading in a part whose sections are records already is not looked at. A type for the
 * whole document is for one without a type, in which no section has records.
 */
function createHints(
  blocks: readonly Block[],
  context: RecordHintContext,
  only: (index: number) => boolean,
): Hint[] {
  const parts = context.records ?? [];
  const whole = !context.typed && parts.length === 0;
  const candidates = blocks.flatMap((block, index) => {
    if (block.type !== 'heading') return [];
    if (parts.some((part) => index >= part.first && index < part.last)) return [];
    const keyed = splitRecordHeading(textOf(block)) !== undefined;
    const fields = fieldList(blocks[index + 1]) !== undefined;
    if (!keyed && !fields) return [];
    const group = groupOf(blocks, index);
    if (group === undefined || (group === 'document' && !whole)) return [];
    return [{ index, keyed, fields, beside: `${String(group)}/${String(block.level)}` }];
  });
  const listed = (beside: string): number =>
    candidates.filter((each) => each.beside === beside && each.fields).length;
  const offered = new Set<string>();
  return candidates.flatMap(({ index, keyed, fields, beside }): Hint[] => {
    if (offered.has(beside)) return [];
    const lists = fields && listed(beside) >= 2;
    const touched = only(index) || (lists && only(index + 1));
    if (!touched || (!keyed && !lists)) return [];
    offered.add(beside);
    return [
      {
        kind: 'create-records',
        first: index,
        last: index,
        label: 'Add properties to these sections…',
        why: keyed ? CREATE_WHY.key : CREATE_WHY.lists,
        conversion: { type: 'open', action: 'create-data-set' },
      },
    ];
  });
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
  return [...hints, ...createHints(blocks, context, only)].sort((a, b) => a.first - b.first);
}
