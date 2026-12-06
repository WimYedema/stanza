import {
  RECORD_TITLE_FIELD,
  fieldLines,
  recordField,
  recordSections,
  type Block,
  type CellBlock,
  type DataRecord,
  type Diagnostic,
  type Document,
  type DocumentType,
  type RawValue,
  type RecordSection,
  type RecordType,
} from '@stanza/core';
import { splitList } from './records.js';
import { serializeCellMarkdown } from './serialize.js';

/**
 * Records in sections (ADR 0118): in a document of a type with `records`, each section at their
 * level is a record. Its heading is the title, a list of `name: value` lines comes first, and the
 * rest of the section is the body, a field of rich text.
 */

const isRichText = (block: Block): block is CellBlock =>
  block.type === 'paragraph' || block.type === 'list';

/** Where a problem of a record is shown: a block with an ID, else its place in the document. */
function where(section: RecordSection, block?: Block, index?: number): Partial<Diagnostic> {
  if (block?.id !== undefined) return { nodeId: block.id };
  if (block !== undefined && index !== undefined) return { path: `blocks[${String(index)}]` };
  if (section.heading.id !== undefined) return { nodeId: section.heading.id };
  return { path: `blocks[${String(section.index)}]` };
}

/** The fields that a record's list may not hold, since its heading or its group gives them. */
function givenFields(type: DocumentType): ReadonlySet<string> {
  const given = new Set([RECORD_TITLE_FIELD]);
  if (type.records?.group !== undefined) given.add(type.records.group.field);
  if (type.records?.body !== undefined) given.add(type.records.body);
  return given;
}

/**
 * The records of a document's sections, with what is wrong with their lists of fields and their
 * bodies. The checks of the values against the record type are those of every set (ADR 0108).
 */
export function sectionRecords(
  document: Document,
  type: DocumentType,
  recordType: RecordType,
): { readonly records: readonly DataRecord[]; readonly problems: readonly Diagnostic[] } {
  const rule = type.records;
  if (rule === undefined) return { records: [], problems: [] };
  const given = givenFields(type);
  const records: DataRecord[] = [];
  const problems: Diagnostic[] = [];

  for (const section of recordSections(document, type)) {
    const report = (
      severity: Diagnostic['severity'],
      code: string,
      message: string,
      at = where(section),
    ): void => {
      problems.push({ severity, code, message, ...at });
    };
    const name = `The record "${section.text}"`;
    const values = new Map<string, RawValue>();
    values.set(RECORD_TITLE_FIELD, section.text);
    if (rule.group !== undefined && section.group !== undefined) {
      values.set(rule.group.field, section.group);
    }

    const order: string[] = [];
    for (const line of section.fields === undefined ? [] : fieldLines(section.fields)) {
      if (!line.ok) {
        report(
          'error',
          'record-field-line',
          `${name} has "${line.text}" in its list of fields, which is not one line of name: value.`,
        );
        continue;
      }
      const field = recordField(recordType, line.name);
      if (field === undefined || given.has(line.name)) {
        report(
          'error',
          'record-field-unknown',
          field === undefined
            ? `${name}: "${line.name}" is no field of ${recordType.name}.`
            : `${name}: ${line.name} comes from ${line.name === RECORD_TITLE_FIELD ? 'the heading' : line.name === rule.body ? 'the text after the list' : 'the heading of the group'}, not from the list.`,
        );
        continue;
      }
      if (order.includes(line.name)) {
        report('error', 'record-field-repeated', `${name} has ${line.name} twice.`);
        continue;
      }
      order.push(line.name);
      if (line.value === '') continue;
      values.set(line.name, field.type.kind === 'list' ? splitList(line.value) : line.value);
    }
    const typeOrder = recordType.fields.map((f) => f.name).filter((n) => order.includes(n));
    if (order.some((n, index) => n !== typeOrder[index])) {
      report(
        'warning',
        'record-field-order',
        `${name}: the fields are not in the order of ${recordType.name}; stanza format puts them in order.`,
      );
    }

    const body: CellBlock[] = [];
    section.body.forEach((block, offset) => {
      if (rule.body !== undefined && isRichText(block)) {
        body.push(block);
        return;
      }
      report(
        'error',
        'record-body-content',
        rule.body === undefined
          ? `${name} has no text of its own in a document of the type ${type.name}; only its list of fields.`
          : `The text of the record "${section.text}" holds paragraphs and lists, not a ${block.type === 'heading' ? 'heading of a lower level' : block.type}.`,
        where(section, block, section.bodyIndex + offset),
      );
    });
    if (rule.body !== undefined && body.length > 0) {
      values.set(rule.body, serializeCellMarkdown({ blocks: body }));
    }

    const id = section.heading.id;
    records.push({
      values,
      ...(recordType.key === undefined && id !== undefined ? { key: id } : {}),
      ...(id !== undefined ? { nodeId: id } : {}),
    });
  }
  return { records, problems };
}

/**
 * The document as `stanza format` writes its records (ADR 0118): each list of fields in the order
 * of the record type, without the fields that have no value. Lines that name no field, or are no
 * field at all, follow as they were, so nothing is lost. The order of the records is the author's.
 */
export function completeRecordSections(
  document: Document,
  type: DocumentType,
  recordType: RecordType,
): Document {
  const sections = recordSections(document, type);
  if (sections.length === 0) return document;
  const rank = new Map(recordType.fields.map((field, index) => [field.name, index]));
  const replaced = new Map<number, Block>();
  for (const section of sections) {
    const list = section.fields;
    if (list === undefined) continue;
    const lines = fieldLines(list);
    const items = list.items
      .map((item, index) => ({ item, line: lines[index], index }))
      .filter(({ line }) => !(line?.ok === true && rank.has(line.name) && line.value === ''))
      .sort((a, b) => {
        const ra = a.line?.ok === true ? (rank.get(a.line.name) ?? Infinity) : Infinity;
        const rb = b.line?.ok === true ? (rank.get(b.line.name) ?? Infinity) : Infinity;
        return ra - rb || a.index - b.index;
      })
      .map(({ item }) => item);
    const unchanged =
      items.length === list.items.length && items.every((item, i) => item === list.items[i]);
    if (unchanged) continue;
    replaced.set(section.index + 1, { ...list, items });
  }
  if (replaced.size === 0) return document;
  return {
    ...document,
    blocks: document.blocks.flatMap((block, index) => {
      if (!replaced.has(index)) return [block];
      const next = replaced.get(index);
      // A list whose every field was empty goes, as an empty list cannot be written.
      return next?.type === 'list' && next.items.length === 0
        ? []
        : next === undefined
          ? []
          : [next];
    }),
  };
}
