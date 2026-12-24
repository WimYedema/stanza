import type { Node as EditorNode } from '@tiptap/pm/model';
import { PluginKey, type EditorState } from '@tiptap/pm/state';
import {
  recordAreas,
  type Block,
  type HeadingLevel,
  type HeadingRecords,
  type NodeId,
  type RecordSource,
  type RecordType,
  type RecordsRule,
} from '@stanza/core';

/**
 * Which headings of a document are records': those of its type (ADR 0118), or those under a heading
 * that says so (ADR 0176). The state carries it for what asks the style of a block from the state
 * alone: the marks a heading may carry follow `record-heading`, not the heading style of its level
 * (B-362).
 */

/** One list of records in sections: the rule that finds them, and what the editor needs of them. */
export interface RecordList {
  readonly rule: RecordsRule;
  readonly recordType: RecordType;
  /** The headings at the level of the records that are sections of the type, not records. */
  readonly named?: readonly string[];
  /** The keys of the records of the set, as the project was last read, for the next number. */
  readonly keys?: readonly string[];
  /** The name of the set, for the records under a heading (ADR 0176). */
  readonly set?: string;
}

/** Where a record is, and its title when it has one. */
export interface RecordPlace {
  readonly source: RecordSource;
  readonly title?: string;
}

/**
 * What the editor needs to know to find and edit the records in the sections of its document. The
 * document's own type or its headings say which sections are records, never both: with `document`,
 * a heading's `records` is not looked at, as the checks refuse it.
 */
export interface EditorRecords {
  /** The records of the document's type, when it has them (ADR 0118). */
  readonly document?: RecordList;
  /** The record types that a heading of the document can name in its `records` (ADR 0176). */
  readonly types?: readonly RecordType[];
  /** The keys of the records of a set, by its name, as the project was last read. */
  readonly setKeys?: (set: string) => readonly string[];
  /**
   * Where the record of a type with a key is, and its title, as the project was last read: a key in
   * a reference field is drawn as a link to it (ADR 0142).
   */
  readonly places?: (type: string, key: string) => RecordPlace | undefined;
}

/** A part of the document whose headings at one level are records: all of it, or one section. */
export interface RecordPart {
  readonly of: RecordList;
  /** The top-level index of the heading that says so; the whole document when it is left out. */
  readonly heading?: number;
  /** The top-level index of its first block, and the index after its last. */
  readonly first: number;
  readonly last: number;
}

/** The `records` of a heading node (ADR 0176), or undefined. */
export function headingRecords(node: EditorNode): HeadingRecords | undefined {
  if (node.type.name !== 'heading') return undefined;
  return (node.attrs['records'] ?? undefined) as HeadingRecords | undefined;
}

/** The parts of a document, while it and the records are the same: many drawings ask for them. */
const known = new WeakMap<EditorNode, { records: EditorRecords; parts: readonly RecordPart[] }>();

/** The parts of a document whose sections are records, in order. */
export function recordParts(
  doc: EditorNode,
  records: EditorRecords | undefined,
): readonly RecordPart[] {
  if (records === undefined) return [];
  if (records.document !== undefined) {
    return [{ of: records.document, first: 0, last: doc.childCount }];
  }
  const cached = known.get(doc);
  if (cached?.records === records) return cached.parts;
  const parts = headingParts(doc, records);
  known.set(doc, { records, parts });
  return parts;
}

function headingParts(doc: EditorNode, records: EditorRecords): readonly RecordPart[] {
  const { types = [], setKeys } = records;
  // Most documents have no such heading, and this runs for every edit.
  if (!doc.children.some((node) => headingRecords(node) !== undefined)) return [];
  const blocks: Block[] = [];
  doc.forEach((node) => {
    if (node.type.name !== 'heading') {
      blocks.push({ type: 'paragraph', content: [] });
      return;
    }
    const id: unknown = node.attrs['id'];
    const own = headingRecords(node);
    blocks.push({
      type: 'heading',
      level: Number(node.attrs['level']) as HeadingLevel,
      content: [],
      ...(typeof id === 'string' ? { id: id as NodeId } : {}),
      ...(own !== undefined ? { records: own } : {}),
    });
  });
  // What may be records, and what is refused, is decided in one place, for the checks and here.
  const { areas } = recordAreas(
    { meta: { fields: {} }, blocks },
    { recordTypes: types, documentTypes: [] },
  );
  return areas.flatMap((area): RecordPart[] => {
    const recordType = types.find((type) => type.name === area.name);
    if (recordType === undefined) return [];
    const keys = setKeys?.(area.set);
    return [
      {
        of: { rule: area.records, recordType, set: area.set, ...(keys ? { keys } : {}) },
        heading: area.first - 1,
        first: area.first,
        last: area.last,
      },
    ];
  });
}

/** The part that a top-level block is in, its own heading included. */
export function recordPartAt(
  doc: EditorNode,
  records: EditorRecords | undefined,
  index: number,
): RecordPart | undefined {
  return recordParts(doc, records).find(
    (part) => index >= (part.heading ?? part.first) && index < part.last,
  );
}

/** The plugin whose state gives the records of the editor's document, as they are now. */
export const recordsSourceKey = new PluginKey<() => EditorRecords | undefined>(
  'stanza-records-source',
);

/** The records of the document in a state, when it can have them. */
export function recordsIn(state: EditorState): EditorRecords | undefined {
  return recordsSourceKey.getState(state)?.();
}

/** Whether the heading at `pos` is the heading of a record: top level, at the level, not named. */
export function isRecordHeading(
  doc: EditorNode,
  pos: number,
  node: EditorNode,
  records: EditorRecords | undefined,
): boolean {
  if (records === undefined || node.type.name !== 'heading') return false;
  const $pos = doc.resolve(pos);
  if ($pos.depth !== 0) return false;
  const part = recordPartAt(doc, records, $pos.index(0));
  if (part === undefined || Number(node.attrs['level']) !== part.of.rule.level) return false;
  return !(part.of.named ?? []).includes(node.textContent.trim());
}
