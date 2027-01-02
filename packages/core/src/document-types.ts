import type { DataRecord, RecordSet } from './data-sets.js';
import { RECORD_HEADING_STYLE } from './default-styles.js';
import type { Diagnostic } from './diagnostic.js';
import { inlineText, type Block, type Document, type Heading, type List } from './document.js';
import type { NodeId } from './ids.js';
import { isSafeRelativePath } from './paths.js';
import { HARDCODED_FIELD_NAMES, type FieldDeclaration } from './project.js';
import {
  isRecordName,
  parseSequence,
  nextInSequence,
  recordField,
  sequenceNumber,
  type RecordField,
  type RecordType,
} from './record-types.js';
import type { RawValue } from './record-values.js';

/**
 * Document types (ADR 0109): a kind of document, with the record type of its metadata, the
 * sections it requires and their content, and the name of a new file. A document names its type
 * in the built-in field `type` of its front matter.
 */

/** What a section may hold: a kind of block, a table of a record type, or a form. */
export type SectionContent =
  | { readonly kind: 'text' | 'table' | 'code' | 'figure' }
  | { readonly kind: 'typed-table'; readonly recordType: string }
  | { readonly kind: 'form'; readonly recordType: string };

export interface SectionRule {
  /** The text of the heading, matched exactly, without its number (ADR 0011). */
  readonly heading: string;
  /** The level of the heading; 2 by default. */
  readonly level: number;
  /** True by default. */
  readonly required: boolean;
  /** What the section may hold; anything when left out. */
  readonly content?: readonly SectionContent[];
}

/**
 * The sections of a document type that are records (ADR 0118): every heading of a level, with a
 * list of fields first and a body of rich text.
 */
export interface RecordsRule {
  /** The record type of the records. */
  readonly type: string;
  /** The level of the records' headings. */
  readonly level: number;
  /** The `rich-text` field that holds the body, if the records have one. */
  readonly body?: string;
  /** The heading one level up gives a field its value. */
  readonly group?: { readonly level: number; readonly field: string };
  /** The heading holds the key before the title, as written: `'{number}: {title}'` (ADR 0126). */
  readonly heading?: string;
  /** The text field that the heading holds, when it is not `title` (ADR 0179). */
  readonly title?: string;
}

/** The field of a record type that holds the heading of a record in a section (ADR 0118). */
export const RECORD_TITLE_FIELD = 'title';

/** The field that the headings of records hold: the one their rule names, else `title`. */
export const titleField = (rule: Pick<RecordsRule, 'title'> | undefined): string =>
  rule?.title ?? RECORD_TITLE_FIELD;

/**
 * The form of a key in a heading, and of a key that is found in text (ADR 0126): letters, an
 * optional hyphen and digits, such as `T6`, `REQ-12` or `B-158`.
 */
export const HEADING_KEY = /^[A-Za-z]+-?[0-9]+$/;

/** The separator between the key and the title of a record heading (ADR 0126). */
export const HEADING_KEY_SEPARATOR = ': ';

const HEADING_PATTERN = /^\{([a-z][a-z0-9]*(?:-[a-z0-9]+)*)\}: \{title\}$/;

/** The key field that a `heading` pattern names, or undefined when it is not a pattern. */
export function headingKeyField(pattern: string): string | undefined {
  return HEADING_PATTERN.exec(pattern)?.[1];
}

/** The key and the title of a record heading's text, or undefined without a key and `: `. */
export function splitRecordHeading(
  text: string,
): { readonly key: string; readonly title: string } | undefined {
  const at = text.indexOf(HEADING_KEY_SEPARATOR);
  if (at < 0) return undefined;
  const key = text.slice(0, at);
  if (!HEADING_KEY.test(key)) return undefined;
  return { key, title: text.slice(at + HEADING_KEY_SEPARATOR.length).trim() };
}

/** Whether every key of a sequence with this prefix has the form of a key in a heading. */
export function isHeadingKeyPrefix(prefix: string): boolean {
  return /^[A-Za-z]+-?$/.test(prefix);
}

