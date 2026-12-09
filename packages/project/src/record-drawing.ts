import {
  fieldLines,
  formatValue,
  plainCell,
  readFieldValue,
  recordField,
  recordSections,
  withRecordHeadingStyles,
  type Block,
  type Document,
  type DocumentType,
  type RecordType,
  type ReferenceText,
  type Table,
  type TableCell,
  type ValueFormats,
} from '@stanza/core';
import { splitList } from '@stanza/format';

/**
 * Records in sections as a build draws them (ADR 0118): the list of fields of each record becomes a
 * key-value table, a row per field with a value, its label in a header column and its value as a
 * view formats it. The result is for the build only; the file keeps its list.
 */

const textCell = (text: string): TableCell =>
  plainCell(text === '' ? [] : [{ type: 'text', text, marks: [] }]);

/** The key-value table of a list of fields, or undefined when it has no field with a value. */
function fieldTable(
  lines: ReturnType<typeof fieldLines>,
  type: RecordType,
  formats: ValueFormats | undefined,
  reference: ReferenceText | undefined,
): Table | undefined {
  const values = new Map<string, string>();
  for (const line of lines) {
    if (line.ok && line.value !== '' && !values.has(line.name)) values.set(line.name, line.value);
  }
  const rows = type.fields.flatMap((field): TableCell[][] => {
    const text = values.get(field.name);
    if (text === undefined || recordField(type, field.name) === undefined) return [];
    const read = readFieldValue(field.type, field.type.kind === 'list' ? splitList(text) : text);
    const shown = read.ok ? formatValue(field.type, read.value, formats, reference) : text;
    return [[textCell(field.label), textCell(shown)]];
  });
  if (rows.length === 0) return undefined;
  return { type: 'table', header: [], rows, headerColumn: true };
}

/**
 * The document with the lists of fields of its records drawn as key-value tables, and its record
 * headings in the style `record-heading` (ADR 0126).
 */
export function drawDocumentRecords(
  document: Document,
  documentTypes: readonly DocumentType[],
  recordTypes: readonly RecordType[],
  formats?: ValueFormats,
  reference?: ReferenceText,
): Document {
  const documentType = documentTypes.find((type) => type.name === document.meta.type);
  const rule = documentType?.records;
  const type = recordTypes.find((each) => each.name === rule?.type);
  if (documentType === undefined || type === undefined) return document;
  const drawn = new Map<number, Table | undefined>();
  const styled = withRecordHeadingStyles(document, documentType);
  for (const section of recordSections(styled, documentType)) {
    if (section.fields === undefined) continue;
    drawn.set(section.index + 1, fieldTable(fieldLines(section.fields), type, formats, reference));
  }
  if (drawn.size === 0) return styled;
  return {
    ...styled,
    blocks: styled.blocks.flatMap((block, index): Block[] => {
      if (!drawn.has(index)) return [block];
      const table = drawn.get(index);
      return table === undefined ? [] : [table];
    }),
  };
}
