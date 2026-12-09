import type { Node as EditorNode } from '@tiptap/pm/model';
import { PluginKey, type EditorState } from '@tiptap/pm/state';
import type { RecordsRule } from '@stanza/core';

/**
 * Which headings of a document are records' (ADR 0118), for what asks the style of a block from
 * the state alone: the marks a heading may carry follow `record-heading`, not the heading style of
 * its level (B-362). The state carries the records of the editor's document type.
 */

/** What says which headings are records': the rule of the type and its named sections. */
export interface RecordHeadings {
  readonly rule: RecordsRule;
  /** The headings at the level of the records that are sections of the type, not records. */
  readonly named?: readonly string[];
}

/** The plugin whose state gives the records of the editor's document, as they are now. */
export const recordsSourceKey = new PluginKey<() => RecordHeadings | undefined>(
  'stanza-records-source',
);

/** The records of the document in a state, when its type has them. */
export function recordsIn(state: EditorState): RecordHeadings | undefined {
  return recordsSourceKey.getState(state)?.();
}

/** Whether the heading at `pos` is the heading of a record: top level, at the level, not named. */
export function isRecordHeading(
  doc: EditorNode,
  pos: number,
  node: EditorNode,
  records: RecordHeadings | undefined,
): boolean {
  if (records === undefined || node.type.name !== 'heading') return false;
  if (Number(node.attrs['level']) !== records.rule.level) return false;
  if (doc.resolve(pos).depth !== 0) return false;
  return !(records.named ?? []).includes(node.textContent.trim());
}
