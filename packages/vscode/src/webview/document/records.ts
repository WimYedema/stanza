import type { RecordType } from '@stanza/core';
import type { EditorRecords } from '@stanza/editor';
import type { RecordsView } from '../../shared/protocol.js';

/**
 * The records in the sections of the document (ADR 0118), for the editor: the rule of the
 * document's type, with its record type, or undefined when the type has no records or the project
 * does not have the record type.
 */
export function editorRecords(
  views: readonly RecordsView[],
  recordTypes: readonly RecordType[],
  documentType: string | undefined,
): EditorRecords | undefined {
  if (documentType === undefined) return undefined;
  const view = views.find((each) => each.documentType === documentType);
  const recordType = recordTypes.find((each) => each.name === view?.recordType);
  if (view === undefined || recordType === undefined) return undefined;
  return {
    rule: {
      type: view.recordType,
      level: view.level,
      ...(view.body !== undefined ? { body: view.body } : {}),
      ...(view.group !== undefined ? { group: view.group } : {}),
      ...(view.heading !== undefined ? { heading: view.heading } : {}),
    },
    recordType,
    named: view.named,
    keys: view.keys,
  };
}
