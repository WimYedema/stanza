import { describe, expect, it } from 'vitest';
import type { Block, Document } from './document.js';
import { isNodeId, type NodeId } from './ids.js';
import {
  documentHeadings,
  referenceGroups,
  suggestReferences,
  type OtherDocumentHeadings,
  type ReferenceSuggestion,
  type RowCandidate,
} from './reference-suggestions.js';
import { plainStyle, sheet } from './stylesheet.testing.js';

function id(value: string): NodeId {
  if (!isNodeId(value)) throw new Error(`invalid test ID ${value}`);
  return value;
}

const heading = (identifier: string | undefined, text: string, level: 1 | 2 | 3 = 2): Block => ({
  type: 'heading',
  level,
  ...(identifier !== undefined ? { id: id(identifier) } : {}),
  content: [{ type: 'text', text, marks: [] }],
});

const document: Document = {
  meta: { fields: {} },
  blocks: [
    heading('aaaaaaaaaa', 'Threat Model', 1),
    heading('bbbbbbbbbb', 'S1 \u2014 Unauthorised sign-in through a stolen password'),
    heading('cccccccccc', 'I5 \u2014 Secrets exposed in documents, source or configuration'),
    heading('dddddddddd', 'T6 \u2014 Unauthorised pipeline changes after I5 leaks'),
    { type: 'paragraph', content: [{ type: 'text', text: 'I5 is a paragraph', marks: [] }] },
    heading('eeeeeeeeee', 'Observations from the code review'),
    heading('ffffffffff', 'I50 \u2014 Another one'),
    heading(undefined, 'A heading without an ID'),
  ],
};

const ids = (query: string): string[] => suggestReferences(document, query).map((s) => s.id);
const ORDER = ['title', 'prefix', 'contains', 'words'];
const order = (a: string | undefined, b: string | undefined): number =>
  ORDER.indexOf(a ?? '') - ORDER.indexOf(b ?? '');

describe('suggestReferences', () => {
  it('gives the headings that have an ID, in order, when nothing is looked for', () => {
    expect(ids('')).toEqual([
      'aaaaaaaaaa',
      'bbbbbbbbbb',
      'cccccccccc',
      'dddddddddd',
      'eeeeeeeeee',
      'ffffffffff',
    ]);
    expect(ids('   ')).toHaveLength(6);
  });

  it('puts a heading that starts with the text first, then the ones that only mention it', () => {
    const found = suggestReferences(document, 'I5');
    expect(found.map((s) => [s.id, s.match])).toEqual([
      ['cccccccccc', 'prefix'],
      ['dddddddddd', 'contains'],
      ['ffffffffff', 'contains'],
    ]);
  });

  it('goes by the text of a heading alone, and knows no codes', () => {
    const plain: Document = {
      meta: { fields: {} },
      blocks: [heading('gggggggggg', 'Chapter 7'), heading('hhhhhhhhhh', 'Chapter 70')],
    };
    expect(suggestReferences(plain, 'chapter 7').map((s) => [s.id, s.match])).toEqual([
      ['gggggggggg', 'title'],
      ['hhhhhhhhhh', 'contains'],
    ]);
    expect(suggestReferences(plain, '7').map((s) => s.id)).toEqual(['gggggggggg', 'hhhhhhhhhh']);
  });

  it('matches whatever the case and the punctuation around the selection', () => {
    expect(ids('i5')[0]).toBe('cccccccccc');
    expect(ids('(I5),')[0]).toBe('cccccccccc');
  });

  it('matches a whole title before one that only starts with it', () => {
    expect(suggestReferences(document, 'Observations from the code review')[0]?.match).toBe(
      'title',
    );
    expect(suggestReferences(document, 'Unauthorised')[0]?.match).toBe('contains');
    expect(suggestReferences(document, 'Observations')[0]?.match).toBe('prefix');
  });

  it('matches the words of a selection in any order, and the weakest last', () => {
    expect(suggestReferences(document, 'review code').map((s) => s.match)).toEqual(['words']);
    const kinds = suggestReferences(document, 'in').map((s) => s.match);
    expect(kinds).toEqual([...kinds].sort(order));
  });

  it('keeps document order within one kind of match', () => {
    expect(ids('unauthorised')).toEqual(['bbbbbbbbbb', 'dddddddddd']);
  });

  it('gives all the headings, without a match, when none matches', () => {
    const found = suggestReferences(document, 'nothing like this');
    expect(found).toHaveLength(6);
    expect(found.every((s) => s.match === undefined)).toBe(true);
  });
});

