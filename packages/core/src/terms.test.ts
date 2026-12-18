import { describe, expect, it } from 'vitest';
import type { Document } from './document.js';
import type { NodeId } from './ids.js';
import type { RecordType } from './record-types.js';
import {
  compareTerms,
  projectTerms,
  sortedTermsTable,
  termRowIndex,
  termTypeProblems,
  usedTerms,
  validateTerms,
} from './terms.js';
import { readTocOptions } from './toc.js';
import type { PlainDataSet } from './views.js';

const TYPE: RecordType = {
  name: 'term',
  label: 'Term',
  key: 'term',
  fields: [
    { name: 'term', label: 'Term', type: { kind: 'text' }, required: true },
    { name: 'definition', label: 'Definition', type: { kind: 'rich-text' }, required: false },
    {
      name: 'forms',
      label: 'Forms',
      type: { kind: 'list', of: { kind: 'text' } },
      required: false,
    },
  ],
};

const SET: PlainDataSet = {
  name: 'terms',
  catalogued: true,
  hasErrors: false,
  type: TYPE,
  records: [
    {
      key: 'weir',
      values: { term: 'weir', definition: 'A low dam.' },
      source: { path: 'terms.stanza.md', nodeId: 'tm1a2b3c4d', row: 'weir' },
    },
    {
      key: 'Pump',
      values: { term: 'Pump', definition: 'Moves water.', forms: ['pumps'] },
      source: { path: 'terms.stanza.md', nodeId: 'tm1a2b3c4d', row: 'Pump' },
    },
    {
      key: 'Dam',
      values: { term: 'Dam', definition: 'Holds water.' },
      source: { path: 'd.yaml', line: 3 },
    },
  ],
};

const link = (text: string, href: string) => ({
  type: 'text' as const,
  text,
  marks: [{ type: 'link' as const, href }],
});

describe('the options of a glossary', () => {
  it('are "of: terms", without a depth', () => {
    expect(readTocOptions('of: terms').options).toEqual({ depth: 3, terms: true });
    expect(readTocOptions('of: terms\ndepth: 2').diagnostics).toHaveLength(1);
  });
});

describe('the list of terms (ADR 0158)', () => {
  it('needs a text term, a rich-text definition, and forms as a list of texts', () => {
    expect(termTypeProblems(TYPE)).toEqual([]);
    const fields = TYPE.fields.map((field) =>
      field.name === 'forms' ? { ...field, type: { kind: 'text' as const } } : field,
    );
    expect(termTypeProblems({ ...TYPE, fields: fields.slice(1) })).toEqual([
      'a text field "term"',
      '"forms" as a list of texts, or no field "forms"',
    ]);
  });

  it('is checked with the project file when the catalogue gives its type', () => {
    expect(
      validateTerms('terms', [{ name: 'terms', source: 'a.csv', type: 'term' }], [TYPE]),
    ).toEqual([]);
    const plain = { ...TYPE, fields: TYPE.fields.slice(0, 1) };
    expect(
      validateTerms('terms', [{ name: 'terms', source: 'a.csv', type: 'term' }], [plain]).map(
        (d) => d.message,
      ),
    ).toEqual(['The terms of terms need a rich-text field "definition" in its record type term.']);
  });

  it('gives the terms with what a reference to each names', () => {
    expect(
      projectTerms('terms', [SET]).map((term) => [term.term, term.target, term.forms]),
    ).toEqual([
      ['weir', 'tm1a2b3c4d/weir', []],
      ['Pump', 'tm1a2b3c4d/Pump', ['pumps']],
      ['Dam', undefined, []],
    ]);
    expect(projectTerms('other', [SET])).toEqual([]);
  });
});

describe('the terms a document uses', () => {
  it('are those its references name, each once, in the order of the alphabet', () => {
    const document: Document = {
      meta: { fields: {} },
      blocks: [
        {
          type: 'paragraph',
          content: [
            link('weir', 'terms.stanza.md#tm1a2b3c4d/weir'),
            { type: 'text', text: ' and ', marks: [] },
            link('pumps', 'terms.stanza.md#tm1a2b3c4d/Pump'),
            { type: 'text', text: ' and ', marks: [] },
            link('weir', 'terms.stanza.md#tm1a2b3c4d/weir'),
          ],
        },
      ],
    };
    expect(usedTerms(document, projectTerms('terms', [SET])).map((term) => term.term)).toEqual([
      'Pump',
      'weir',
    ]);
  });

  it('leave out the uses in the definitions of the list of terms in the document', () => {
    const document: Document = {
      meta: { fields: {} },
      blocks: [
        {
          type: 'table',
          id: 'tm1a2b3c4d' as NodeId,
          header: [],
          rows: [
            [{ blocks: [{ type: 'paragraph', content: [link('Pump', '#tm1a2b3c4d/Pump')] }] }],
          ],
        },
      ],
    };
    expect(usedTerms(document, projectTerms('terms', [SET]))).toEqual([]);
  });
});

describe('the order of terms (ADR 0159)', () => {
  const cell = (text: string) => ({
    blocks: [{ type: 'paragraph' as const, content: [{ type: 'text' as const, text, marks: [] }] }],
  });

  it('is by term in English collation, whatever the case, then by key', () => {
    const terms = ['weir', 'Pump', 'outlet', 'item 10', 'item 9'].map((term) => ({
      term,
      key: term,
    }));
    expect([...terms].sort(compareTerms).map((t) => t.term)).toEqual([
      'item 9',
      'item 10',
      'outlet',
      'Pump',
      'weir',
    ]);
    expect(compareTerms({ term: 'pump', key: 'b' }, { term: 'Pump', key: 'a' })).toBeGreaterThan(0);
  });

  it('places a new row before the first that sorts after it', () => {
    const rows = [
      { term: 'outlet', key: 'outlet' },
      { term: 'weir', key: 'weir' },
    ];
    expect(termRowIndex(rows, { term: 'Pump', key: 'Pump' })).toBe(1);
    expect(termRowIndex(rows, { term: 'zone', key: 'zone' })).toBe(2);
    expect(termRowIndex([], { term: 'a', key: 'a' })).toBe(0);
  });

  it('sorts the rows of a table of terms, and leaves a sorted one as it is', () => {
    const table = {
      type: 'table' as const,
      header: [cell('Term'), cell('Definition')],
      rows: [
        [cell('weir'), cell('A low dam.')],
        [cell('Pump'), cell('Moves water.')],
      ],
    };
    const sorted = sortedTermsTable(table, TYPE);
    expect(sorted.rows.map((row) => row[0])).toEqual([cell('Pump'), cell('weir')]);
    expect(sortedTermsTable(sorted, TYPE)).toBe(sorted);
  });
});
