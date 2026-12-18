/**
 * Define term (ADR 0158): the selected text becomes a term of the project's list, a new row of its
 * table in this document or of a new table `Terms` at the end of it, and a reference to that row;
 * the cursor goes to the term's definition.
 */
import {
  DEFINITION_FIELD,
  KEY_FIELD_NAME,
  TERM_FIELD,
  recordField,
  rowTarget,
  type RecordType,
} from '@stanza/core';
import type { Node as EditorNode, NodeType } from '@tiptap/pm/model';
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { NO_BLOCK, type Plan, done, refuse } from './plan.js';

/** Where a defined term goes. */
export type TermList =
  /** A table of the list of terms in this document, by its ID; `key` is a new key of Stanza's own. */
  | {
      readonly kind: 'table';
      readonly id: string;
      readonly recordType: RecordType;
      readonly key?: string;
    }
  /** No list yet: a new table with this ID and these headers, of term, definition and forms. */
  | { readonly kind: 'new'; readonly id: string; readonly headers: readonly string[] };

/** The selected text as a term: on one line, in one block that takes marks. */
function selectedTerm(state: EditorState): string | { readonly refused: string } {
  const { from, to, $from, $to } = state.selection;
  if (state.selection.empty) return { refused: 'Select the word or words to define.' };
  if ($from.parent !== $to.parent || !$from.parent.isTextblock) {
    return { refused: 'Select a term within one paragraph.' };
  }
  if ($from.parent.type.name === 'codeBlock') return { refused: 'Code blocks take no marks.' };
  const text = state.doc.textBetween(from, to).trim();
  if (text === '' || /[\r\n]/.test(text)) return { refused: 'A term is text on one line.' };
  return text;
}

/** The table with an ID and where it starts. */
function findTable(doc: EditorNode, id: string): { node: EditorNode; pos: number } | undefined {
  let found: { node: EditorNode; pos: number } | undefined;
  doc.descendants((node, pos) => {
    if (found !== undefined) return false;
    if (node.type.name === 'table' && node.attrs['id'] === id) {
      found = { node, pos };
      return false;
    }
    return true;
  });
  return found;
}

/** The column whose header names a field, by its label or name, or Stanza's own key column. */
function columnOf(table: EditorNode, names: readonly string[]): number | undefined {
  const header = table.firstChild;
  if (header === null) return undefined;
  const wanted = names.map((name) => name.trim().toLowerCase());
  for (let at = 0; at < header.childCount; at += 1) {
    if (wanted.includes(header.child(at).textContent.trim().toLowerCase())) return at;
  }
  return undefined;
}

const fieldColumn = (table: EditorNode, type: RecordType, name: string): number | undefined => {
  const field = recordField(type, name);
  return field === undefined ? undefined : columnOf(table, [field.label, field.name]);
};

/** A row of cells, each a paragraph with its text. */
function rowOf(
  state: EditorState,
  cell: NodeType,
  texts: readonly string[],
): EditorNode | undefined {
  const { tableRow, paragraph } = state.schema.nodes;
  if (tableRow === undefined || paragraph === undefined) return undefined;
  return tableRow.create(
    null,
    texts.map((text) =>
      cell.create(null, paragraph.create(null, text === '' ? null : state.schema.text(text))),
    ),
  );
}

/** Puts the cursor in a cell of the last row of the table at `pos`. */
function toLastRowCell(tr: Transaction, pos: number, column: number): void {
  const table = tr.doc.nodeAt(pos);
  if (table === null || table.childCount === 0) return;
  let rowAt = pos + 1;
  for (let at = 0; at < table.childCount - 1; at += 1) rowAt += table.child(at).nodeSize;
  const row = table.child(table.childCount - 1);
  let cellAt = rowAt + 1;
  for (let at = 0; at < Math.min(column, row.childCount - 1); at += 1) {
    cellAt += row.child(at).nodeSize;
  }
  tr.setSelection(TextSelection.near(tr.doc.resolve(cellAt + 1)));
}

/** The keys of the rows of a table, from a column. */
function keysOf(table: EditorNode, column: number): Set<string> {
  const keys = new Set<string>();
  table.forEach((row, _offset, index) => {
    if (index === 0 || column >= row.childCount) return;
    keys.add(row.child(column).textContent.trim());
  });
  return keys;
}

export function planDefineTerm(state: EditorState, list: TermList): Plan {
  const term = selectedTerm(state);
  if (typeof term !== 'string') return refuse('not-applicable', term.refused);
  const { table: tableType, tableHeader, tableCell, tableRow } = state.schema.nodes;
  const link = state.schema.marks['link'];
  if (tableType === undefined || tableHeader === undefined || tableCell === undefined) {
    return refuse('not-applicable', NO_BLOCK);
  }
  if (tableRow === undefined || link === undefined) return refuse('not-applicable', NO_BLOCK);
  const { from, to } = state.selection;
  const tr = state.tr;

  if (list.kind === 'new') {
    const head = rowOf(state, tableHeader, list.headers);
    const body = rowOf(
      state,
      tableCell,
      list.headers.map((_, index) => (index === 0 ? term : '')),
    );
    if (head === undefined || body === undefined) return refuse('not-applicable', NO_BLOCK);
    const at = state.doc.content.size;
    tr.insert(at, tableType.create({ id: list.id }, [head, body]));
    tr.addMark(from, to, link.create({ href: `#${rowTarget(list.id, term)}` }));
    toLastRowCell(tr, at, 1);
    return done(tr.scrollIntoView());
  }

  const found = findTable(state.doc, list.id);
  if (found === undefined) {
    return refuse('not-applicable', 'The table of the terms is not in this document any more.');
  }
  const { node, pos } = found;
  const type = list.recordType;
  const termColumn = fieldColumn(node, type, TERM_FIELD);
  const definitionColumn = fieldColumn(node, type, DEFINITION_FIELD);
  if (termColumn === undefined || definitionColumn === undefined) {
    return refuse(
      'not-applicable',
      'The table of the terms has no column for the term or for its definition.',
    );
  }
  // The key of the new row: the term itself, or a key of Stanza's own (ADR 0145).
  let key: string;
  let keyColumn: number | undefined;
  if (type.key === TERM_FIELD) {
    key = term;
    keyColumn = termColumn;
  } else if (type.key === undefined) {
    keyColumn = columnOf(node, [KEY_FIELD_NAME]);
    if (keyColumn === undefined || list.key === undefined) {
      return refuse('not-applicable', 'The table of the terms has no column of its keys.');
    }
    key = list.key;
  } else {
    return refuse(
      'not-applicable',
      `The terms are keyed by ${type.key}; add the term to their table, then make a reference to it.`,
    );
  }
  // A term that is there already gets a reference, and no second row.
  if (type.key === TERM_FIELD && keysOf(node, keyColumn).has(term)) {
    tr.addMark(from, to, link.create({ href: `#${rowTarget(list.id, term)}` }));
    return done(tr);
  }
  const header = node.firstChild;
  const columns = header?.childCount ?? 0;
  const texts = Array.from({ length: columns }, (_, column) =>
    column === termColumn ? term : column === keyColumn ? key : '',
  );
  const row = rowOf(state, tableCell, texts);
  if (row === undefined) return refuse('not-applicable', NO_BLOCK);
  tr.insert(pos + node.nodeSize - 1, row);
  const mapped = { from: tr.mapping.map(from), to: tr.mapping.map(to) };
  tr.addMark(mapped.from, mapped.to, link.create({ href: `#${rowTarget(list.id, key)}` }));
  toLastRowCell(tr, tr.mapping.map(pos), definitionColumn);
  return done(tr.scrollIntoView());
}
