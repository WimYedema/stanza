import type { NodeId, RecordType, Table } from '@stanza/core';
import { describe, expect, it } from 'vitest';
import { completeForm, formProblems, formRecord } from './forms.js';
import { parseDocument } from './parse.js';
import { serializeDocument } from './serialize.js';

const SUPPLIER: RecordType = {
  name: 'supplier',
  label: 'Supplier',
  fields: [
    { name: 'name', label: 'Name', type: { kind: 'text' }, required: true },
    { name: 'country', label: 'Country', type: { kind: 'text' }, required: false },
    { name: 'certified', label: 'Certified', type: { kind: 'yes-no' }, required: false },
    {
      name: 'products',
      label: 'Products',
      type: { kind: 'list', of: { kind: 'text' } },
      required: false,
    },
  ],
};

const FRONT = '---\nkeimeno-format: 1\ntitle: "T"\n---\n\n';

/** The form of a document with these rows, the first in the header row. */
function form(...rows: [string, string][]): Table {
  const [first, ...rest] = rows;
  const line = ([label, value]: [string, string]) => `| ${label} | ${value} |`;
  const text = [
    '<!-- keimeno: #k7m2q9x4zb form="supplier" -->',
    line(first ?? ['', '']),
    '| --- | --- |',
    ...rest.map(line),
  ].join('\n');
  const parsed = parseDocument(`${FRONT}${text}\n`);
  expect(parsed.diagnostics).toEqual([]);
  const [table] = parsed.document.blocks;
  if (table?.type !== 'table') throw new Error('no table');
  return table;
}

const COMPLETE: [string, string][] = [
  ['Name', 'Kestrel Metals'],
  ['Country', 'Nordland'],
  ['Certified', 'yes'],
  ['Products', 'sheet, rod'],
];

const codes = (table: Table) => formProblems(table, SUPPLIER).map((d) => d.code);

describe('a form (ADR 0113)', () => {
  it('is one record, a value per field, keyed by the ID of its block', () => {
    const record = formRecord(form(...COMPLETE), SUPPLIER);
    expect(Object.fromEntries(record.values)).toEqual({
      name: 'Kestrel Metals',
      country: 'Nordland',
      certified: 'yes',
      products: ['sheet', 'rod'],
    });
    expect(record.key).toBe('k7m2q9x4zb');
    expect(record.nodeId).toBe('k7m2q9x4zb' as NodeId);
  });

  it('takes its key from the key field of its type, when the type has one', () => {
    const keyed = { ...SUPPLIER, key: 'name' };
    expect(formRecord(form(...COMPLETE), keyed).key).toBeUndefined();
  });

  it('has nothing wrong when every field has its row, in order, with its label', () => {
    expect(codes(form(...COMPLETE))).toEqual([]);
    // An empty value is no value, and no problem of the form.
    expect(
      codes(form(['Name', 'K'], ['Country', ''], ['Certified', ''], ['Products', ''])),
    ).toEqual([]);
  });

  it('reports a row that names no field, a field without a row, the order and the labels', () => {
    const table = form(
      ['country', 'Nordland'],
      ['Name', 'Kestrel Metals'],
      ['Colour', 'blue'],
      ['Certified', 'yes'],
    );
    expect(formProblems(table, SUPPLIER).map((d) => [d.code, d.severity])).toEqual([
      ['form-label', 'warning'],
      ['form-row-unknown', 'error'],
      ['form-row-missing', 'error'],
      ['form-row-order', 'warning'],
    ]);
    expect(formProblems(table, SUPPLIER)[0]?.nodeId).toBe('k7m2q9x4zb');
  });

  it('is written by format with every row, in order and with its label', () => {
    const table = completeForm(
      form(['country', 'Nordland'], ['Name', 'Kestrel Metals'], ['Colour', 'blue']),
      SUPPLIER,
    );
    expect(codes(table).filter((code) => code !== 'form-row-unknown')).toEqual([]);
    expect(serializeDocument({ meta: { fields: { title: 'T' } }, blocks: [table] })).toContain(
      [
        '| Name | Kestrel Metals |',
        '| --- | --- |',
        '| Country | Nordland |',
        '| Certified |  |',
        '| Products |  |',
        '| Colour | blue |',
      ].join('\n'),
    );
  });
});
