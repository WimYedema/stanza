import {
  withStyledRecordHeadings,
  fieldLines,
  formatValue,
  plainCell,
  readFieldValue,
  recordField,
  recordSections,
  referenceTo,
  type Block,
  type Document,
  type DocumentType,
  type Inline,
  type ListItemBlock,
  type RecordSource,
  type RecordType,
  type ReferenceText,
  type Table,
  type TableCell,
  type ValueFormats,
} from '@stanza/core';
import { ownKeyColumn, splitList } from '@stanza/format';
import { hrefOf } from './views.js';

/**
 * Records in sections as a build draws them (ADR 0118): the list of fields of each record becomes a
 * key-value table, a row per field with a value, its label in a header column and its value as a
 * view formats it. The result is for the build only; the file keeps its list. A value of a reference
 * field links to its record (ADR 0142).
 */

/** Where the records are, for the links of reference fields (ADR 0142), from a document at `path`. */
export interface RecordLinks {
  readonly path: string;
  readonly place: (type: string, key: string) => RecordSource | undefined;
}

const textCell = (text: string): TableCell =>
  plainCell(text === '' ? [] : [{ type: 'text', text, marks: [] }]);

/** The key-value table of a list of fields, or undefined when it has no field with a value. */
/** The keys of a reference field as linked text: each its record's title or key (ADR 0142). */
function linkedKeys(
  to: string,
  keys: readonly string[],
  reference: ReferenceText | undefined,
  links: RecordLinks | undefined,
): Inline[] {
  return keys.flatMap((key, index): Inline[] => {
    const text = reference?.(to, key) ?? key;
    const href = links === undefined ? undefined : hrefOf(links.path, links.place(to, key));
    const part: Inline = {
      type: 'text',
      text,
      marks: href === undefined ? [] : [{ type: 'link', href }],
    };
    return index === 0 ? [part] : [{ type: 'text', text: ', ', marks: [] }, part];
  });
}

function fieldTable(
  lines: ReturnType<typeof fieldLines>,
  type: RecordType,
  formats: ValueFormats | undefined,
  reference: ReferenceText | undefined,
  links: RecordLinks | undefined,
): Table | undefined {
  const values = new Map<string, string>();
  for (const line of lines) {
    if (line.ok && line.value !== '' && !values.has(line.name)) values.set(line.name, line.value);
  }
  const rows = type.fields.flatMap((field): TableCell[][] => {
    const text = values.get(field.name);
    if (text === undefined || recordField(type, field.name) === undefined) return [];
    const read = readFieldValue(field.type, field.type.kind === 'list' ? splitList(text) : text);
    const to = referenceTo(type, field.name);
    if (read.ok && to !== undefined) {
      const keys = typeof read.value === 'string' ? [read.value] : read.value;
      return [[textCell(field.label), plainCell(linkedKeys(to, keys, reference, links))]];
    }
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
  links?: RecordLinks,
): Document {
  const documentType = documentTypes.find((type) => type.name === document.meta.type);
  const rule = documentType?.records;
  const type = recordTypes.find((each) => each.name === rule?.type);
  if (documentType === undefined || type === undefined) return document;
  const drawn = new Map<number, Table | undefined>();
  const styled = withStyledRecordHeadings(document, { documentTypes });
  for (const section of recordSections(styled, documentType)) {
    if (section.fields === undefined) continue;
    drawn.set(
      section.index + 1,
      fieldTable(fieldLines(section.fields), type, formats, reference, links),
    );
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

/**
 * The document without the column of Stanza's own key in its tables of data (ADR 0145), for a
 * build: a reader of the DOCX does not see the key, as the author in the editor does not. The rows
 * keep their place, which is what the bookmarks of references to them go by (ADR 0121).
 */
export function withoutOwnKeys(document: Document, recordTypes: readonly RecordType[]): Document {
  const types = new Map(recordTypes.map((type) => [type.name, type]));
  const strip = <T extends Block | ListItemBlock>(blocks: readonly T[]): T[] =>
    blocks.map((block): T => {
      if (block.type === 'list') {
        return {
          ...block,
          items: block.items.map((item) => ({ ...item, blocks: strip(item.blocks) })),
        };
      }
      if (block.type !== 'table' || block.recordType === undefined) return block;
      const type = types.get(block.recordType);
      const column = type === undefined ? undefined : ownKeyColumn(block, type);
      if (column === undefined) return block;
      const without = <C>(cells: readonly C[]): C[] => cells.filter((_cell, at) => at !== column);
      return {
        ...block,
        header: without(block.header),
        rows: block.rows.map(without),
        ...(block.widths !== undefined ? { widths: without(block.widths) } : {}),
        ...(block.align !== undefined ? { align: without(block.align) } : {}),
      };
    });
  return { ...document, blocks: strip(document.blocks) };
}

/**
 * The documents of a project with the fields of their records drawn and linked, for what needs the
 * links a build makes: the rows that only a reference field names get their bookmark (ADR 0142).
 */
export function withRecordLinks(
  loaded: {
    readonly documents: readonly { readonly path: string; readonly document: Document }[];
    readonly settings:
      | {
          readonly documentTypes?: readonly DocumentType[] | undefined;
          readonly recordTypes?: readonly RecordType[] | undefined;
        }
      | undefined;
  },
  views: { readonly place?: RecordLinks['place'] },
): readonly { readonly document: Document }[] {
  const documentTypes = loaded.settings?.documentTypes ?? [];
  const recordTypes = loaded.settings?.recordTypes ?? [];
  const place = views.place ?? (() => undefined);
  return loaded.documents.map(({ path, document }) => ({
    document: drawDocumentRecords(document, documentTypes, recordTypes, undefined, undefined, {
      path,
      place,
    }),
  }));
}