export interface DocumentType {
  readonly name: string;
  /** The record type of the document's metadata, if it has fields of its own. */
  readonly record?: string;
  /** The sections that are records of a record type (ADR 0118). */
  readonly records?: RecordsRule;
  /** The name of a new document's file, with `{field}` and `{title}`; `.k.md` is added. */
  readonly fileName?: string;
  readonly sections: readonly SectionRule[];
}

/** The built-in field a document names its type in. */
export const DOCUMENT_TYPE_FIELD = 'type';

const DOCUMENT_SUFFIX = '.k.md';
const PLACEHOLDER = /\{([^{}]*)\}/g;

// ---------------------------------------------------------------------------------------------
// The types themselves

/**
 * What is wrong with the `records` of a document type (ADR 0118): a record type that does not
 * exist or has no text field `title`, a body that is no `rich-text` field of it, a level out of
 * range, a group that is not above the records or names no plain field.
 */
function recordsRuleProblems(
  rule: RecordsRule,
  records: ReadonlyMap<string, RecordType>,
  at: string,
): Diagnostic[] {
  const path = `${at}.records`;
  const problems: Diagnostic[] = [];
  const report = (code: string, message: string, where = path): void => {
    problems.push({ severity: 'error', code, message, path: where });
  };
  const level = (value: number): boolean => Number.isInteger(value) && value >= 1 && value <= 6;
  if (!level(rule.level)) {
    report(
      'invalid-document-type',
      'The level of records is a whole number from 1 to 6.',
      `${path}.level`,
    );
  }
  const record = records.get(rule.type);
  if (record === undefined) {
    report('unknown-records-type', `"${rule.type}" is no record type.`, `${path}.type`);
    return problems;
  }
  const title = recordField(record, titleField(rule));
  if (title?.type.kind !== 'text') {
    report(
      'unknown-records-type',
      rule.title === undefined
        ? `The record type ${record.name} needs a text field "${RECORD_TITLE_FIELD}", which the heading of a record holds.`
        : `"${rule.title}" is no text field of ${record.name}, so the heading of a record cannot hold it.`,
      `${path}.type`,
    );
  }
  if (rule.body !== undefined && recordField(record, rule.body)?.type.kind !== 'rich-text') {
    report(
      'unknown-records-type',
      `"${rule.body}" is no rich-text field of ${record.name}.`,
      `${path}.body`,
    );
  }
  if (rule.group !== undefined) {
    const { group } = rule;
    if (!level(group.level) || group.level >= rule.level) {
      report(
        'invalid-document-type',
        'The level of a group is above the level of the records.',
        `${path}.group.level`,
      );
    }
    const field = recordField(record, group.field);
    if (field === undefined || field.type.kind === 'rich-text' || field.type.kind === 'list') {
      report(
        'unknown-records-type',
        `The field of a group, "${group.field}", is a field of ${record.name} that holds one plain value.`,
        `${path}.group.field`,
      );
    } else if (field.name === titleField(rule) || field.name === rule.body) {
      report(
        'invalid-document-type',
        'The field of a group is neither the title nor the body.',
        `${path}.group.field`,
      );
    }
  }
  if (rule.heading !== undefined) {
    const at = `${path}.heading`;
    const name = headingKeyField(rule.heading);
    if (name === undefined) {
      report(
        'invalid-document-type',
        `The heading of a record is written as "{key}: {title}", where key is the key field of ${record.name}.`,
        at,
      );
    } else if (record.key !== name) {
      report(
        'invalid-document-type',
        record.key === undefined
          ? `The record type ${record.name} has no key field for its headings.`
          : `"${name}" is not the key field of ${record.name}, which is "${record.key}".`,
        at,
      );
    } else {
      const sequence = recordField(record, name)?.sequence;
      const parsed = sequence === undefined ? undefined : parseSequence(sequence);
      if (parsed !== undefined && !isHeadingKeyPrefix(parsed.prefix)) {
        problems.push({
          severity: 'error',
          code: 'record-heading-key',
          message: `The keys of the sequence "${sequence ?? ''}" cannot be in a heading: a key in a heading is letters, an optional hyphen and digits, such as B-158, so its sequence starts with letters, such as 'B-0'.`,
          path: at,
        });
      }
    }
  }
  return problems;
}

