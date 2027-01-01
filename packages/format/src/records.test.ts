import type { RecordType, Table } from '@stanza/core';
import { describe, expect, it } from 'vitest';
import { parseDocument } from './parse.js';
import { matchColumns, referableRows, splitList, tableRecords } from './records.js';

export const risk: RecordType = {
  name: 'risk',
  label: 'Risk',
  fields: [
    { name: 'title', label: 'Risk', type: { kind: 'text' }, required: true },
    {
      name: 'likelihood',
      label: 'Likelihood',
      type: { kind: 'choice', values: ['low', 'medium', 'high'] },
      required: false,
    },
    { name: 'tags', label: 'Tags', type: { kind: 'list', of: { kind: 'text' } }, required: false },
    { name: 'mitigation', label: 'Mitigation', type: { kind: 'rich-text' }, required: false },
  ],
};

function table(body: string): Table {
  const parsed = parseDocument(`---\nkeimeno-format: 1\n---\n\n${body}\n`);
  const [block] = parsed.document.blocks;
  if (block?.type !== 'table') throw new Error('No table.');
  return block;
}

const values = (t: Table) =>
  tableRecords(t, risk).map((r) => ({ ...Object.fromEntries(r.values), key: r.key }));

describe('matchColumns', () => {
  it('matches a header by name, then by label, ignoring case', () => {
    expect(
      matchColumns(['key', 'RISK', 'likelihood', ' Tags ', 'Colour', 'title'], risk).map((c) =>
        c.kind === 'field' ? c.field.name : c.kind === 'key' ? 'key' : `?${c.name}`,
      ),
    ).toEqual(['key', 'title', 'likelihood', 'tags', '?Colour', '?title']);
  });
});

describe('splitList', () => {
  it('splits at commas and drops empty items', () => {
    expect(splitList(' a, b ,,c ')).toEqual(['a', 'b', 'c']);
    expect(splitList('')).toEqual([]);
  });
});

describe('tableRecords', () => {
  it('reads a pipe table, with lists split at commas and the key column', () => {
    const t = table(
      '<!-- keimeno: #rk7c2m9x4a type="risk" -->\n| key | Risk | Likelihood | Tags | Colour |\n| --- | --- | --- | --- | --- |\n| r7k2 | **Flood** | low | water, site | red |\n|  | Fire |  |  |  |',
    );
    expect(values(t)).toEqual([
      { key: 'r7k2', title: 'Flood', likelihood: 'low', tags: ['water', 'site'], Colour: 'red' },
      { key: undefined, title: 'Fire', likelihood: '', tags: [] },
    ]);
    expect(tableRecords(t, risk)[0]?.nodeId).toBe('rk7c2m9x4a');
  });

  it('reads a keimeno-table, with a bullet list as a list and rich text as Markdown', () => {
    const t = table(
      '```keimeno-table\n- - Risk\n  - Tags\n  - Mitigation\n- - Flood\n  - - water\n    - site, north\n  - Raise the **wall**.\n\n    Then wait.\n```',
    );
    expect(values(t)).toEqual([
      {
        key: undefined,
        title: 'Flood',
        tags: ['water', 'site, north'],
        mitigation: 'Raise the **wall**.\n\nThen wait.',
      },
    ]);
  });
});

describe('referableRows (ADR 0121)', () => {
  const action: RecordType = {
    name: 'action',
    label: 'Action',
    key: 'number',
    fields: [
      { name: 'number', label: 'No.', type: { kind: 'text' }, required: true },
      { name: 'title', label: 'Action', type: { kind: 'text' }, required: true },
    ],
  };

  it('gives the rows of the tables of record types with their keys and titles, and no forms', () => {
    const { document } = parseDocument(
      [
        '---',
        'keimeno-format: 1',
        '---',
        '',
        '<!-- keimeno: #ac7k2m9x4b type="action" -->',
        '| No. | Action |',
        '| --- | --- |',
        '| A-01 | Raise the threshold |',
        '|  | No key |',
        '',
        '<!-- keimeno: #fm7k2m9x4b form="action" -->',
        '| No. | A-09 |',
        '| --- | --- |',
        '| Action | A form |',
        '',
        '<!-- keimeno: #pl7k2m9x4b -->',
        '| No. | Action |',
        '| --- | --- |',
        '| A-05 | Plain |',
        '',
      ].join('\n'),
    );
    expect(referableRows(document, [action])).toEqual([
      {
        table: 'ac7k2m9x4b',
        key: 'A-01',
        title: 'Raise the threshold',
        type: 'action',
        label: 'Action',
      },
    ]);
  });

  it("names a row with Stanza's own key by its first column shown (ADR 0145)", () => {
    const note: RecordType = {
      name: 'note',
      label: 'Note',
      fields: [
        { name: 'title', label: 'Title', type: { kind: 'text' }, required: false },
        { name: 'size', label: 'Size', type: { kind: 'number' }, required: false },
      ],
    };
    const { document } = parseDocument(
      [
        '---',
        'keimeno-format: 1',
        '---',
        '',
        '<!-- keimeno: #nt7k2m9x4b type="note" -->',
        '| Size | Title | key |',
        '| --- | --- | --- |',
        '| 12 | Fire | k7m2q9x4zb |',
        '',
      ].join('\n'),
    );
    expect(referableRows(document, [note])).toEqual([
      {
        table: 'nt7k2m9x4b',
        key: 'k7m2q9x4zb',
        title: '12',
        type: 'note',
        label: 'Note',
        ownKey: true,
      },
    ]);
  });

  it("names a row with Stanza's own key by its first text, or its place, never its key (B-484)", () => {
    const note: RecordType = {
      name: 'note',
      label: 'Note',
      fields: [
        { name: 'title', label: 'Title', type: { kind: 'text' }, required: false },
        { name: 'size', label: 'Size', type: { kind: 'number' }, required: false },
      ],
    };
    const { document } = parseDocument(
      [
        '---',
        'keimeno-format: 1',
        '---',
        '',
        '<!-- keimeno: #nt7k2m9x4b type="note" -->',
        '| Title | Size | key |',
        '| --- | --- | --- |',
        '| Fire | 1 | k7m2q9x4zb |',
        '|  | 12 | k7m2q9x4zc |',
        '|  |  | k7m2q9x4zd |',
        '',
      ].join('\n'),
    );
    expect(referableRows(document, [note]).map((row) => row.title)).toEqual([
      'Fire',
      '12',
      'Note, row 3',
    ]);
  });
});
