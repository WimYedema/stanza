/**
 * The terms of a project and the glossary of a document (ADR 0158): the set that `terms` names in
 * `stanza.yaml`, what its record type must have, and the terms that a document refers to.
 */
import type { Diagnostic } from './diagnostic.js';
import {
  inlineText,
  type Block,
  type Document,
  type DocumentMeta,
  type ListItemBlock,
  type Table,
  type TableCell,
} from './document.js';
import type { DataSetEntry } from './data-sets.js';
import { indexReferences, rowTarget } from './references.js';
import { KEY_FIELD_NAME, recordField, type RecordType } from './record-types.js';
import type { PlainDataSet, RecordSource } from './views.js';

/** The field that holds a term, the one that holds its definition, and its other forms. */
export const TERM_FIELD = 'term';
export const DEFINITION_FIELD = 'definition';
export const FORMS_FIELD = 'forms';

/** The table that Define term makes when the project has no list of terms yet (ADR 0158). */
export const TERMS_TABLE_NAME = 'Terms';
export const TERMS_SET_NAME = 'terms';
export const TERM_RECORD_TYPE = 'term';

/**
 * The front matter of a terms document (ADR 0159), `holds: terms`: it holds the list of terms, and
 * is checked and never built; its tables are written as a `stanza-table` and kept sorted by term.
 */
export const HOLDS_FIELD = 'holds';
export const TERMS_HOLDS = 'terms';
/** The file and the title of the terms document that the first Define term makes. */
export const TERMS_DOCUMENT_FILE = 'terms.stanza.md';
export const TERMS_DOCUMENT_TITLE = 'Terms';

/** Whether a document is a terms document (ADR 0159). */
export const holdsTerms = (meta: Pick<DocumentMeta, 'fields'>): boolean =>
  meta.fields[HOLDS_FIELD] === TERMS_HOLDS;

/** What a glossary with no terms says in the editor; the build leaves it out. */
export const NO_TERMS_TEXT = 'No terms are used yet.';

/** A term of the project, from a record of its list of terms. */
export interface Term {
  /** The key of its record. */
  readonly key: string;
  /** The term as written. */
  readonly term: string;
  /** Its definition, as the Markdown of a rich-text field. */
  readonly definition: string;
  /** Its other forms: plurals, abbreviations. */
  readonly forms: readonly string[];
  /** Where its record is. */
  readonly source?: RecordSource;
  /** What a reference to it names: its row, or the block of its section; absent for a file. */
  readonly target?: string;
}

/**
 * The problems of the record type of the set that `terms` names: a text field `term`, a
 * `rich-text` field `definition`, and when it has `forms`, a list of texts.
 */
export function termTypeProblems(type: RecordType): readonly string[] {
  const problems: string[] = [];
  if (recordField(type, TERM_FIELD)?.type.kind !== 'text') {
    problems.push(`a text field "${TERM_FIELD}"`);
  }
  if (recordField(type, DEFINITION_FIELD)?.type.kind !== 'rich-text') {
    problems.push(`a rich-text field "${DEFINITION_FIELD}"`);
  }
  const forms = recordField(type, FORMS_FIELD)?.type;
  if (forms !== undefined && (forms.kind !== 'list' || forms.of.kind !== 'text')) {
    problems.push(`"${FORMS_FIELD}" as a list of texts, or no field "${FORMS_FIELD}"`);
  }
  return problems;
}

/**
 * Checks `terms` in `stanza.yaml` (ADR 0158) where the catalogue names its set with a record type:
 * the type has what a term needs. Whether the set is there at all, and the type of a set that a
 * table names, are checked when the sets are read.
 */
export function validateTerms(
  terms: string | undefined,
  catalogue: readonly DataSetEntry[],
  types: readonly RecordType[],
): readonly Diagnostic[] {
  if (terms === undefined) return [];
  const entry = catalogue.find((each) => each.name === terms);
  const type = types.find((each) => each.name === entry?.type);
  if (type === undefined) return [];
  return termsProblem(terms, type);
}

