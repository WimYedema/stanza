import {
  RECORD_TITLE_FIELD,
  defaultLabel,
  documentSections,
  fieldLines,
  isHeadingKeyPrefix,
  nextInSequence,
  parseSequence,
  plainCell,
  recordSections,
  splitRecordHeading,
  type Block,
  type Document,
  type DocumentSection,
  type Heading,
  type NodeId,
  type RecordSection,
  type RecordType,
} from '@stanza/core';
import { SETUP_FIELDS, withHeadingKey, withoutHeadingKey } from './record-sections.js';
import { guessColumnType, nameOf, unique, type PlannedField } from './table-data.js';

/**
 * The sections under a heading get properties (ADR 0176, ADR 0177): which headings of a document
 * can, a record type with a field for each `name: value` line found, each field's type guessed from
 * all its values, and an ID in each heading when one has an ID already. The Properties tab shows
 * the plan; the host writes the record type and changes the document as `withSectionData` does.
 */

/** What the sections beside a heading get, before the author changes anything. */
export interface SectionDataPlan {
  /** The heading above them, which will say that they are records, and its text. */
  readonly under: NodeId;
  readonly title: string;
  /** The name of the record type, and its label: the text of the heading above. */
  readonly name: string;
  readonly label: string;
  /** How many sections there are, and how many have `name: value` lines. */
  readonly sections: number;
  readonly listed: number;
  /** The properties found in those lines. */
  readonly fields: readonly PlannedField[];
  /** The prefix of the IDs that the headings start with, such as `REQ-`; none when none has one. */
  readonly prefix?: string;
  /** The sections that start with a list with other lines, which will be reported as wrong. */
  readonly otherLists: readonly string[];
}

/**
 * What a heading can be given:
 *
 * - `sections`: the headings beside it, under the one above them;
 * - `chapters`: the same, but the one above them is the document's title, so that they are likely
 *   to be of different kinds: only with questions;
 * - `document`: nothing above it says so, but the whole document can be a list (ADR 0127);
 * - `none`: nothing, with the reason when an author could expect it.
 */
export type SectionDataOffer =
  | { readonly kind: 'sections' | 'chapters'; readonly plan: SectionDataPlan }
  | { readonly kind: 'document' }
  | { readonly kind: 'none'; readonly reason?: string };

const NONE: SectionDataOffer = { kind: 'none' };

/**
 * What the heading `id` can be given, in a document whose type does not make its sections records.
 * `taken` are the names of the project's record types and sets.
 */
export function offerSectionData(
  document: Document,
  id: NodeId,
  taken: ReadonlySet<string>,
): SectionDataOffer {
  const all = documentSections(document);
  const at = all.findIndex((section) => section.heading.id === id);
  const own = all[at];
  if (own === undefined) return NONE;
  const above = headingsAbove(all, at);
  // A record, or a heading in one, has its properties already.
  if (above.some((section) => section.heading.records !== undefined)) return NONE;
  const parent = above.at(-1);
  const untyped = document.meta.type === undefined;
  const chapters = parent !== undefined && isTitle(all, parent);
  if (untyped && (parent === undefined || chapters)) {
    const other = all.find((section) => section.heading.records !== undefined);
    return other === undefined
      ? { kind: 'document' }
      : {
          kind: 'none',
          reason: `"${other.text}" has sections with properties already, so the whole document cannot be one list.`,
        };
  }
  const under = parent?.heading.id;
  if (parent === undefined || under === undefined) return NONE;
  if (own.heading.level !== parent.heading.level + 1) return NONE;
  const inside = all.find(
    (section) =>
      section.heading.records !== undefined &&
      section.index > parent.index &&
      section.index <= parent.index + parent.blocks.length,
  );
  if (inside !== undefined) {
    return {
      kind: 'none',
      reason: `"${inside.text}" has sections with properties already, and a section with properties holds no others.`,
    };
  }
  const plan = planOf(sectionsUnder(document, parent.heading), {
    under,
    title: parent.text,
    taken,
  });
  return { kind: chapters ? 'chapters' : 'sections', plan };
}

/** The headings that hold a heading, from the outermost. */
function headingsAbove(all: readonly DocumentSection[], at: number): readonly DocumentSection[] {
  const own = all[at];
  if (own === undefined) return [];
  return all.filter(
    (section) => section.index < own.index && own.index <= section.index + section.blocks.length,
  );
}

/** Whether a heading is the title of the document: the first, and the only one of level 1. */
function isTitle(all: readonly DocumentSection[], section: DocumentSection): boolean {
  return (
    section === all[0] &&
    section.heading.level === 1 &&
    all.every((each) => each === section || each.heading.level > 1)
  );
}

