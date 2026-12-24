/**
 * The parts of a document whose sections are records, each with its record type: the whole document,
 * when its type says so (ADR 0118), or the parts under the headings that say so (ADR 0176).
 */
import {
  recordAreas,
  type Document,
  type DocumentType,
  type RecordArea,
  type RecordType,
} from '@stanza/core';

export interface TypedArea {
  readonly area: RecordArea;
  readonly recordType: RecordType;
}

/** The areas of a document; none for an area whose record type the project does not have. */
export function areasOf(
  document: Document,
  types: {
    readonly recordTypes?: readonly RecordType[] | undefined;
    readonly documentTypes?: readonly DocumentType[] | undefined;
  },
): readonly TypedArea[] {
  const { recordTypes = [], documentTypes = [] } = types;
  const documentType = documentTypes.find((type) => type.name === document.meta.type);
  const areas: readonly RecordArea[] =
    documentType?.records !== undefined
      ? [documentType]
      : recordAreas(document, { recordTypes, documentTypes }).areas;
  return areas.flatMap((area) => {
    const recordType = recordTypes.find((type) => type.name === area.records?.type);
    return recordType === undefined ? [] : [{ area, recordType }];
  });
}