/** The problem of a list of terms whose record type lacks what a term needs, if it does. */
export function termsProblem(terms: string, type: RecordType): readonly Diagnostic[] {
  const missing = termTypeProblems(type);
  if (missing.length === 0) return [];
  return [
    {
      severity: 'error',
      code: 'invalid-terms',
      message: `The terms of ${terms} need ${missing.join(', ')} in its record type ${type.name}.`,
      path: 'terms',
    },
  ];
}

const textOf = (value: string | readonly string[] | undefined): string =>
  typeof value === 'string' ? value : (value?.join(', ') ?? '');

/** What a reference to a record names: its row, or its block (ADR 0121). */
export function recordTarget(source: RecordSource | undefined): string | undefined {
  if (source?.nodeId === undefined) return undefined;
  return source.row === undefined ? source.nodeId : rowTarget(source.nodeId, source.row);
}

/** The terms of a set of terms, those with a key and a term, in the order of the set. */
export function termsOf(set: PlainDataSet | undefined): readonly Term[] {
  if (set === undefined) return [];
  return set.records.flatMap((record): Term[] => {
    const term = textOf(record.values[TERM_FIELD]).trim();
    if (record.key === undefined || term === '') return [];
    const forms = record.values[FORMS_FIELD];
    const target = recordTarget(record.source);
    return [
      {
        key: record.key,
        term,
        definition: textOf(record.values[DEFINITION_FIELD]),
        forms: typeof forms === 'string' ? [forms] : (forms ?? []),
        ...(record.source !== undefined ? { source: record.source } : {}),
        ...(target !== undefined ? { target } : {}),
      },
    ];
  });
}

/**
 * The project's terms: the records of the set that `terms` names, or else of the set marked as
 * the list of terms, when it has what they need.
 */
export function projectTerms(
  terms: string | undefined,
  sets: readonly PlainDataSet[],
): readonly Term[] {
  const set = termsSet(terms, sets);
  return set === undefined || termTypeProblems(set.type).length > 0 ? [] : termsOf(set);
}

/** The set that holds the project's terms, by its name or its mark. */
export function termsSet(
  terms: string | undefined,
  sets: readonly PlainDataSet[],
): PlainDataSet | undefined {
  return sets.find((each) =>
    terms === undefined ? each.terms === true : each.name === terms && each.catalogued,
  );
}

/** The terms by what a reference to each names. */
export function termsByTarget(terms: readonly Term[]): ReadonlyMap<string, Term> {
  const map = new Map<string, Term>();
  for (const term of terms) {
    if (term.target !== undefined && !map.has(term.target)) map.set(term.target, term);
  }
  return map;
}

// English collation, whatever the author's locale, so that the order is the same everywhere.
const COLLATOR = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

/**
 * The order of terms (ADR 0158, ADR 0159): by the term in English collation, then by key, so that
 * the order never depends on the set's or the machine's. The glossary and the terms document share
 * it.
 */
export const compareTerms = (
  a: { readonly term: string; readonly key: string },
  b: { readonly term: string; readonly key: string },
): number => COLLATOR.compare(a.term, b.term) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

/** Terms in the order of the alphabet, then by key, so that the order never depends on the set's. */
export const alphabetical = (terms: readonly Term[]): readonly Term[] =>
  [...terms].sort(compareTerms);

const isHeading = (block: Block | ListItemBlock | undefined): block is Block & { level: number } =>
  block?.type === 'heading';

/**
 * The top-level blocks of a document that hold the definitions of terms, by index: the table of a
 * list of terms, or the section of a term up to the next heading of its level or above.
 */
function definitionBlocks(document: Document, terms: readonly Term[]): ReadonlySet<number> {
  const ids = new Set(terms.flatMap((term) => term.source?.nodeId ?? []));
  const held = new Set<number>();
  document.blocks.forEach((block, index) => {
    if (block.id === undefined || !ids.has(block.id)) return;
    held.add(index);
    if (!isHeading(block)) return;
    for (let next = index + 1; next < document.blocks.length; next += 1) {
      const after = document.blocks[next];
      if (isHeading(after) && after.level <= block.level) break;
      held.add(next);
    }
  });
  return held;
}

