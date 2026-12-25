import { describe, expect, it } from 'vitest';
import { plainCell, type NodeId, type RecordType, type Table, type TableCell } from '@stanza/core';
import { cellText } from './records.js';
import {
  guessColumnType,
  nameOf,
  planTableData,
  recordTypeOfHeaders,
  setNameOf,
  withTableData,
  withoutTableData,
} from './table-data.js';

/** A table becomes data from its columns (ADR 0145). */

const cell = (text: string): TableCell =>
  plainCell(text === '' ? [] : [{ type: 'text', text, marks: [] }]);
const table = (header: readonly string[], ...rows: readonly (readonly string[])[]): Table => ({
  type: 'table',
  id: 'tb00000001' as NodeId,
  header: header.map(cell),
  rows: rows.map((row) => row.map(cell)),
});
const column = (...values: readonly string[]): TableCell[] => values.map(cell);
const TAKEN = new Set<string>(['risk']);

describe('guessColumnType', () => {
  it('takes the kind every value has', () => {
    expect(guessColumnType(column('3', '12', '-4.5'))).toEqual({ kind: 'number' });
    expect(guessColumnType(column('2026-01-02', '', '2026-03-04'))).toEqual({
      kind: 'date',
      month: false,
    });
    expect(guessColumnType(column('2026-01', '2026-02'))).toEqual({ kind: 'date', month: true });
    expect(guessColumnType(column('yes', 'no', 'yes'))).toEqual({ kind: 'yes-no' });
  });

  it('takes the unit that every value has when it is asked for (ADR 0188)', () => {
    const cells = column('12.5 kg', '3 kg', '', '3 kg', '3 kg');
    expect(guessColumnType(cells, { units: true })).toEqual({ kind: 'number', unit: 'kg' });
    expect(guessColumnType(column('12.5 kg', '3 g'), { units: true })).toEqual({ kind: 'text' });
    expect(guessColumnType(column('12.5 kg', '3 kg'))).toEqual({ kind: 'text' });
  });

  it('guesses a choice with four rows or more, at most half as many values, and at most twelve', () => {
    expect(guessColumnType(column('open', 'closed', 'open', 'open'))).toEqual({
      kind: 'choice',
      values: ['open', 'closed'],
    });
    // Three rows are too few to tell.
    expect(guessColumnType(column('open', 'closed', 'open'))).toEqual({ kind: 'text' });
    // Three values in four rows are more than half.
    expect(guessColumnType(column('a', 'b', 'c', 'a'))).toEqual({ kind: 'text' });
    const many = Array.from({ length: 40 }, (_, index) => `v${String(index % 13)}`);
    expect(guessColumnType(column(...many))).toEqual({ kind: 'text' });
  });

  it('guesses a list when every value has a comma, and text with paragraphs for a rich cell', () => {
    expect(guessColumnType(column('a, b', 'c, d'))).toEqual({ kind: 'list', of: { kind: 'text' } });
    const rich: TableCell = {
      blocks: [
        { type: 'paragraph', content: [{ type: 'text', text: 'One.', marks: [] }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Two.', marks: [] }] },
      ],
    };
    expect(guessColumnType([cell('x'), rich])).toEqual({ kind: 'rich-text' });
    expect(guessColumnType(column('', ''))).toEqual({ kind: 'text' });
  });
});

describe('planTableData', () => {
  it('names the type after the heading above, a field per column, and the first column as the key', () => {
    const plan = planTableData(
      table(['ID', 'Name', 'Status'], ['R-1', 'Fire', 'open'], ['R-2', 'Flood', 'closed']),
      { heading: 'Risks of the site', taken: TAKEN },
    );
    expect(plan).toEqual({
      name: 'risks-of-the-site',
      label: 'Risks of the site',
      key: 'id',
      fields: [
        { name: 'id', label: 'ID', type: { kind: 'text' }, required: true },
        { name: 'name', label: 'Name', type: { kind: 'text' }, required: false },
        { name: 'status', label: 'Status', type: { kind: 'text' }, required: false },
      ],
    });
  });

  it('prefers the caption, makes names unique, and has no key when the first column cannot be one', () => {
    const source = table(['Risk', 'Risk', 'Key'], ['Fire', '1', 'a'], ['Fire', '2', 'b']);
    const plan = planTableData(
      { ...source, caption: [{ type: 'text', text: 'Risk', marks: [] }] },
      { heading: 'Ignored', taken: TAKEN },
    );
    if ('refused' in plan) throw new Error(plan.refused);
    expect(plan.name).toBe('risk-2');
    expect(plan.key).toBeUndefined();
    // `key` is Stanza's own key (ADR 0108): no field takes the name.
    expect(plan.fields.map((field) => field.name)).toEqual(['risk', 'risk-2', 'key-2']);
    expect(plan.fields[1]?.type).toEqual({ kind: 'number' });
  });

  it('gives the column the author chose the type chosen', () => {
    const plan = planTableData(
      table(['Name', 'Owner'], ['Fire', 'ann'], ['Flood', 'bo']),
      { taken: TAKEN },
      { column: 1, type: { kind: 'reference', to: 'person' }, required: true },
    );
    if ('refused' in plan) throw new Error(plan.refused);
    expect(plan.name).toBe('table');
    expect(plan.fields[1]).toEqual({
      name: 'owner',
      label: 'Owner',
      type: { kind: 'reference', to: 'person' },
      required: true,
    });
  });

  it('refuses a table that is data already, or has no header or no rows', () => {
    const plain = table(['A'], ['1']);
    expect(planTableData({ ...plain, recordType: 'risk' }, { taken: TAKEN })).toHaveProperty(
      'refused',
    );
    expect(planTableData({ ...plain, header: [] }, { taken: TAKEN })).toHaveProperty('refused');
    expect(planTableData({ ...plain, rows: [] }, { taken: TAKEN })).toHaveProperty('refused');
  });
});

describe('nameOf', () => {
  it('writes lowercase words joined by hyphens, starting with a letter', () => {
    expect(nameOf('Café & Co. (2026)')).toBe('cafe-co-2026');
    expect(nameOf('2026 plan')).toBe('n-2026-plan');
    expect(nameOf('—')).toBe('');
  });
});

describe('withTableData and withoutTableData', () => {
  const text = (cell: TableCell | undefined): string => (cell === undefined ? '' : cellText(cell));
  const plain: Table = {
    type: 'table',
    header: [cell('Name'), cell('Status')],
    rows: [
      [cell('Fire'), cell('open')],
      [cell('Flood'), cell('closed')],
    ],
    widths: [3, 1],
  };

  it('gives a type with a key field only the type', () => {
    expect(withTableData(plain, 'risks')).toEqual({ ...plain, recordType: 'risks' });
  });

  it('takes the unit of a field out of its values (ADR 0188)', () => {
    const table: Table = {
      type: 'table',
      header: [cell('Part'), cell('Mass')],
      rows: [
        [cell('A 3 kg'), cell('12.5 kg')],
        [cell('B'), cell('3 g')],
      ],
    };
    const fields = [
      { name: 'part', label: 'Part', type: { kind: 'text' } },
      { name: 'mass', label: 'Mass', type: { kind: 'number', unit: 'kg' } },
    ] as const;
    expect(
      withTableData(table, 'parts', undefined, fields).rows.map((row) => row.map(text)),
    ).toEqual([
      ['A 3 kg', '12.5'],
      ['B', '3 g'],
    ]);
  });

  it("gives each row of a type without a key field a key of Stanza's own, at the end", () => {
    const keys = ['k1', 'k2'];
    const typed = withTableData(plain, 'risks', () => keys.shift() ?? 'none');
    expect(typed.recordType).toBe('risks');
    expect(typed.header.map(text)).toEqual(['Name', 'Status', 'key']);
    expect(typed.rows.map((row) => row.map(text))).toEqual([
      ['Fire', 'open', 'k1'],
      ['Flood', 'closed', 'k2'],
    ]);
    expect(typed.widths).toEqual([3, 1, 1]);
    expect(withoutTableData(typed, true)).toEqual(plain);
    // A key column the table had before is not taken away.
    expect(withoutTableData(typed, false).header).toHaveLength(3);
  });
});

describe('a record type that exists (ADR 0145)', () => {
  const field = (name: string, label: string): RecordType['fields'][number] => ({
    name,
    label,
    type: { kind: 'text' },
    required: false,
  });
  const RISK: RecordType = {
    name: 'risk',
    label: 'Risk',
    fields: [field('title', 'Risk'), field('status', 'Status'), field('owner', 'Owner')],
  };
  const OTHER: RecordType = { name: 'other', label: 'Other', fields: [field('title', 'Risk')] };

  it('is the first type whose fields the headers name, by label or name', () => {
    expect(recordTypeOfHeaders(table(['Risk', 'Status'], ['Fire', 'open']), [OTHER, RISK])).toBe(
      RISK,
    );
    expect(recordTypeOfHeaders(table(['owner', 'Risk'], ['Ann', 'Fire']), [RISK])).toBe(RISK);
  });

  it('is none when a header names no field, or two headers the same one', () => {
    expect(recordTypeOfHeaders(table(['Risk', 'Cost'], ['Fire', '3']), [RISK])).toBeUndefined();
    expect(recordTypeOfHeaders(table(['Risk', 'title'], ['Fire', 'x']), [RISK])).toBeUndefined();
    expect(recordTypeOfHeaders(table([]), [RISK])).toBeUndefined();
  });

  it('names the set after the type, with a number when a set has the name', () => {
    expect(setNameOf('risk', new Set())).toBe('risk');
    expect(setNameOf('risk', new Set(['risk']))).toBe('risk-2');
  });
});
