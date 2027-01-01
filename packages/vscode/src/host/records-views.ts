import type { DocumentType } from '@stanza/core';
import type { LoadedDataSet } from '@stanza/project';
import type { RecordsView } from '../shared/protocol.js';

/**
 * The document types with records in their sections (ADR 0118), for the editor: the rule of each,
 * the headings at its level that are sections and not records, and the keys of the set its records
 * are in, so that Insert record can give the next number of a sequence.
 */
export function recordsViews(
  documentTypes: readonly DocumentType[] | undefined,
  data: readonly LoadedDataSet[] | undefined,
): readonly RecordsView[] {
  return (documentTypes ?? []).flatMap((type): RecordsView[] => {
    const rule = type.records;
    if (rule === undefined) return [];
    const set = data?.find(
      (loaded) => loaded.source.kind === 'sections' && loaded.source.types.includes(type.name),
    );
    const keys = (set?.set.records ?? []).flatMap((record) =>
      record.key === undefined ? [] : [record.key],
    );
    return [
      {
        documentType: type.name,
        recordType: rule.type,
        level: rule.level,
        ...(rule.body !== undefined ? { body: rule.body } : {}),
        ...(rule.group !== undefined ? { group: rule.group } : {}),
        ...(rule.heading !== undefined ? { heading: rule.heading } : {}),
        named: type.sections
          .filter((section) => section.level === rule.level)
          .map((section) => section.heading),
        keys,
      },
    ];
  });
}