/**
 * Checks the document types of a project against its record types and its `metadata-fields`.
 * Every problem is an `invalid-document-type` error of the project file.
 */
export function validateDocumentTypes(
  types: readonly DocumentType[],
  recordTypes: readonly RecordType[],
  metadataFields?: ReadonlyMap<string, FieldDeclaration>,
): readonly Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const report = (message: string, path: string): void => {
    diagnostics.push({ severity: 'error', code: 'invalid-document-type', message, path });
  };
  const records = new Map(recordTypes.map((type) => [type.name, type]));
  const builtIn = new Set(HARDCODED_FIELD_NAMES);
  const seen = new Set<string>();

  for (const type of types) {
    const at = `document-types.${type.name}`;
    if (!isRecordName(type.name)) report(`"${type.name}" is not a kebab-case name.`, at);
    if (seen.has(type.name)) report(`The document type "${type.name}" is declared twice.`, at);
    seen.add(type.name);

    const record = type.record === undefined ? undefined : records.get(type.record);
    if (type.record !== undefined && record === undefined) {
      report(`"${type.record}" is no record type.`, `${at}.record`);
    }
    for (const field of record?.fields ?? []) {
      if (builtIn.has(field.name)) {
        report(
          `The record type ${record?.name ?? ''} has a field "${field.name}", which is a built-in field of every document.`,
          `${at}.record`,
        );
      } else if (metadataFields?.has(field.name) === true) {
        report(
          `The record type ${record?.name ?? ''} has a field "${field.name}", which metadata-fields declares for every document.`,
          `${at}.record`,
        );
      }
    }

    if (type.fileName !== undefined) {
      const path = `${at}.file-name`;
      for (const [, name = ''] of type.fileName.matchAll(PLACEHOLDER)) {
        if (name !== 'title' && (record === undefined || recordField(record, name) === undefined)) {
          report(`{${name}} is neither {title} nor a field of the type's record.`, path);
        }
      }
      const sample = type.fileName.replace(PLACEHOLDER, 'x');
      if (sample.trim() === '' || /[{}]/.test(sample) || !isSafeRelativePath(`${sample}.md`)) {
        report(
          'The file name must be a relative path with "/" separators, no "..", and closed braces.',
          path,
        );
      }
    }

    if (type.records !== undefined)
      diagnostics.push(...recordsRuleProblems(type.records, records, at));

    const headings = new Set<string>();
    type.sections.forEach((section, index) => {
      const path = `${at}.sections[${String(index)}]`;
      if (section.heading.trim() === '') report('A section needs a heading.', path);
      if (!Number.isInteger(section.level) || section.level < 1 || section.level > 6) {
        report('The level of a section is a whole number from 1 to 6.', `${path}.level`);
      }
      const key = `${String(section.level)} ${section.heading}`;
      if (headings.has(key)) report(`The section "${section.heading}" is named twice.`, path);
      headings.add(key);
      for (const content of section.content ?? []) {
        if (
          (content.kind === 'typed-table' || content.kind === 'form') &&
          !records.has(content.recordType)
        ) {
          report(`"${content.recordType}" is no record type.`, `${path}.content`);
        }
      }
    });
  }
  return diagnostics;
}

// ---------------------------------------------------------------------------------------------
// The sections of a document

export interface DocumentSection {
  readonly heading: Heading;
  /** The text of the heading. */
  readonly text: string;
  /** The index of the heading among the document's blocks. */
  readonly index: number;
  /** The blocks after the heading, up to the next heading of its level or higher. */
  readonly blocks: readonly Block[];
}

/**
 * The sections of a document: each heading of the top level with the blocks under it, up to the
 * next heading of its level or higher. Subsections are part of their section, and are sections
 * themselves as well.
 */
export function documentSections(document: Document): readonly DocumentSection[] {
  const { blocks } = document;
  const sections: DocumentSection[] = [];
  blocks.forEach((block, index) => {
    if (block.type !== 'heading') return;
    let end = index + 1;
    while (end < blocks.length) {
      const next = blocks[end];
      if (next?.type === 'heading' && next.level <= block.level) break;
      end += 1;
    }
    sections.push({
      heading: block,
      text: block.content.map(inlineText).join('').trim(),
      index,
      blocks: blocks.slice(index + 1, end),
    });
  });
  return sections;
}