/** The sections one level below a heading, read as records will be. */
function sectionsUnder(document: Document, heading: Heading): readonly RecordSection[] {
  if (heading.id === undefined) return [];
  return recordSections(document, {
    name: '',
    records: { type: '', level: heading.level + 1 },
    sections: [],
    under: heading.id,
  });
}

function planOf(
  sections: readonly RecordSection[],
  parent: { readonly under: NodeId; readonly title: string; readonly taken: ReadonlySet<string> },
): SectionDataPlan {
  const values = new Map<string, string[]>();
  const otherLists: string[] = [];
  let listed = 0;
  for (const section of sections) {
    const lines = section.fields === undefined ? [] : fieldLines(section.fields);
    if (lines.some((line) => line.ok)) listed += 1;
    if (lines.some((line) => !line.ok)) otherLists.push(section.text);
    for (const line of lines) {
      // The heading is the title, so a line cannot give it.
      if (!line.ok || line.name === RECORD_TITLE_FIELD) continue;
      values.set(line.name, [...(values.get(line.name) ?? []), line.value]);
    }
  }
  const label = parent.title || 'Section';
  const prefix = sections
    .map((section) => splitRecordHeading(section.text)?.key)
    .map((key) => (key === undefined ? undefined : /^[A-Za-z]+-?/.exec(key)?.[0]))
    .find((each) => each !== undefined);
  return {
    under: parent.under,
    title: parent.title,
    name: unique(nameOf(label) || 'section', parent.taken),
    label,
    sections: sections.length,
    listed,
    fields: [...values].map(([name, found]) => ({
      name,
      label: defaultLabel(name),
      type: guessColumnType(
        found.map((text) => plainCell(text === '' ? [] : [{ type: 'text', text, marks: [] }])),
      ),
      required: false,
    })),
    ...(prefix !== undefined && isHeadingKeyPrefix(prefix) ? { prefix } : {}),
    otherLists,
  };
}

/**
 * The text field of a record type that a heading can hold (ADR 0179): `title`, else the first that
 * is required and no ID, else the first that is no ID.
 */
export function headingField(type: RecordType): string | undefined {
  const texts = type.fields.filter(
    (field) => field.type.kind === 'text' && field.name !== type.key,
  );
  const found =
    texts.find((field) => field.name === RECORD_TITLE_FIELD) ??
    texts.find((field) => field.required) ??
    texts[0];
  return found?.name;
}

/** What the annotation of a heading says of that field: nothing when it is `title`. */
export const titleSaid = (field: string): { readonly title?: string } =>
  field === RECORD_TITLE_FIELD ? {} : { title: field };

/**
 * The first record type of the project that the sections can be of, in place of a new one: it has
 * every property found, one at least, and no two fields of rich text, of which the heading would
 * have to say which holds the text. A type with an ID fits when the headings have IDs, or when it
 * can number them.
 */
export function recordTypeOfSections(
  plan: SectionDataPlan,
  types: readonly RecordType[],
): RecordType | undefined {
  if (plan.fields.length === 0) return undefined;
  return types.find((type) => {
    if (type.fields.filter((field) => field.type.kind === 'rich-text').length > 1) return false;
    const heading = headingField(type);
    // The heading holds this one, so that no line can.
    if (heading === undefined || plan.fields.some((found) => found.name === heading)) return false;
    if (type.key === undefined ? plan.prefix !== undefined : idPrefix(type) === undefined) {
      return false;
    }
    return plan.fields.every((found) => type.fields.some((field) => field.name === found.name));
  });
}

/** The prefix of the IDs that a record type gives, when a heading can hold them. */
export function idPrefix(type: RecordType): string | undefined {
  const key = type.fields.find((field) => field.name === type.key);
  const sequence = key?.sequence === undefined ? undefined : parseSequence(key.sequence);
  return sequence !== undefined && isHeadingKeyPrefix(sequence.prefix)
    ? sequence.prefix
    : undefined;
}

/** A field of a new record type for sections; an ID has a sequence, such as `REQ-0`. */
export interface SectionField extends PlannedField {
  readonly sequence?: string;
}

/**
 * The fields of a new record type for sections: an ID with its sequence when `prefix` is given, the
 * title, the properties, and the text under them.
 */
