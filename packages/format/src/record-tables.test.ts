import type { RecordType, Table } from '@stanza/core';
import { describe, expect, it } from 'vitest';
import { parseDocument } from './parse.js';
import { completeRecordTable, completeRecordTables, headerMismatches } from './record-tables.js';
import { cellText } from './records.js';
import { serializeDocument } from './serialize.js';

const risk: RecordType = {
  name: 'risk',
  label: 'Risk',
  fields: [
    { name: 'title', label: 'Risk', type: { kind: 'text' }, required: true },
    { name: 'owner', label: 'Owner', type: { kind: 'text' }, required: false },
  ],
};

const decision: RecordType = {
  name: 'decision',
  label: 'Decision',
  key: 'number',
  fields: [
    { name: 'number', label: 'No.', type: { kind: 'text' }, required: true, sequence: 'D-000' },
    { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
  ],
};

const region: RecordType = {
  name: 'region',
  label: 'Region',
  key: 'name',
  fields: [{ name: 'name', label: 'Name', type: { kind: 'text' }, required: true }],
};

function parse(body: string) {
  return parseDocument(`---\nkeimeno-format: 1\n---\n\n${body}\n`).document;
}

function table(body: string): Table {
  const [block] = parse(body).blocks;
  if (block?.type !== 'table') throw new Error('No table.');
  return block;
}

const grid = (t: Table) => [t.header, ...t.rows].map((row) => row.map(cellText));

function counter(): () => string {
  let n = 0;
  return () => {
    n += 1;
    return `k${String(n).padStart(9, '0')}`;
  };
}

describe('headerMismatches', () => {
  it('warns about a header that is a field name or another case of the label', () => {
    const t = table(
      '<!-- keimeno: #rk7c2m9x4a type="risk" -->\n| title | OWNER | key | Colour |\n| --- | --- | --- | --- |\n| A | B | k | c |',
    );
    expect(headerMismatches(t, risk).map((d) => [d.code, d.severity, d.nodeId, d.message])).toEqual(
      [
        [
          'header-mismatch',
          'warning',
          'rk7c2m9x4a',
          'The header "title" is not the label "Risk" of the field title; stanza format writes the label.',
        ],
        [
          'header-mismatch',
          'warning',
          'rk7c2m9x4a',
          'The header "OWNER" is not the label "Owner" of the field owner; stanza format writes the label.',
        ],
      ],
    );
  });
});

describe('completeRecordTable', () => {
  it('writes the labels into the header, and nothing more without a generator', () => {
    const t = table('| title | owner |\n| --- | --- |\n| A | B |');
    const done = completeRecordTable(t, risk, {});
    expect(grid(done.table)).toEqual([
      ['Risk', 'Owner'],
      ['A', 'B'],
    ]);
    expect(done.keys).toBe(0);
  });

  it('adds a key column last, with a width, when the type has no key field (ADR 0145)', () => {
    const t = {
      ...table('| Risk | Owner |\n| --- | --- |\n| A | B |\n| C | D |'),
      widths: [30, 70],
    };
    const done = completeRecordTable(t, risk, { generateKey: counter() });
    expect(grid(done.table)).toEqual([
      ['Risk', 'Owner', 'key'],
      ['A', 'B', 'k000000001'],
      ['C', 'D', 'k000000002'],
    ]);
    expect(done.table.widths).toEqual([30, 70, 30]);
    expect(done.keys).toBe(2);
  });

  it("moves Stanza's own key to the end, with its width, also without keys to write", () => {
    const t = {
      ...table('| key | Risk |\n| --- | --- |\n| k000000001 | A |'),
      widths: [10, 90],
    };
    const done = completeRecordTable(t, risk, {});
    expect(grid(done.table)).toEqual([
      ['Risk', 'key'],
      ['A', 'k000000001'],
    ]);
    expect(done.table.widths).toEqual([90, 10]);
  });

  it('fills only the empty cells of a key column, and never reuses a key', () => {
    const t = table('| Risk | key |\n| --- | --- |\n| A | k000000001 |\n| B |  |');
    const done = completeRecordTable(t, risk, { generateKey: counter() });
    expect(grid(done.table)).toEqual([
      ['Risk', 'key'],
      ['A', 'k000000001'],
      ['B', 'k000000002'],
    ]);
  });

  it('numbers new records of a sequence after the highest', () => {
    const t = table(
      '| No. | Title |\n| --- | --- |\n| D-007 | A |\n|  | B |\n| D-018 | C |\n|  | D |',
    );
    const done = completeRecordTable(t, decision, { generateKey: counter() });
    expect(grid(done.table).map((row) => row[0])).toEqual([
      'No.',
      'D-007',
      'D-019',
      'D-018',
      'D-020',
    ]);
    expect(done.keys).toBe(2);
  });

  it('adds the column of a sequence key field that is missing', () => {
    const t = table('| Title |\n| --- |\n| A |');
    expect(grid(completeRecordTable(t, decision, { generateKey: counter() }).table)).toEqual([
      ['No.', 'Title'],
      ['D-001', 'A'],
    ]);
  });

  it('leaves a key field without a sequence to the person', () => {
    const t = table('| Name |\n| --- |\n|  |');
    const done = completeRecordTable(t, region, { generateKey: counter() });
    expect(done.keys).toBe(0);
    expect(grid(done.table)).toEqual([['Name'], ['']]);
  });
});

describe('completeRecordTables', () => {
  it('completes the typed tables of a document, also in a list, and leaves other tables', () => {
    const document = parse(
      '<!-- keimeno: #rk7c2m9x4a type="risk" -->\n| title |\n| --- |\n| A |\n\n- Item\n\n  <!-- keimeno: #rk7c2m9x4b type="risk" -->\n  | Risk |\n  | --- |\n  | B |\n\n<!-- keimeno: #rk7c2m9x4c type="nothing" -->\n| title |\n| --- |\n| C |\n\n<!-- keimeno: #rk7c2m9x4d -->\n| title |\n| --- |\n| D |',
    );
    const done = completeRecordTables(document, [risk], { generateKey: counter() });
    expect(done.keys).toBe(2);
    const text = serializeDocument(done.document);
    expect(text).toContain('| Risk | key |\n| --- | --- |\n| A | k000000001 |');
    expect(text).toContain('  | Risk | key |\n  | --- | --- |\n  | B | k000000002 |');
    expect(text).toContain('type="nothing" -->\n| title |');
    expect(text).toContain('#rk7c2m9x4d -->\n| title |');
  });
});