/** A section that is a record (ADR 0118), with its parts. */
export interface RecordSection extends DocumentSection {
  /** The text of the group heading above it, when the type has groups and there is one. */
  readonly group?: string;
  /** The list of fields: the first block, when it is a bullet list. */
  readonly fields?: List;
  /** The blocks after the list of fields, which are the body. */
  readonly body: readonly Block[];
  /** The index of the first block of the body among the document's blocks. */
  readonly bodyIndex: number;
}

/**
 * Where a document has records in sections: a whole document, by its document type (ADR 0118), or
 * the part under one heading, from `recordAreas` (ADR 0176). A `DocumentType` is one as it is.
 */
export interface RecordArea extends Pick<DocumentType, 'name' | 'records' | 'sections'> {
  /** The heading whose section it is; the whole document when it is left out. */
  readonly under?: NodeId;
}

/** The part of a document under a heading with `records` (ADR 0176); its name is the record type's. */
export interface HeadingArea extends RecordArea {
  readonly records: RecordsRule;
  readonly under: NodeId;
  /** The set its records are in: the one the heading names, or the one named after the type. */
  readonly set: string;
  /** The index of its first block, after the heading, and the index after its last. */
  readonly first: number;
  readonly last: number;
}

/**
 * The parts of a document whose headings are records because the heading above them says so (ADR
 * 0176), in order, and what is wrong with the headings that say so where it cannot be. Such a
 * heading gives no part, and neither does one without an ID, which the checks of IDs report.
 */
export function recordAreas(
  document: Document,
  types: {
    readonly recordTypes: readonly RecordType[];
    readonly documentTypes: readonly DocumentType[];
  },
): { readonly areas: readonly HeadingArea[]; readonly problems: readonly Diagnostic[] } {
  const recordTypes = new Map(types.recordTypes.map((type) => [type.name, type]));
  const documentType = types.documentTypes.find((type) => type.name === document.meta.type);
  const areas: HeadingArea[] = [];
  const problems: Diagnostic[] = [];
  /** The index after the section of the last heading with `records`. */
  let end = 0;
  for (const { heading, index, blocks, text } of documentSections(document)) {
    const { records, id } = heading;
    if (records === undefined) continue;
    const where = id === undefined ? { path: `blocks[${String(index)}]` } : { nodeId: id };
    const report = (message: string, code = 'records-not-allowed'): void => {
      problems.push({ severity: 'error', code, message, ...where });
    };
    const inside = index < end;
    if (!inside) end = index + 1 + blocks.length;
    if (documentType?.records !== undefined) {
      report(
        `The sections of a document of the type ${documentType.name} are records already, so "${text}" cannot make its own.`,
      );
      continue;
    }
    if (inside) {
      report(
        `"${text}" is in a section whose headings are records, and a record holds no records.`,
      );
      continue;
    }
    if (heading.level === 6) {
      report(`"${text}" is a heading of level 6, so there are no headings below it to be records.`);
      continue;
    }
    const type = recordTypes.get(records.type);
    if (type === undefined) {
      report(`"${records.type}" is no record type of the project.`, 'unknown-record-type');
      continue;
    }
    const rich = type.fields.filter((field) => field.type.kind === 'rich-text');
    if (records.body === undefined && rich.length > 1) {
      report(
        `The record type ${type.name} has more than one field of rich text; say which holds the text under the headings with body="${rich[0]?.name ?? ''}".`,
        'unknown-records-type',
      );
      continue;
    }
    const body = records.body ?? rich[0]?.name;
    const rule: RecordsRule = {
      type: type.name,
      level: heading.level + 1,
      ...(body !== undefined ? { body } : {}),
      ...(type.key !== undefined ? { heading: `{${type.key}}: {title}` } : {}),
      ...(records.title !== undefined ? { title: records.title } : {}),
    };
    const wrong = recordsRuleProblems(rule, recordTypes, '');
    for (const problem of wrong) report(problem.message, problem.code);
    if (wrong.length > 0 || id === undefined) continue;
    const set = records.set ?? type.name;
    areas.push({
      name: type.name,
      records: rule,
      sections: [],
      under: id,
      set,
      first: index + 1,
      last: end,
    });
  }
  return { areas, problems };
}

