import {
  withStyledRecordHeadings,
  fieldLines,
  formatValue,
  normalizeInlines,
  plainCell,
  readFieldValue,
  recordSections,
  referenceTo,
  type Block,
  type Document,
  type DocumentType,
  type Inline,
  type ListItemBlock,
  type Paragraph,
  resolveCellStyle,
  valueCellStyle,
  type RecordFieldsStyle,
  type StyleName,
  type Stylesheet,
  type RecordSource,
  type RecordType,
  type ReferenceText,
  type Table,
  type ValueFormats,
} from '@stanza/core';
import { ownKeyColumn, splitList } from '@stanza/format';
import { areasOf } from './record-areas.js';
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

const plainText = (text: string): readonly Inline[] =>
  text === '' ? [] : [{ type: 'text', text, marks: [] }];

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

/** How the values of a record are written, and where its references go. */
interface FieldDrawing {
  readonly formats: ValueFormats | undefined;
  readonly reference: ReferenceText | undefined;
  readonly links: RecordLinks | undefined;
}

interface ShownField {
  readonly label: string;
  readonly value: readonly Inline[];
  /** The cell style of a value of a choice that has one (ADR 0181). */
  readonly style?: StyleName;
}

/** The fields of a list that have a value, in the order of the type, as they are shown. */
function shownFields(
  lines: ReturnType<typeof fieldLines>,
  type: RecordType,
  { formats, reference, links }: FieldDrawing,
): readonly ShownField[] {
  const values = new Map<string, string>();
  for (const line of lines) {
    if (line.ok && line.value !== '' && !values.has(line.name)) values.set(line.name, line.value);
  }
  return type.fields.flatMap((field) => {
    const text = values.get(field.name);
    if (text === undefined) return [];
    const read = readFieldValue(field.type, field.type.kind === 'list' ? splitList(text) : text);
    const to = referenceTo(type, field.name);
    if (read.ok && to !== undefined) {
      const keys = typeof read.value === 'string' ? [read.value] : read.value;
      return [{ label: field.label, value: linkedKeys(to, keys, reference, links) }];
    }
    const shown = read.ok ? formatValue(field.type, read.value, formats, reference) : text;
    const style = valueCellStyle(field, text);
    return [
      { label: field.label, value: plainText(shown), ...(style !== undefined ? { style } : {}) },
    ];
  });
}

/** The key-value table of a list of fields: a row for each, its label in a header column. */
const fieldTable = (fields: readonly ShownField[], type: RecordType): Table => ({
  type: 'table',
  header: [],
  rows: fields.map(({ label, value, style }) => [
    plainCell(plainText(label)),
    { ...plainCell(value), ...(style !== undefined ? { style } : {}) },
  ]),
  headerColumn: true,
  // As wide for every record of the type (ADR 0182).
  labels: type.fields.map((field) => field.label),
});

/** What the stylesheet says of the properties of records: how they are drawn, and their values. */
export type RecordLooks = Pick<Stylesheet, 'recordFields' | 'cellStyles'>;

/** A value on a line in the character style of its cell style; a line has no cell to color. */
function inValueStyle(
  value: readonly Inline[],
  style: StyleName | undefined,
  stylesheet: RecordLooks,
): readonly Inline[] {
  const name = style === undefined ? undefined : resolveCellStyle(stylesheet, style)?.textStyle;
  return name === undefined
    ? value
    : value.map((run) => ({ ...run, marks: [...run.marks, { type: 'style', name }] }));
}

/**
 * The lines of a list of fields (ADR 0180): each its label, a tab, which goes to the hanging indent
 * of the paragraph style, and its value.
 */
const fieldParagraphs = (
  fields: readonly ShownField[],
  { style, label: look }: RecordFieldsStyle,
  stylesheet: RecordLooks,
): readonly Paragraph[] =>
  fields.map(({ label, value, style: valueStyle }) => ({
    type: 'paragraph',
    style,
    content: normalizeInlines([
      {
        type: 'text',
        text: label,
        marks: look === undefined ? [] : [{ type: 'style', name: look }],
      },
      { type: 'text', text: '\t', marks: [] },
      ...inValueStyle(value, valueStyle, stylesheet),
    ]),
  }));

/**
 * The document with the lists of fields of its records drawn, and its record headings in the style
 * `record-heading` (ADR 0126). The fields are a key-value table, or lines in the paragraph style
 * that the stylesheet names for them (ADR 0180).
 */
export function drawDocumentRecords(
  document: Document,
  documentTypes: readonly DocumentType[],
  recordTypes: readonly RecordType[],
  formats?: ValueFormats,
  reference?: ReferenceText,
  links?: RecordLinks,
  looks: RecordLooks = {},
): Document {
  const areas = areasOf(document, { recordTypes, documentTypes });
  if (areas.length === 0) return document;
  const drawn = new Map<number, readonly Block[]>();
  const styled = withStyledRecordHeadings(document, { recordTypes, documentTypes });
  for (const { area, recordType } of areas) {
    for (const section of recordSections(styled, area)) {
      if (section.fields === undefined) continue;
      const fields = shownFields(fieldLines(section.fields), recordType, {
        formats,
        reference,
        links,
      });
      const blocks =
        fields.length === 0
          ? []
          : looks.recordFields === undefined
            ? [fieldTable(fields, recordType)]
            : fieldParagraphs(fields, looks.recordFields, looks);
      drawn.set(section.index + 1, blocks);
    }
  }
  if (drawn.size === 0) return styled;
  return {
    ...styled,
    blocks: styled.blocks.flatMap((block, index) => drawn.get(index) ?? [block]),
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
