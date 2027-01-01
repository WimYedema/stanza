import {
  HEADING_KEY,
  HEADING_KEY_SEPARATOR,
  RECORD_TITLE_FIELD,
  titleField,
  fieldLine,
  fieldLines,
  headingKeyField,
  nextInSequence,
  recordField,
  referenceTo,
  recordSections,
  splitRecordHeading,
  type Block,
  type CellBlock,
  type DataRecord,
  type Diagnostic,
  type Document,
  type DocumentType,
  type Heading,
  type Inline,
  type List,
  type ListItem,
  type RawValue,
  type RecordArea,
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
function givenFields(type: RecordArea): ReadonlySet<string> {
  const given = new Set([titleField(type.records)]);
  if (type.records?.group !== undefined) given.add(type.records.group.field);
  if (type.records?.body !== undefined) given.add(type.records.body);
  return given;
}

/**
 * The records of an area of a document, with what is wrong with their lists of fields and their
 * bodies. The checks of the values against the record type are those of every set (ADR 0108).
 */
export function sectionRecords(
  document: Document,
  area: RecordArea,
  recordType: RecordType,
): { readonly records: readonly DataRecord[]; readonly problems: readonly Diagnostic[] } {
  const rule = area.records;
  if (rule === undefined) return { records: [], problems: [] };
  const given = givenFields(area);
  const records: DataRecord[] = [];
  const problems: Diagnostic[] = [];

  for (const section of recordSections(document, area)) {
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
    values.set(titleField(rule), section.text);
    // The key in the heading, before the title (ADR 0126).
    const keyField = rule.heading === undefined ? undefined : headingKeyField(rule.heading);
    if (keyField !== undefined) {
      const split = splitRecordHeading(section.text);
      if (split === undefined) {
        report(
          'error',
          'record-heading-key',
          `${name} has no key in its heading: it starts with the key, a colon and a space, such as "B-158: ${section.text}". A key is letters, an optional hyphen and digits.`,
        );
      } else {
        values.set(titleField(rule), split.title);
        values.set(keyField, split.key);
      }
    }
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
      if (field !== undefined && line.name === keyField) {
        report(
          'warning',
          'record-key-in-list',
          `${name}: the key ${line.name} is in the heading, not in the list; stanza format moves it there.`,
        );
        // A heading without its key still has the key of the list.
        if (!values.has(keyField) && line.value !== '') values.set(keyField, line.value);
        continue;
      }
      if (field === undefined || given.has(line.name)) {
        report(
          'error',
          'record-field-unknown',
          field === undefined
            ? `${name}: "${line.name}" is no field of ${recordType.name}.`
            : `${name}: ${line.name} comes from ${line.name === titleField(rule) ? 'the heading' : line.name === rule.body ? 'the text after the list' : 'the heading of the group'}, not from the list.`,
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
          ? `${name} has no text of its own${area.under === undefined ? ` in a document of the type ${area.name}` : ''}; only its list of fields.`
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

/** A heading with `prefix` before its content, or with it taken off when `remove` is true. */
function withPrefix(heading: Heading, prefix: string, remove: boolean): Heading | undefined {
  const [first, ...rest] = heading.content;
  if (!remove) {
    const merged =
      first?.type === 'text' && first.marks.length === 0
        ? [{ ...first, text: prefix + first.text }, ...rest]
        : [plain(prefix), ...heading.content];
    return { ...heading, content: merged };
  }
  if (first?.type !== 'text' || !first.text.startsWith(prefix)) return undefined;
  const left = first.text.slice(prefix.length);
  return { ...heading, content: left === '' ? rest : [{ ...first, text: left }, ...rest] };
}

/** A heading with an ID before its text (ADR 0126). */
export const withHeadingKey = (heading: Heading, key: string): Heading =>
  withPrefix(heading, key + HEADING_KEY_SEPARATOR, false) ?? heading;

/** A heading without the ID before its text, or undefined when its text does not start with it. */
export const withoutHeadingKey = (heading: Heading, key: string): Heading | undefined =>
  withPrefix(heading, key + HEADING_KEY_SEPARATOR, true);

/**
 * The document as `stanza format` writes its records (ADR 0118): each list of fields in the order
 * of the record type, without the fields that have no value. Lines that name no field, or are no
 * field at all, follow as they were, so nothing is lost. The order of the records is the author's.
 *
 * Where the type puts the key in the heading (ADR 0126), a key in the list moves into a heading
 * that has none; where it does not, a key in a heading moves back into a list that has none.
 */
export function completeRecordSections(
  document: Document,
  area: RecordArea,
  recordType: RecordType,
): Document {
  const sections = recordSections(document, area);
  if (sections.length === 0) return document;
  const rank = new Map(recordType.fields.map((field, index) => [field.name, index]));
  const pattern = area.records?.heading;
  const inHeading = pattern === undefined ? undefined : headingKeyField(pattern);
  /** The blocks that change, by index; null for a block that goes. */
  const replaced = new Map<number, Block | null>();
  /** A list of fields to put after the heading at an index, for a record that had none. */
  const added = new Map<number, List>();

  for (const section of sections) {
    const list = section.fields;
    const lines = list === undefined ? [] : fieldLines(list);
    let items = (list?.items ?? []).map((item, index) => ({ item, line: lines[index], index }));
    const split = splitRecordHeading(section.text);

    if (inHeading !== undefined) {
      const at = items.find(({ line }) => line?.ok === true && line.name === inHeading);
      const value = at?.line?.ok === true ? at.line.value : '';
      const moves = split === undefined ? HEADING_KEY.test(value) : split.key === value;
      if (at !== undefined && moves) {
        if (split === undefined) {
          const heading = withPrefix(section.heading, value + HEADING_KEY_SEPARATOR, false);
          if (heading !== undefined) replaced.set(section.index, heading);
        }
        items = items.filter((each) => each !== at);
      }
    } else if (recordType.key !== undefined && split !== undefined) {
      const key = recordType.key;
      const listed = lines.some((line) => line.ok && line.name === key);
      const heading = withPrefix(section.heading, split.key + HEADING_KEY_SEPARATOR, true);
      if (!listed && heading !== undefined) {
        replaced.set(section.index, heading);
        const text = `${key}: ${split.key}`;
        const item = { blocks: [{ type: 'paragraph' as const, content: [plain(text)] }] };
        items = [{ item, line: fieldLine(text), index: -1 }, ...items];
      }
    }

    // A written link in a reference field is its key (ADR 0142): the line is written as text.
    items = items.map((each) => {
      const { line } = each;
      if (line?.ok !== true || referenceTo(recordType, line.name) === undefined) return each;
      if (!hasOnlyLinks(each.item)) return each;
      const text = line.value === '' ? `${line.name}:` : `${line.name}: ${line.value}`;
      return {
        ...each,
        item: { blocks: [{ type: 'paragraph' as const, content: [plain(text)] }] },
      };
    });

    const final = items
      .filter(({ line }) => !(line?.ok === true && rank.has(line.name) && line.value === ''))
      .sort((a, b) => {
        const ra = a.line?.ok === true ? (rank.get(a.line.name) ?? Infinity) : Infinity;
        const rb = b.line?.ok === true ? (rank.get(b.line.name) ?? Infinity) : Infinity;
        return ra - rb || a.index - b.index;
      })
      .map(({ item }) => item);
    if (list === undefined) {
      if (final.length > 0)
        added.set(section.index, { type: 'list', kind: 'bulleted', items: final });
      continue;
    }
    const unchanged =
      final.length === list.items.length && final.every((item, i) => item === list.items[i]);
    // A list whose every field was empty goes, as an empty list cannot be written.
    if (!unchanged)
      replaced.set(section.index + 1, final.length === 0 ? null : { ...list, items: final });
  }
  if (replaced.size === 0 && added.size === 0) return document;
  return {
    ...document,
    blocks: document.blocks.flatMap((block, index) => {
      const own = replaced.has(index) ? replaced.get(index) : block;
      const kept = own === null || own === undefined ? [] : [own];
      const list = added.get(index);
      return list === undefined ? kept : [...kept, list];
    }),
  };
}

const plain = (text: string): Inline => ({ type: 'text', text, marks: [] });

/** Whether a list item is one paragraph of text with a link in it and no other marks. */
function hasOnlyLinks(item: ListItem): boolean {
  const [only, ...rest] = item.blocks;
  if (only?.type !== 'paragraph' || rest.length > 0) return false;
  let linked = false;
  for (const inline of only.content) {
    if (inline.type !== 'text') return false;
    for (const mark of inline.marks) {
      if (mark.type !== 'link') return false;
      linked = true;
    }
  }
  return linked;
}

/** What Create data set is asked for (ADR 0127). */
export interface RecordSetup {
  /** The name of the record type, the document type and the set. */
  readonly name: string;
  /** The level of the records' headings. */
  readonly level: number;
  /** The prefix of the keys, such as `B-`. */
  readonly prefix: string;
}

/** The fields a record type made by Create data set has of its own, besides those found. */
export const SETUP_FIELDS = { key: 'number', title: RECORD_TITLE_FIELD, body: 'text' } as const;

/** What Create data set does to a document (ADR 0127). */
export interface RecordSetupPlan {
  /** The document with its type, and a key before each heading at the level that had none. */
  readonly document: Document;
  /** The headings at the level. */
  readonly headings: number;
  /** The keys given to headings that had none, in the order of the document. */
  readonly keys: readonly string[];
  /** The names of `name: value` lines under the headings, besides the fields it makes itself. */
  readonly fields: readonly string[];
}

/**
 * What Create data set does to a document (ADR 0127): it names its type, gives the next key of
 * the sequence to each heading at the level without one, and finds the fields its lists name. A
 * heading whose list holds its key keeps it there; `stanza format` moves it into the heading.
 */
export function planRecordSetup(document: Document, setup: RecordSetup): RecordSetupPlan {
  const type: DocumentType = {
    name: setup.name,
    records: { type: setup.name, level: setup.level },
    sections: [],
  };
  const sections = recordSections(document, type);
  const own = new Set<string>(Object.values(SETUP_FIELDS));
  const fields: string[] = [];
  const taken: string[] = [];
  const keyless: RecordSection[] = [];
  for (const section of sections) {
    const split = splitRecordHeading(section.text);
    let listed = false;
    for (const line of section.fields === undefined ? [] : fieldLines(section.fields)) {
      if (!line.ok) continue;
      if (line.name === SETUP_FIELDS.key && HEADING_KEY.test(line.value)) {
        taken.push(line.value);
        listed = true;
      } else if (!own.has(line.name) && !fields.includes(line.name)) {
        fields.push(line.name);
      }
    }
    if (split !== undefined) taken.push(split.key);
    else if (!listed) keyless.push(section);
  }
  const sequence = { prefix: setup.prefix, digits: 1 };
  const keys: string[] = [];
  const headings = new Map<number, Heading>();
  for (const section of keyless) {
    const key = nextInSequence(sequence, [...taken, ...keys]);
    keys.push(key);
    const heading = withPrefix(section.heading, key + HEADING_KEY_SEPARATOR, false);
    if (heading !== undefined) headings.set(section.index, heading);
  }
  return {
    document: {
      ...document,
      meta: { ...document.meta, type: setup.name },
      blocks: document.blocks.map((block, index) => headings.get(index) ?? block),
    },
    headings: sections.length,
    keys,
    fields,
  };
}