/**
 * The sections of a document that are records of an area of it (ADR 0118, ADR 0176): each heading
 * of the level of `records` that is no section the type names, with the group heading above it.
 */
export function recordSections(document: Document, area: RecordArea): readonly RecordSection[] {
  const rule = area.records;
  if (rule === undefined) return [];
  const named = new Set(
    area.sections.filter((s) => s.level === rule.level).map((section) => section.heading),
  );
  const all = documentSections(document);
  const top = area.under === undefined ? undefined : all.find((s) => s.heading.id === area.under);
  if (area.under !== undefined && top === undefined) return [];
  const sections =
    top === undefined
      ? all
      : all.filter((s) => s.index > top.index && s.index <= top.index + top.blocks.length);
  return sections.flatMap((section): RecordSection[] => {
    if (section.heading.level !== rule.level || named.has(section.text)) return [];
    let group: string | undefined;
    if (rule.group !== undefined) {
      const groupLevel = rule.group.level;
      const above = [...sections]
        .reverse()
        .find((each) => each.index < section.index && each.heading.level <= groupLevel);
      if (above?.heading.level === groupLevel) group = above.text;
    }
    const [first] = section.blocks;
    const fields = first?.type === 'list' && first.kind === 'bulleted' ? first : undefined;
    const skip = fields === undefined ? 0 : 1;
    return [
      {
        ...section,
        ...(group !== undefined ? { group } : {}),
        ...(fields !== undefined ? { fields } : {}),
        body: section.blocks.slice(skip),
        bodyIndex: section.index + 1 + skip,
      },
    ];
  });
}

/**
 * The document with each record heading that has no style of its own in `record-heading` (ADR
 * 0126), for what draws, numbers and lists headings. Never written back to the file.
 */
export function withRecordHeadingStyles(document: Document, area: RecordArea): Document {
  const indices = new Set(
    recordSections(document, area)
      .filter((section) => section.heading.style === undefined)
      .map((section) => section.index),
  );
  if (indices.size === 0) return document;
  return {
    ...document,
    blocks: document.blocks.map((block, index) =>
      indices.has(index) && block.type === 'heading'
        ? { ...block, style: RECORD_HEADING_STYLE }
        : block,
    ),
  };
}

/**
 * The document with the headings of all its records in `record-heading`, by its type or by the
 * headings that say so: what lists, numbers or checks headings takes this one, or it gives a record
 * a number that the document does not show, and the headings after it another than theirs.
 */
export function withStyledRecordHeadings(
  document: Document,
  types: {
    readonly recordTypes?: readonly RecordType[] | undefined;
    readonly documentTypes?: readonly DocumentType[] | undefined;
  },
): Document {
  const { recordTypes = [], documentTypes = [] } = types;
  const type = documentTypes.find((each) => each.name === document.meta.type);
  const areas: readonly RecordArea[] =
    type?.records !== undefined
      ? [type]
      : recordAreas(document, { recordTypes, documentTypes }).areas;
  return areas.reduce(withRecordHeadingStyles, document);
}

/** A line of a list of fields: `name: value`, or why it is not one. */
export type FieldLine =
  | { readonly ok: true; readonly name: string; readonly value: string }
  | { readonly ok: false; readonly text: string };

const FIELD_LINE = /^([a-z][a-z0-9]*(?:-[a-z0-9]+)*):(?:\s+(.*))?$/;

/** One line of a list of fields (ADR 0118): `name: value`, or why it is not one. */
export function fieldLine(text: string): FieldLine {
  const match = FIELD_LINE.exec(text.trim());
  if (match === null || text.includes('\n')) return { ok: false, text: text.trim() };
  return { ok: true, name: match[1] ?? '', value: (match[2] ?? '').trim() };
}

