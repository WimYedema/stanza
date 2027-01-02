import { describe, expect, it } from 'vitest';
import type { Document, RecordType } from '@stanza/core';
import { parseDocument } from '@stanza/format';
import { rowKeysOf, sameRowKeys } from './row-keys.js';

const types: readonly RecordType[] = [
  {
    name: 'tank',
    label: 'Tank',
    key: 'number',
    fields: [
      { name: 'number', label: 'No.', type: { kind: 'text' }, required: true },
      { name: 'name', label: 'Name', type: { kind: 'text' }, required: true },
    ],
  },
];

function documentOf(...tables: string[]): Document {
  const parsed = parseDocument(
    ['---', 'keimeno-format: 1', '---', '', ...tables.flatMap((table) => [table, ''])].join('\n'),
  );
  return parsed.document;
}

const table = (id: string, ...keys: string[]): string =>
  [
    `<!-- keimeno: #${id} type="tank" -->`,
    '| No. | Name |',
    '| --- | --- |',
    ...keys.map((key) => `| ${key} | A tank |`),
  ].join('\n');

describe('rowKeysOf (ADR 0135)', () => {
  it('gives each key of a row the target of a reference to the row', () => {
    expect([...rowKeysOf(documentOf(table('aaaaaaaaaa', 'TB1', 'TB2')), types)]).toEqual([
      ['TB1', 'aaaaaaaaaa/TB1'],
      ['TB2', 'aaaaaaaaaa/TB2'],
    ]);
  });

  it('leaves out a key that two tables both have', () => {
    const keys = rowKeysOf(
      documentOf(table('aaaaaaaaaa', 'TB1', 'TB2'), table('bbbbbbbbbb', 'TB2')),
      types,
    );
    expect([...keys.keys()]).toEqual(['TB1']);
  });

  it('says whether two sets of keys are the same', () => {
    const a = new Map([['TB1', 'aaaaaaaaaa/TB1']]);
    expect(sameRowKeys(a, new Map(a))).toBe(true);
    expect(sameRowKeys(a, new Map([['TB1', 'bbbbbbbbbb/TB1']]))).toBe(false);
    expect(sameRowKeys(a, new Map())).toBe(false);
  });
});