describe('the numbers of headings (item 326)', () => {
  const numbered = sheet({
    paragraph: {
      'heading-1': { ...plainStyle, paragraph: { numbered: true } },
      'heading-2': { ...plainStyle, paragraph: { numbered: true } },
    },
  });
  const outline: Document = {
    meta: { fields: {} },
    blocks: [
      heading('aaaaaaaaaa', 'Context', 1),
      heading('bbbbbbbbbb', 'Design', 1),
      heading('cccccccccc', 'Storage'),
      heading('dddddddddd', 'Design of the cache'),
    ],
  };

  it('gives a numbered heading its number, as the editor shows it', () => {
    expect(suggestReferences(outline, '', numbered).map((s) => s.number)).toEqual([
      '1',
      '2',
      '2.1',
      '2.2',
    ]);
  });

  it('finds a heading by its number', () => {
    expect(suggestReferences(outline, '2.2', numbered).map((s) => s.id)).toEqual(['dddddddddd']);
    expect(suggestReferences(outline, '2.1 stor', numbered)[0]?.id).toBe('cccccccccc');
  });

  it('still finds a heading by its title first', () => {
    const found = suggestReferences(outline, 'Design', numbered);
    expect(found.map((s) => [s.id, s.match])).toEqual([
      ['bbbbbbbbbb', 'title'],
      ['dddddddddd', 'prefix'],
    ]);
  });

  it('gives no number without the whole stylesheet', () => {
    expect(suggestReferences(outline, '').every((s) => s.number === undefined)).toBe(true);
  });
});

describe('referenceGroups (item 322)', () => {
  const T = id('tttttttttt');
  const R = id('rrrrrrrrrr');
  const action = (key: string, title: string): RowCandidate => ({
    table: T,
    key,
    title,
    type: 'action',
    label: 'Action',
  });
  const risk = (key: string, title: string): RowCandidate => ({
    table: R,
    key,
    title,
    type: 'risk',
    label: 'Risk',
  });
  const rows = [
    action('A-01', 'Raise the threshold'),
    action('A-02', 'Test the second server'),
    ...['A-03', 'A-04', 'A-05', 'A-06', 'A-07'].map((key) => action(key, `Action ${key}`)),
    risk('R-001', 'The basement floods'),
  ];
  const summary = (query: string) =>
    referenceGroups(document, rows, query, {}, 3).map((group) => [
      group.label,
      group.suggestions.map((suggestion) =>
        'key' in suggestion ? suggestion.key : suggestion.text,
      ),
      group.more,
    ]);

  it('gives the headings first, then a group per record type, each with a few rows', () => {
    const groups = summary('');
    expect(groups.map(([label]) => label)).toEqual([
      'Headings, figures and tables',
      'Action',
      'Risk',
    ]);
    expect(groups[1]).toEqual(['Action', ['A-01', 'A-02', 'A-03'], 4]);
    expect(groups[2]).toEqual(['Risk', ['R-001'], 0]);
  });

  it('puts an exact key first, before the headings, with its target', () => {
    const [first] = referenceGroups(document, rows, 'a-02');
    expect(first?.kind).toBe('rows');
    expect(first?.suggestions[0]).toMatchObject({
      key: 'A-02',
      target: 'tttttttttt/A-02',
      match: 'key',
    });
  });

  it('then the start of keys, then titles, and drops the groups that do not match', () => {
    expect(summary('A-0')).toEqual([['Action', ['A-01', 'A-02', 'A-03'], 4]]);
    expect(summary('basement')).toEqual([['Risk', ['R-001'], 0]]);
    expect(summary('pipeline')).toEqual([
      ['Headings, figures and tables', ['T6 — Unauthorised pipeline changes after I5 leaks'], 0],
    ]);
  });

  it('looks only among the rows of one type when the search names it before a colon', () => {
    expect(summary('actions: 02')).toEqual([['Action', ['A-02'], 0]]);
    expect(summary('Risk:')).toEqual([['Risk', ['R-001'], 0]]);
    // A name that is no record type is only text to look for.
    expect(summary('nothing: 02').map(([label]) => label)).toEqual([
      'Headings, figures and tables',
      'Action',
      'Risk',
    ]);
  });

  it('gives everything when nothing matches, so that a person can still choose', () => {
    expect(summary('zzz').map(([label]) => label)).toEqual([
      'Headings, figures and tables',
      'Action',
      'Risk',
    ]);
  });

  it('gives a group per table, so that rows stay under their table (B-449)', () => {
    const U = id('uuuuuuuuuu');
    const groups = referenceGroups(
      document,
      [action('A-01', 'One'), { ...action('A-02', 'Two'), table: U }, action('A-03', 'Three')],
      '',
    );
    expect(
      groups.flatMap((group) =>
        group.kind === 'rows'
          ? [[group.table, group.type, group.suggestions.map((row) => row.key)]]
          : [],
      ),
    ).toEqual([
      [T, 'action', ['A-01', 'A-03']],
      [U, 'action', ['A-02']],
    ]);
  });
});