/** The lines of a list of fields (ADR 0118): each item one paragraph of `name: value`. */
export function fieldLines(list: List): readonly FieldLine[] {
  return list.items.map((item): FieldLine => {
    const [only, ...rest] = item.blocks;
    const text = only?.type === 'paragraph' ? only.content.map(inlineText).join('') : '';
    if (rest.length > 0 || only?.type !== 'paragraph') return { ok: false, text: text.trim() };
    return fieldLine(text);
  });
}

/** Whether a block is allowed by the content of a section; headings of subsections always are. */
function allowed(block: Block, content: readonly SectionContent[]): boolean {
  if (block.type === 'heading') return true;
  return content.some((rule) => {
    switch (rule.kind) {
      case 'text':
        return block.type === 'paragraph' || block.type === 'list';
      case 'table':
        return block.type === 'table';
      case 'typed-table':
        return block.type === 'table' && block.recordType === rule.recordType;
      case 'code':
        return block.type === 'code';
      case 'figure':
        return block.type === 'figure';
      case 'form':
        return block.type === 'table' && block.form === rule.recordType;
    }
  });
}

function describeContent(content: readonly SectionContent[]): string {
  return content
    .map((rule) =>
      rule.kind === 'typed-table'
        ? `tables of ${rule.recordType}`
        : rule.kind === 'form'
          ? `forms of ${rule.recordType}`
          : rule.kind === 'text'
            ? 'paragraphs and lists'
            : rule.kind === 'code'
              ? 'code blocks'
              : `${rule.kind}s`,
    )
    .join(', ');
}

const KIND_NAMES: Readonly<Record<Block['type'], string>> = {
  paragraph: 'a paragraph',
  list: 'a list',
  table: 'a table',
  code: 'a code block',
  figure: 'a figure',
  heading: 'a heading',
  stanza: 'a Keimeno block',
  break: 'a break',
  note: 'a note',
};

/** A problem of a document's sections, with the rule of its type it is about. */
export interface SectionProblem {
  /** The index of the rule in the type's sections. */
  readonly rule: number;
  readonly diagnostic: Diagnostic;
}

/**
 * The checks of a document against its type (ADR 0109): the sections it requires, their order and
 * their content. Sections that the type does not name are allowed anywhere, and what comes before
 * the first section is not checked.
 */
export function checkDocumentSections(document: Document, type: DocumentType): Diagnostic[] {
  return checkDocumentSectionRules(document, type).map((problem) => problem.diagnostic);
}

/**
 * The checks of {@link checkDocumentSections}, each with the rule it is about: a section that is
 * missing, comes too early or holds what its rule does not allow (ADR 0114).
 */
export function checkDocumentSectionRules(
  document: Document,
  type: DocumentType,
): SectionProblem[] {
  const diagnostics: SectionProblem[] = [];
  const sections = documentSections(document);
  const found = type.sections.map((rule) =>
    sections.find((s) => s.heading.level === rule.level && s.text === rule.heading),
  );
  const where = (section: DocumentSection | undefined, block?: Block, index?: number) => ({
    ...(block?.id !== undefined
      ? { nodeId: block.id }
      : index !== undefined
        ? { path: `blocks[${String(index)}]` }
        : section?.heading.id !== undefined
          ? { nodeId: section.heading.id }
          : section !== undefined
            ? { path: `blocks[${String(section.index)}]` }
            : {}),
  });

  type.sections.forEach((rule, index) => {
    if (found[index] === undefined && rule.required) {
      diagnostics.push({
        rule: index,
        diagnostic: {
          severity: 'error',
          code: 'missing-section',
          message: `A document of the type ${type.name} has the section "${rule.heading}"${rule.level === 2 ? '' : ` at level ${String(rule.level)}`}.`,
        },
      });
    }
  });

  // In the order of the document, a section of the type that comes before one it follows in
  // the type is out of order.
  const inOrder = found
    .map((section, rule) => ({ section, rule }))
    .filter(
      (entry): entry is { section: DocumentSection; rule: number } => entry.section !== undefined,
    )
    .sort((a, b) => a.section.index - b.section.index);
  let highest = -1;
  for (const { section, rule } of inOrder) {
    if (rule < highest) {
      const after = type.sections[highest]?.heading ?? '';
      diagnostics.push({
        rule,
        diagnostic: {
          severity: 'warning',
          code: 'section-out-of-order',
          message: `The section "${section.text}" comes before "${after}" in a document of the type ${type.name}.`,
          ...where(section),
        },
      });
    } else highest = rule;
  }

  type.sections.forEach((rule, ruleIndex) => {
    const section = found[ruleIndex];
    if (section === undefined || rule.content === undefined) return;
    section.blocks.forEach((block, offset) => {
      if (allowed(block, rule.content ?? [])) return;
      diagnostics.push({
        rule: ruleIndex,
        diagnostic: {
          severity: 'error',
          code: 'section-content',
          message: `The section "${rule.heading}" holds ${describeContent(rule.content ?? [])}, not ${KIND_NAMES[block.type]}.`,
          ...where(section, block, section.index + 1 + offset),
        },
      });
    });
  });
  return diagnostics;
}