/**
 * The terms that a document refers to (ADR 0158), each once, in the order of the alphabet: from
 * its text, tables and captions, but not from the definitions of terms in it.
 */
export function usedTerms(document: Document, terms: readonly Term[]): readonly Term[] {
  if (terms.length === 0) return [];
  const byTarget = termsByTarget(terms);
  const skipped = definitionBlocks(document, terms);
  const used = new Map<string, Term>();
  for (const reference of indexReferences(document).references) {
    if (reference.computed === true) continue;
    const top = /^blocks\[(\d+)\]/.exec(reference.path)?.[1];
    if (top !== undefined && skipped.has(Number(top))) continue;
    const term = byTarget.get(reference.target);
    if (term !== undefined) used.set(term.key, term);
  }
  return alphabetical([...used.values()]);
}

/** The plain text of a cell. */
const cellText = (cell: TableCell | undefined): string =>
  (cell?.blocks ?? [])
    .map((block) => (block.type === 'paragraph' ? block.content.map(inlineText).join('') : ''))
    .join(' ')
    .trim();

/** The column whose header names a field, by its label or its name. */
function fieldColumn(table: Table, type: RecordType, name: string): number | undefined {
  const field = recordField(type, name);
  const names = field === undefined ? [name] : [field.label, field.name];
  const at = table.header.findIndex((cell) => names.includes(cellText(cell)));
  return at < 0 ? undefined : at;
}

/** The columns of a table of terms: of the term, of its definition, and of its key. */
export interface TermsTableColumns {
  readonly term?: number;
  readonly definition?: number;
  /** Of the key field, which may be the term's own column, or of Stanza's own key. */
  readonly key?: number;
}

/** The columns of a table of terms, by the labels or the names of the fields in its header. */
export function termsTableColumns(table: Table, type: RecordType): TermsTableColumns {
  const term = fieldColumn(table, type, TERM_FIELD);
  const definition = fieldColumn(table, type, DEFINITION_FIELD);
  const key = fieldColumn(table, type, type.key ?? KEY_FIELD_NAME);
  return {
    ...(term !== undefined ? { term } : {}),
    ...(definition !== undefined ? { definition } : {}),
    ...(key !== undefined ? { key } : {}),
  };
}

/** The plain text of each row of a table at a column, or '' where there is no such column. */
export function columnTexts(table: Table, column: number | undefined): readonly string[] {
  return table.rows.map((row) => (column === undefined ? '' : cellText(row[column])));
}

/**
 * A table of terms with its rows in the order of the glossary (ADR 0159): by term, then by key,
 * the key being the term or Stanza's own. A table without a column of terms is left as it is.
 */
export function sortedTermsTable(table: Table, type: RecordType): Table {
  const { term: termColumn, key: keyColumn } = termsTableColumns(table, type);
  if (termColumn === undefined) return table;
  const sortable = table.rows.map((row, index) => ({
    row,
    index,
    term: cellText(row[termColumn]),
    key: keyColumn === undefined ? '' : cellText(row[keyColumn]),
  }));
  // A stable sort, so that rows with the same term and key keep their order.
  const sorted = [...sortable].sort((a, b) => compareTerms(a, b) || a.index - b.index);
  if (sorted.every((each, at) => each.index === at)) return table;
  return { ...table, rows: sorted.map((each) => each.row) };
}

/** Where a row of a term goes among the rows of a table, to keep them in order (ADR 0159). */
export function termRowIndex(
  rows: readonly { readonly term: string; readonly key: string }[],
  row: { readonly term: string; readonly key: string },
): number {
  const at = rows.findIndex((each) => compareTerms(row, each) < 0);
  return at < 0 ? rows.length : at;
}
