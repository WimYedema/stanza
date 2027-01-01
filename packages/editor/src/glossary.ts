/**
 * The glossary in the editor (ADR 0158): the terms of the project as the host gives them, the
 * table of those the document uses, and what a use of a term says on hover.
 */
import {
  BODY_STYLE,
  NO_TERMS_TEXT,
  glossaryTableStyle,
  isStyleName,
  parseReferenceLink,
  resolveTableStyle,
  usedTerms,
  type Stylesheet,
  type Term,
} from '@stanza/core';
import { markClass, paragraphClass, tableClass } from '@stanza/css';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { fromEditorContent } from './convert.js';
import type { LinkTitles } from './schema.js';

/** A term with its definition as the lines it is drawn in: a paragraph or a list item each. */
export interface EditorTerm extends Term {
  readonly lines: readonly string[];
  /** The labels of the term and of its definition, from the fields of the list of terms. */
  readonly labels?: readonly [string, string];
}

/** What a use of a term says on hover: the term and its definition. */
export function termTitles(terms: readonly EditorTerm[] | undefined): LinkTitles {
  if (terms === undefined || terms.length === 0) return () => undefined;
  const byTarget = new Map<string, string>();
  for (const term of terms) {
    if (term.target === undefined || byTarget.has(term.target)) continue;
    const definition = term.lines.join(' ').trim();
    byTarget.set(term.target, definition === '' ? term.term : `${term.term}: ${definition}`);
  }
  return (href) => {
    const target = parseReferenceLink(href)?.target;
    return target === undefined ? undefined : byTarget.get(target);
  };
}

/** The term a link uses, if it is a reference to one. */
export function termOfLink(
  terms: readonly EditorTerm[] | undefined,
  href: string,
): EditorTerm | undefined {
  const target = parseReferenceLink(href)?.target;
  return target === undefined ? undefined : terms?.find((term) => term.target === target);
}

/** The terms that the document in the editor uses, in the order of the alphabet. */
export function editorUsedTerms(
  doc: EditorNode,
  terms: readonly EditorTerm[],
): readonly EditorTerm[] {
  const document = fromEditorContent(doc, { fields: {} }).document;
  if (document === undefined) return [];
  return usedTerms(document, terms) as readonly EditorTerm[];
}

/**
 * A glossary (ADR 0158): a table of term and definition with the table style of the block, from
 * the document as it is in the editor, or what it says when there is nothing to list yet.
 */
export function drawGlossary(
  root: HTMLElement,
  node: EditorNode,
  doc: EditorNode,
  stylesheet: Stylesheet,
  terms: readonly EditorTerm[] | undefined,
  empty: string,
): void {
  const owner = root.ownerDocument;
  root.replaceChildren();
  const note = (text: string): void => {
    const element = owner.createElement('div');
    element.className = empty;
    element.textContent = text;
    root.append(element);
  };
  if (terms === undefined) {
    note('The data of the project is not read yet.');
    return;
  }
  const used = editorUsedTerms(doc, terms);
  if (used.length === 0) {
    note(`${NO_TERMS_TEXT} Select a word and choose Link to define one.`);
    return;
  }
  const declared: unknown = node.attrs['style'];
  // A glossary takes the table style `glossary` when it has none of its own (ADR 0162).
  const style = glossaryTableStyle(
    stylesheet,
    typeof declared === 'string' && isStyleName(declared) ? declared : undefined,
  );
  const cellStyle = resolveTableStyle(stylesheet, style)?.cellStyle ?? BODY_STYLE;
  const table = owner.createElement('table');
  table.className = tableClass(style);
  const cell = (tag: 'th' | 'td', lines: readonly string[], strong = false): HTMLElement => {
    const made = owner.createElement(tag);
    for (const line of lines) {
      const paragraph = owner.createElement('p');
      paragraph.className = paragraphClass(cellStyle);
      if (strong) {
        // The term is in bold, as `**term**` is drawn.
        const text = owner.createElement('strong');
        text.className = markClass('strong');
        text.textContent = line;
        paragraph.append(text);
      } else {
        paragraph.textContent = line;
      }
      made.append(paragraph);
    }
    return made;
  };
  const body = owner.createElement('tbody');
  const [termLabel, definitionLabel] = terms[0]?.labels ?? ['Term', 'Definition'];
  const head = owner.createElement('tr');
  head.append(cell('th', [termLabel]), cell('th', [definitionLabel]));
  body.append(head);
  for (const term of used) {
    const row = owner.createElement('tr');
    row.append(cell('td', [term.term], true), cell('td', term.lines));
    body.append(row);
  }
  table.append(body);
  root.append(table);
}