/** `unknown-document-type` when a document names a type the project does not have. */
export function checkDocumentTypeName(
  document: Document,
  types: readonly DocumentType[],
): Diagnostic[] {
  const name = document.meta.type;
  if (name === undefined || types.some((type) => type.name === name)) return [];
  return [
    {
      severity: 'error',
      code: 'unknown-document-type',
      message: `"${name}" is no document type of the project.`,
      path: DOCUMENT_TYPE_FIELD,
    },
  ];
}

// ---------------------------------------------------------------------------------------------
// The documents of a type as a set

export interface TypedDocument {
  readonly path: string;
  readonly document: Document;
}

/** The record of a document: the values of its front matter for the fields of the record type. */
export function documentRecord(document: Document, record: RecordType): DataRecord {
  const values = new Map<string, RawValue>();
  for (const field of record.fields) {
    const value = document.meta.fields[field.name];
    if (value !== undefined) values.set(field.name, value);
  }
  return { values };
}

/** The built-in fields of ADR 0007 that the records of a set of documents hold besides their own. */
const BUILT_IN_FIELDS: readonly RecordField[] = [
  { name: 'title', label: 'Title', type: { kind: 'text' }, required: false, builtIn: true },
  {
    name: 'authors',
    label: 'Authors',
    type: { kind: 'list', of: { kind: 'text' } },
    required: false,
    builtIn: true,
  },
  {
    name: 'classification',
    label: 'Classification',
    type: { kind: 'text' },
    required: false,
    builtIn: true,
  },
];

/** The record type of a set of documents: the type's own fields, then the built-in fields. */
export function documentRecordType(record: RecordType): RecordType {
  const own = new Set(record.fields.map((field) => field.name));
  return {
    ...record,
    fields: [...record.fields, ...BUILT_IN_FIELDS.filter((field) => !own.has(field.name))],
  };
}

/** The record of a document in a set of documents: its own fields and its built-in ones. */
function documentSetRecord(document: Document, record: RecordType): DataRecord {
  const values = new Map(documentRecord(document, record).values);
  const { title, authors, classification } = document.meta;
  if (title !== undefined) values.set('title', title);
  if (authors !== undefined) values.set('authors', authors);
  if (classification !== undefined) values.set('classification', classification);
  return { values };
}

/**
 * The documents of a type as a set of the catalogue (ADR 0109): one record per document whose
 * `type` is the one named, in the order given, with its built-in fields. Their keys are those of
 * the key field; a set of documents never writes keys of its own.
 */
export function documentSet(
  name: string,
  type: DocumentType,
  record: RecordType,
  documents: readonly TypedDocument[],
): RecordSet & { readonly paths: readonly string[] } {
  const typed = documents.filter(({ document }) => document.meta.type === type.name);
  return {
    name,
    type: documentRecordType(record),
    records: typed.map(({ document }) => documentSetRecord(document, record)),
    writesKeys: false,
    paths: typed.map(({ path }) => path),
  };
}

