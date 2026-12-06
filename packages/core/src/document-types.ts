import type { DataRecord, RecordSet } from './data-sets.js';
import type { Diagnostic } from './diagnostic.js';
import { inlineText, type Block, type Document, type Heading } from './document.js';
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

export interface DocumentType {
  readonly name: string;
  /** The record type of the document's metadata, if it has fields of its own. */
  readonly record?: string;
  /** The name of a new document's file, with `{field}` and `{title}`; `.stanza.md` is added. */
  readonly fileName?: string;
  readonly sections: readonly SectionRule[];
}

/** The built-in field a document names its type in. */
export const DOCUMENT_TYPE_FIELD = 'type';

const DOCUMENT_SUFFIX = '.stanza.md';
const PLACEHOLDER = /\{([^{}]*)\}/g;

// ---------------------------------------------------------------------------------------------
// The types themselves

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
  stanza: 'a Stanza block',
  break: 'a break',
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

/** The name of a file from a title (ADR 0044): lower case letters and digits, joined by `-`. */
export function titleSlug(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return slug === '' ? 'document' : slug;
}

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
 * `.stanza.md` added; the title as a file name when the type gives none.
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
  return `${name}${DOCUMENT_SUFFIX}`;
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
