/**
 * The terms document (ADR 0159): where the first Define term makes it, its text, and a term added
 * to its table in its place in the order of the glossary.
 */
import {
  HOLDS_FIELD,
  TERMS_DOCUMENT_FILE,
  TERMS_DOCUMENT_TITLE,
  TERMS_HOLDS,
  TERMS_SET_NAME,
  TERM_RECORD_TYPE,
  columnTexts,
  plainCell,
  termRowIndex,
  termsTableColumns,
  type Document,
  type NodeId,
  type RecordType,
  type Table,
  type TableCell,
} from '@stanza/core';
import { parseDocument, serializeDocument } from '@stanza/format';
import { DOCUMENT_SUFFIX } from './files.js';

/** The headers of the table of a new terms document: term, definition and other forms. */
export const TERMS_HEADERS: readonly string[] = ['Term', 'Definition', 'Forms'];

/**
 * Where the first Define term makes the terms document: `terms.stanza.md` in the folder of the
 * first document, or `terms-2.stanza.md` and so on when a document has that name.
 */
export function termsDocumentPath(documents: readonly string[]): string {
  const first = documents[0];
  const slash = first === undefined ? -1 : first.lastIndexOf('/');
  const folder = first === undefined || slash < 0 ? '' : first.slice(0, slash + 1);
  const taken = new Set(documents);
  const stem = TERMS_DOCUMENT_FILE.slice(0, -DOCUMENT_SUFFIX.length);
  for (let at = 1; ; at += 1) {
    const path = `${folder}${at === 1 ? stem : `${stem}-${String(at)}`}${DOCUMENT_SUFFIX}`;
    if (!taken.has(path)) return path;
  }
}

const textCell = (text: string): TableCell =>
  plainCell(text === '' ? [] : [{ type: 'text', text, marks: [] }]);

/**
 * The text of a new terms document: `holds: terms` in its front matter, and a table of the record
 * type `term` in the set `terms` with the first term in it, and its definition when one is given.
 */
export function newTermsDocument(table: NodeId, term: string, definition = ''): string {
  const document: Document = {
    meta: { title: TERMS_DOCUMENT_TITLE, fields: { [HOLDS_FIELD]: TERMS_HOLDS } },
    blocks: [
      {
        type: 'table',
        id: table,
        recordType: TERM_RECORD_TYPE,
        set: TERMS_SET_NAME,
        header: TERMS_HEADERS.map(textCell),
        rows: [TERMS_HEADERS.map((_, index) => textCell([term, definition][index] ?? ''))],
      },
    ],
  };
  return serializeDocument(document);
}

/** A term added to a table of terms in a document, or why it was not. */
export type TermAdded =
  /** The new text, with the row in its place; `added` is false for a term the table has. */
  | { readonly text: string; readonly added: boolean; readonly key: string }
  | { readonly refused: string };

/**
 * The text of a document with a term added to its table of terms (ADR 0159), as a row in its place
 * in the order of the glossary. A term that is the key and is there already is not added again.
 * The document must be in canonical form, so that only the row changes.
 */
export function withTerm(
  text: string,
  options: {
    readonly table: string;
    readonly type: RecordType;
    readonly term: string;
    /** The definition of the new term, as plain text (ADR 0163); none leaves it empty. */
    readonly definition?: string;
    /** The key of the new row, when the type has no key field and Stanza's own key is used. */
    readonly key?: string;
  },
): TermAdded {
  const { document } = parseDocument(text);
  if (serializeDocument(document) !== text) {
    return {
      refused:
        'Format the document of the terms first (Stanza: Format), so that only the new term changes.',
    };
  }
  const at = document.blocks.findIndex(
    (block) => block.type === 'table' && block.id === options.table,
  );
  const table = document.blocks[at];
  if (table?.type !== 'table') return { refused: 'The table of the terms is not there any more.' };
  const { type, term } = options;
  const columns = termsTableColumns(table, type);
  if (columns.term === undefined || columns.definition === undefined) {
    return { refused: 'The table of the terms has no column for the term or for its definition.' };
  }
  let key: string;
  if (type.key === undefined) {
    if (columns.key === undefined || options.key === undefined) {
      return { refused: 'The table of the terms has no column of its keys.' };
    }
    key = options.key;
  } else if (type.key === 'term') {
    key = term;
  } else {
    return { refused: `The terms are keyed by ${type.key}; add the term to their table by hand.` };
  }
  const terms = columnTexts(table, columns.term);
  const keys = columnTexts(table, columns.key);
  if (type.key === 'term' && keys.includes(term)) return { text, added: false, key };
  const rows = terms.map((each, index) => ({ term: each, key: keys[index] ?? '' }));
  const index = termRowIndex(rows, { term, key });
  const row = table.header.map((_, column) =>
    textCell(
      column === columns.term
        ? term
        : column === columns.key
          ? key
          : column === columns.definition
            ? (options.definition ?? '')
            : '',
    ),
  );
  const changed: Table = {
    ...table,
    rows: [...table.rows.slice(0, index), row, ...table.rows.slice(index)],
  };
  const blocks = document.blocks.map((block, each) => (each === at ? changed : block));
  return { text: serializeDocument({ ...document, blocks }), added: true, key };
}