describe('referenceGroups with the headings of other documents (B-125)', () => {
  const elsewhere = (key: string, level: 1 | 2, text: string): ReferenceSuggestion => ({
    id: id(key),
    kind: 'heading',
    level,
    text,
  });
  const own: Document = { meta: { fields: {} }, blocks: [heading('k7m2q9x4zb', 'Overview', 1)] };
  const others: OtherDocumentHeadings[] = [
    {
      path: 'documents/design.stanza.md',
      title: 'Design',
      headings: [
        elsewhere('d1d1d1d1d1', 1, 'Pumps'),
        elsewhere('d2d2d2d2d2', 2, 'Overview of pumps'),
      ],
    },
    {
      path: 'documents/plan.stanza.md',
      title: 'Plan',
      headings: [elsewhere('p1p1p1p1p1', 1, 'Dates')],
    },
  ];
  const summary = (query: string) =>
    referenceGroups(own, [], query, {}, 3, others).map((group) => [
      group.label,
      group.kind === 'blocks' ? (group.document ?? '') : '',
      group.suggestions.map((suggestion) =>
        'key' in suggestion ? suggestion.key : suggestion.text,
      ),
    ]);

  it('lists this document first, then each other document by its title, in order', () => {
    expect(summary('')).toEqual([
      ['Headings, figures and tables', '', ['Overview']],
      ['Design', 'documents/design.stanza.md', ['Pumps', 'Overview of pumps']],
      ['Plan', 'documents/plan.stanza.md', ['Dates']],
    ]);
  });

  it('keeps only the documents with a match when something matches', () => {
    expect(summary('pumps')).toEqual([
      ['Design', 'documents/design.stanza.md', ['Pumps', 'Overview of pumps']],
    ]);
    expect(summary('overview')).toEqual([
      ['Headings, figures and tables', '', ['Overview']],
      ['Design', 'documents/design.stanza.md', ['Overview of pumps']],
    ]);
  });

  it('lists everything when nothing matches', () => {
    expect(summary('zzz').map(([label]) => label)).toEqual([
      'Headings, figures and tables',
      'Design',
      'Plan',
    ]);
  });

  it('gives the headings of a document with their numbers, and no figures or tables', () => {
    expect(documentHeadings(own).map((each) => [each.kind, each.text])).toEqual([
      ['heading', 'Overview'],
    ]);
  });
});
