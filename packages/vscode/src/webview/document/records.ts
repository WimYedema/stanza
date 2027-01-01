import type { RecordType } from '@stanza/core';
import type { RecordList } from '@stanza/editor';
import type { RecordsView } from '../../shared/protocol.js';

/**
 * The records of the document's type in its sections (ADR 0118), for the editor: the rule of the
 * type, with its record type, or undefined when the type has no records or the project
 * does not have the record type.
 */
export function typeRecords(
  views: readonly RecordsView[],
  recordTypes: readonly RecordType[],
  documentType: string | undefined,
): RecordList | undefined {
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