/** The value of a field as it goes into a file name: text, or a list joined by `-`. */
const fieldText = (value: RawValue | undefined): string =>
  value === undefined || value === null
    ? ''
    : Array.isArray(value)
      ? value.map((item) => fieldText(item as RawValue)).join('-')
      : String(value);

/**
 * The name of a file from a title (ADR 0044): lower case letters and digits, joined by `-`. Letters
 * are those of any script (ADR 0209). An accent goes only from a Latin letter; in other scripts a
 * mark can make another letter, as in `й`, or be a vowel.
 */
export function titleSlug(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    // A mark on what is no letter, as in an emoji, says nothing by itself.
    .replace(/(?<![\p{L}\p{M}])\p{M}+/gu, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{Nd}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  const short = Array.from(slug).slice(0, 40).join('').replace(/-+$/, '');
  return short === '' ? 'document' : short;
}

/** The names that Windows keeps for devices, whatever follows them after a dot. */
const DEVICE = /^(?:con|prn|aux|nul|com\d|lpt\d)(?=\.|$)/i;

/** A file name, without its ending, that Windows takes: `con` becomes `con-document` (ADR 0209). */
export const usableFileName = (name: string): string => name.replace(DEVICE, '$&-document');

/**
 * `file-name-mismatch`: the file of a numbered document, whose key field has a sequence, does not
 * hold the value of that field. The field is the key; renaming the file is the person's choice.
 */
export function checkFileName(
  path: string,
  document: Document,
  type: DocumentType,
  record: RecordType | undefined,
): Diagnostic[] {
  const key = record?.key === undefined ? undefined : recordField(record, record.key);
  if (key?.sequence === undefined) return [];
  const value = document.meta.fields[key.name];
  if (typeof value !== 'string' || value === '') return [];
  const file = path.slice(path.lastIndexOf('/') + 1);
  if (file.includes(value)) return [];
  return [
    {
      severity: 'warning',
      code: 'file-name-mismatch',
      message: `The file name does not hold the ${key.label.toLowerCase()} ${value} of this ${type.name}; rename the file if that is wanted.`,
      path: key.name,
    },
  ];
}

// ---------------------------------------------------------------------------------------------
// A new document

/**
 * The key of a new document of a type: the next in the sequence of its key field, or undefined
 * when the type is not numbered.
 */
export function nextDocumentKey(
  record: RecordType | undefined,
  documents: readonly Document[],
): string | undefined {
  const key = record?.key === undefined ? undefined : recordField(record, record.key);
  const sequence = key?.sequence === undefined ? undefined : parseSequence(key.sequence);
  if (key === undefined || sequence === undefined) return undefined;
  const keys = documents.flatMap((document) => {
    const value = document.meta.fields[key.name];
    return typeof value === 'string' && sequenceNumber(sequence, value) !== undefined
      ? [value]
      : [];
  });
  return nextInSequence(sequence, keys);
}

/**
 * The path of a new document of a type: `file-name` with `{field}` and `{title}` filled in, and
 * `.k.md` added; the title as a file name when the type gives none.
 */
export function newDocumentFileName(
  type: DocumentType,
  title: string,
  values: ReadonlyMap<string, RawValue>,
): string {
  const pattern = type.fileName ?? '{title}';
  const name = pattern.replace(PLACEHOLDER, (_, field: string) =>
    field === 'title' ? titleSlug(title) : fieldText(values.get(field)),
  );
  return `${usableFileName(name)}${DOCUMENT_SUFFIX}`;
}

/**
 * The checks of one document against the document types of the project: its type, its sections
 * and its file name. The values of its record are checked with the other documents of its type.
 */
export function checkTypedDocument(
  path: string,
  document: Document,
  documentTypes: readonly DocumentType[],
  recordTypes: readonly RecordType[],
): Diagnostic[] {
  const unknown = checkDocumentTypeName(document, documentTypes);
  if (unknown.length > 0) return unknown;
  const type = documentTypes.find((each) => each.name === document.meta.type);
  if (type === undefined) return [];
  const record = recordTypes.find((each) => each.name === type.record);
  return [...checkDocumentSections(document, type), ...checkFileName(path, document, type, record)];
}