export function sectionTypeFields(
  properties: readonly PlannedField[],
  prefix: string | undefined,
): { readonly fields: readonly SectionField[]; readonly key?: string } {
  const taken = new Set([RECORD_TITLE_FIELD, ...properties.map((field) => field.name)]);
  const own = (name: string): string => {
    const free = unique(name, taken);
    taken.add(free);
    return free;
  };
  const text = { kind: 'text' } as const;
  const key = prefix === undefined ? undefined : own(SETUP_FIELDS.key);
  const body = own(SETUP_FIELDS.body);
  const field = (name: string, required: boolean): PlannedField => ({
    name,
    label: defaultLabel(name),
    type: text,
    required,
  });
  return {
    fields: [
      ...(key === undefined || prefix === undefined
        ? []
        : [{ ...field(key, true), label: 'ID', sequence: `${prefix}0` }]),
      field(RECORD_TITLE_FIELD, true),
      ...properties,
      { ...field(body, false), type: { kind: 'rich-text' } },
    ],
    ...(key !== undefined ? { key } : {}),
  };
}

/** What a document gets when the sections under a heading get properties. */
export interface SectionData {
  /** The heading above the sections. */
  readonly under: NodeId;
  readonly recordType: string;
  /** The set, when it is not the one named after the type. */
  readonly set?: string;
  /** The field that the headings hold, when it is not `title`. */
  readonly title?: string;
  /** Gives each heading without an ID the next one with this prefix. */
  readonly prefix?: string;
}

/** A document whose sections under a heading got properties. */
export interface SectionDataChange {
  readonly document: Document;
  /** The IDs given, in the order of the document. */
  readonly ids: readonly string[];
  /** How many sections there are. */
  readonly sections: number;
}

/**
 * The document with the sections under a heading as records; undefined
 * when the heading is not there any more or says something of its sections already.
 */
export function withSectionData(
  document: Document,
  data: SectionData,
): SectionDataChange | undefined {
  const at = document.blocks.findIndex((block) => block.id === data.under);
  const heading = document.blocks[at];
  if (heading?.type !== 'heading' || heading.records !== undefined) return undefined;
  const { recordType, set, title, prefix } = data;
  const changed = new Map<number, Block>([
    [
      at,
      {
        ...heading,
        records: {
          type: recordType,
          ...(set !== undefined ? { set } : {}),
          ...(title !== undefined ? { title } : {}),
        },
      },
    ],
  ]);
  const ids: string[] = [];
  const sections = sectionsUnder(document, heading);
  if (prefix !== undefined) {
    const used = sections.flatMap((section) => splitRecordHeading(section.text)?.key ?? []);
    for (const section of sections) {
      if (splitRecordHeading(section.text) !== undefined) continue;
      const id = nextInSequence({ prefix, digits: 1 }, [...used, ...ids]);
      ids.push(id);
      changed.set(section.index, withHeadingKey(section.heading, id));
    }
  }
  return {
    document: {
      ...document,
      blocks: document.blocks.map((block, index) => changed.get(index) ?? block),
    },
    ids,
    sections: sections.length,
  };
}

/** What Undo takes back: what `withSectionData` did, and the line a new property got. */
export interface SectionDataUndo {
  readonly under: NodeId;
  /** The IDs that were given. */
  readonly ids: readonly string[];
  /** The property whose line goes while it has no value. */
  readonly property?: string;
}

/**
 * The document without what the sections under a heading got. What the author wrote since stays:
 * a line with a value, and a heading whose ID was changed.
 */
export function withoutSectionData(document: Document, undo: SectionDataUndo): Document {
  const at = document.blocks.findIndex((block) => block.id === undo.under);
  const heading = document.blocks[at];
  if (heading?.type !== 'heading') return document;
  const plain = Object.fromEntries(
    Object.entries(heading).filter(([name]) => name !== 'records'),
  ) as unknown as Heading;
  const changed = new Map<number, Block | undefined>([[at, plain]]);
  const ids = new Set(undo.ids);
  for (const section of sectionsUnder(document, heading)) {
    const key = splitRecordHeading(section.text)?.key;
    if (key !== undefined && ids.has(key)) {
      changed.set(section.index, withoutHeadingKey(section.heading, key) ?? section.heading);
    }
    const { fields } = section;
    if (fields === undefined || undo.property === undefined) continue;
    const lines = fieldLines(fields);
    const items = fields.items.filter((_item, index) => {
      const line = lines[index];
      return line?.ok !== true || line.name !== undo.property || line.value !== '';
    });
    if (items.length === fields.items.length) continue;
    changed.set(section.index + 1, items.length === 0 ? undefined : { ...fields, items });
  }
  return {
    ...document,
    blocks: document.blocks.flatMap((block, index) => {
      const next = changed.has(index) ? changed.get(index) : block;
      return next === undefined ? [] : [next];
    }),
  };
}
