import { describe, expect, it } from 'vitest';
import { checkRecordSet, type CheckedSet } from './data-sets.js';
import type { RecordType } from './record-types.js';
import type { RawValue } from './record-values.js';
import { DEFAULT_VALUE_FORMATS } from './value-formats.js';
import {
  checkView,
  compareCodePoints,
  drawView,
  plainDataSet,
  readView,
  referenceTexts,
  viewDataFromPlain,
  heldRecords,
  viewRecords,
  type ViewDefinition,
} from './views.js';

const RISK: RecordType = {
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
    { name: 'cost', label: 'Cost', type: { kind: 'number' }, required: false },
    { name: 'due', label: 'Due', type: { kind: 'date', month: true }, required: false },
    { name: 'insured', label: 'Insured', type: { kind: 'yes-no' }, required: false },
    { name: 'mitigation', label: 'Mitigation', type: { kind: 'rich-text' }, required: false },
    {
      name: 'status',
      label: 'Status',
      type: { kind: 'choice', values: ['open', 'mitigated', 'accepted'] },
      required: true,
    },
  ],
};

function set(name: string, type: RecordType, rows: Record<string, RawValue>[]): CheckedSet {
  return checkRecordSet({
    name,
    type,
    writesKeys: false,
    records: rows.map((row) => ({ values: new Map(Object.entries(row)) })),
  }).set;
}

const RISKS = set('risks', RISK, [
  { title: 'flood', likelihood: 'low', cost: '1200.5', status: 'open', insured: 'yes' },
  { title: 'Fire', likelihood: 'high', cost: '300', status: 'mitigated', due: '2027-01' },
  { title: 'éclair', likelihood: 'high', status: 'open', mitigation: 'Keep **cool**.' },
  { title: 'Drought', status: 'open', cost: '50', due: '2026-12-31' },
  { title: 'Apathy', likelihood: 'medium', status: 'accepted' },
]);

const view = (body: unknown): ViewDefinition => {
  const read = readView(body);
  expect(read.diagnostics).toEqual([]);
  if (read.view === undefined) throw new Error('no view');
  return read.view;
};

const codes = (diagnostics: readonly { code: string; path?: string }[]) =>
  diagnostics.map((d) => `${d.code}${d.path !== undefined ? ` @${d.path}` : ''}`);

const grid = (definition: ViewDefinition, of = RISKS) => {
  const { table } = drawView(definition, of);
  return [table.header, ...table.rows.map((row) => row.cells.map((cell) => cell.text))];
};

describe('reading a view (ADR 0111)', () => {
  it('reads every property, with grid as the default layout', () => {
    expect(
      view({
        data: 'risks',
        fields: ['title', 'likelihood'],
        filter: { status: 'open', likelihood: ['low', 'high'] },
        sort: ['-likelihood', 'title'],
      }),
    ).toEqual({
      data: 'risks',
      layout: 'grid',
      fields: ['title', 'likelihood'],
      filter: [
        { field: 'status', values: ['open'] },
        { field: 'likelihood', values: ['low', 'high'] },
      ],
      sort: [
        { field: 'likelihood', descending: true },
        { field: 'title', descending: false },
      ],
    });
    expect(view({ data: 'risks', layout: 'key-value', key: 42 })).toMatchObject({
      layout: 'key-value',
      key: '42',
    });
  });

  it('reads written: false, keeps nothing for true, and reports any other value (ADR 0150)', () => {
    expect(view({ data: 'risks', written: false })).toMatchObject({ written: false });
    expect(view({ data: 'risks', written: true })).not.toHaveProperty('written');
    expect(codes(readView({ data: 'risks', written: 'no' }).diagnostics)).toEqual([
      'invalid-view @written',
    ]);
  });

  it('reports what is not a view as invalid-view, and leaves it out', () => {
    expect(codes(readView(null).diagnostics)).toEqual(['invalid-view']);
    expect(readView('risks').view).toBeUndefined();
    const read = readView({
      data: 'risks',
      layout: 'table',
      fields: 'title',
      sort: [],
      filter: { status: { is: 'open' } },
      key: 'R-1',
      colour: 'red',
    });
    expect(codes(read.diagnostics)).toEqual([
      'invalid-view @colour',
      'invalid-view @layout',
      'invalid-view @fields',
      'invalid-view @sort',
      'invalid-view @filter.status',
      'invalid-view @key',
    ]);
    expect(read.view).toEqual({ data: 'risks', layout: 'grid', filter: [], sort: [] });
    expect(codes(readView({ fields: ['title'] }).diagnostics)).toEqual(['invalid-view @data']);
    expect(codes(readView({ data: 'risks', fields: ['a', 'a'] }).diagnostics)).toEqual([
      'invalid-view @fields[1]',
    ]);
  });
});

describe('checking a view against the catalogue', () => {
  const context = { sets: new Map([['risks', RISKS]]) };

  it('accepts a view of known fields and allowed values', () => {
    const definition = view({
      data: 'risks',
      fields: ['key', 'title'],
      filter: { status: 'open', insured: true },
      sort: ['due'],
    });
    expect(checkView(definition, context)).toEqual([]);
  });

  it('reports an unknown set, unknown fields and filters that cannot be', () => {
    expect(codes(checkView(view({ data: 'risk' }), context))).toEqual(['unknown-set @data']);
    expect(
      codes(
        checkView(
          view({
            data: 'risks',
            fields: ['title', 'owner'],
            filter: { colour: 'red', cost: '300', status: ['open', 'closed'], insured: 'maybe' },
            sort: ['-owner'],
          }),
          context,
        ),
      ),
    ).toEqual([
      'unknown-view-field @fields[1]',
      'unknown-view-field @sort[0]',
      'unknown-view-field @filter.colour',
      'filter-field-type @filter.cost',
      'filter-field-type @filter.status',
      'filter-field-type @filter.insured',
    ]);
  });

  it('warns when the set has errors of its own', () => {
    expect(
      codes(checkView(view({ data: 'risks' }), { ...context, invalidSets: new Set(['risks']) })),
    ).toEqual(['view-of-invalid-set @data']);
  });
});

describe('the table a view draws', () => {
  it('shows all the fields of the type in order, values formatted', () => {
    const { table } = drawView(view({ data: 'risks' }), RISKS, {
      formats: { ...DEFAULT_VALUE_FORMATS, number: { decimal: ',', group: '.' }, date: 'D-M-YYYY' },
    });
    expect(table.header).toEqual([
      'Risk',
      'Likelihood',
      'Cost',
      'Due',
      'Insured',
      'Mitigation',
      'Status',
    ]);
    expect(table.rows.map((row) => row.cells.map((cell) => cell.text))[0]).toEqual([
      'flood',
      'low',
      '1.200,5',
      '',
      'yes',
      '',
      'open',
    ]);
    expect(table.rows[1]?.cells[3]?.text).toBe('1-2027');
    expect(table.rows[2]?.cells[5]).toEqual({ text: 'Keep **cool**.', rich: true });
    expect(table.rows[0]?.record?.place).toBe(1);
  });

  it('filters by choices, any of a list, all fields together', () => {
    expect(grid(view({ data: 'risks', fields: ['title'], filter: { status: 'open' } }))).toEqual([
      ['Risk'],
      ['flood'],
      ['éclair'],
      ['Drought'],
    ]);
    expect(
      grid(
        view({
          data: 'risks',
          fields: ['title'],
          filter: { status: 'open', likelihood: ['low', 'medium'] },
        }),
      ),
    ).toEqual([['Risk'], ['flood']]);
    expect(grid(view({ data: 'risks', fields: ['title'], filter: { insured: true } }))).toEqual([
      ['Risk'],
      ['flood'],
    ]);
  });

  it('sorts a choice by the order of its values, empty values last either way, stable', () => {
    const by = (sort: string[]) =>
      grid(view({ data: 'risks', fields: ['title'], sort }))
        .slice(1)
        .flat();
    expect(by(['likelihood'])).toEqual(['flood', 'Apathy', 'Fire', 'éclair', 'Drought']);
    expect(by(['-likelihood'])).toEqual(['Fire', 'éclair', 'Apathy', 'flood', 'Drought']);
    expect(by(['-likelihood', '-title'])).toEqual(['éclair', 'Fire', 'Apathy', 'flood', 'Drought']);
    expect(by(['cost'])).toEqual(['Drought', 'Fire', 'flood', 'éclair', 'Apathy']);
    expect(by(['due'])).toEqual(['Drought', 'Fire', 'flood', 'éclair', 'Apathy']);
    expect(by(['insured'])).toEqual(['flood', 'Fire', 'éclair', 'Drought', 'Apathy']);
  });

  it('sorts text by code points after case folding, the same on every machine', () => {
    const by = (sort: string[]) =>
      grid(view({ data: 'risks', fields: ['title'], sort }))
        .slice(1)
        .flat();
    expect(by(['title'])).toEqual(['Apathy', 'Drought', 'Fire', 'flood', 'éclair']);
    expect(compareCodePoints('straße'.toUpperCase().toLowerCase(), 'STRASSE'.toLowerCase())).toBe(
      0,
    );
    // A character outside the Basic Multilingual Plane sorts by its code point, not by halves.
    expect(compareCodePoints('\u{1F600}', '�')).toBeGreaterThan(0);
  });

  it('draws the header row alone when no record matches', () => {
    expect(grid(view({ data: 'risks', fields: ['title'], filter: { insured: 'no' } }))).toEqual([
      ['Risk'],
    ]);
  });

  it('draws one record as rows of label and value', () => {
    const keyed: RecordType = { ...RISK, key: 'title' };
    const risks = set('risks', keyed, [
      { title: 'flood', status: 'open' },
      { title: 'fire', status: 'open' },
    ]);
    const drawn = drawView(
      view({ data: 'risks', layout: 'key-value', key: 'fire', fields: ['title', 'status'] }),
      risks,
    );
    expect(drawn.diagnostics).toEqual([]);
    expect(drawn.table.header).toEqual([]);
    expect(drawn.table.record?.key).toBe('fire');
    expect(drawn.table.rows.map((row) => row.cells.map((cell) => cell.text))).toEqual([
      ['Risk', 'fire'],
      ['Status', 'open'],
    ]);
  });

  it('reports a key-value view that finds no record or more than one', () => {
    const draw = (body: Record<string, unknown>) =>
      drawView(view({ data: 'risks', layout: 'key-value', fields: ['title'], ...body }), RISKS);
    expect(codes(draw({ filter: { likelihood: 'medium' } }).diagnostics)).toEqual([]);
    expect(codes(draw({ filter: { status: 'open' } }).diagnostics)).toEqual([
      'key-value-records @filter',
    ]);
    const none = draw({ key: 'R-9' });
    expect(codes(none.diagnostics)).toEqual(['key-value-records @key']);
    expect(none.table.rows.map((row) => row.cells.map((cell) => cell.text))).toEqual([
      ['Risk', ''],
    ]);
  });

  it('shows a reference as the title of the record it names, or its key', () => {
    const ADR: RecordType = {
      name: 'adr',
      label: 'ADR',
      key: 'number',
      fields: [
        { name: 'number', label: 'Number', type: { kind: 'text' }, required: true },
        { name: 'title', label: 'Title', type: { kind: 'text' }, required: false, builtIn: true },
      ],
    };
    const ITEM: RecordType = {
      name: 'item',
      label: 'Item',
      fields: [
        { name: 'name', label: 'Name', type: { kind: 'text' }, required: true },
        {
          name: 'adrs',
          label: 'ADRs',
          type: { kind: 'list', of: { kind: 'reference', to: 'adr' } },
          required: false,
        },
      ],
    };
    const adrs = set('adrs', ADR, [{ number: '0108', title: 'Record types' }, { number: '0109' }]);
    const items = set('items', ITEM, [{ name: 'Views', adrs: ['0108', '0109'] }]);
    // The built-in title is shown only when a view names it.
    expect(grid(view({ data: 'adrs' }), adrs)[0]).toEqual(['Number']);
    const { table } = drawView(view({ data: 'items' }), items, {
      reference: referenceTexts([adrs, items]),
    });
    expect(table.rows[0]?.cells[1]?.text).toBe('Record types, 0109');
  });
});

describe('sets of data as plain values, for the editor (ADR 0111)', () => {
  it('draws the same table from a plain set as from the checked one, with the source of each record', () => {
    const plain = plainDataSet(RISKS, {
      catalogued: true,
      hasErrors: false,
      source: (record) => ({ path: 'risks.yaml', line: record.place * 2 }),
    });
    const copied = JSON.parse(JSON.stringify(plain)) as typeof plain;
    expect(copied).toEqual(plain);
    const data = viewDataFromPlain([copied]);
    const set = data.sets.get('risks');
    if (set === undefined) throw new Error('no set');
    const definition = view({ data: 'risks', filter: { status: 'open' }, sort: ['title'] });
    expect(grid(definition, set)).toEqual(grid(definition));
    const { table } = drawView(definition, set);
    expect(table.rows.map((row) => row.record && data.sourceOf(row.record))).toEqual([
      { path: 'risks.yaml', line: 8 },
      { path: 'risks.yaml', line: 2 },
      { path: 'risks.yaml', line: 6 },
    ]);
  });

  it('keeps a set out of the catalogue when it is not catalogued, and marks one with errors', () => {
    const plain = (catalogued: boolean, hasErrors: boolean) =>
      plainDataSet(RISKS, { catalogued, hasErrors, source: () => undefined });
    const data = viewDataFromPlain([plain(false, false)]);
    expect([...data.sets.keys()]).toEqual([]);
    const broken = viewDataFromPlain([plain(true, true)]);
    expect([...(broken.invalidSets ?? [])]).toEqual(['risks']);
    expect(codes(checkView(view({ data: 'risks' }), broken))).toEqual([
      'view-of-invalid-set @data',
    ]);
  });
});

describe('the groups of a view (ADR 0184)', () => {
  const grouped = (body: Record<string, unknown>) =>
    drawView(view({ data: 'risks', fields: ['title'], ...body }), RISKS).table;
  const headings = (body: Record<string, unknown>) =>
    grouped(body).group?.groups.map((group) => `${group.heading} ${String(group.rows)}`);
  const titles = (body: Record<string, unknown>) =>
    grouped(body).rows.map((row) => row.cells[0]?.text);

  it('reads the short form as rows, and by and as', () => {
    expect(view({ data: 'risks', group: 'status' }).group).toEqual({
      field: 'status',
      descending: false,
      as: 'rows',
    });
    expect(view({ data: 'risks', group: { by: '-status', as: 'cells' } }).group).toEqual({
      field: 'status',
      descending: true,
      as: 'cells',
    });
  });

  it('reports what is no group, and a group of a key-value view', () => {
    const read = (group: unknown, more = {}) =>
      codes(readView({ data: 'risks', group, ...more }).diagnostics);
    expect(read(['status'])).toEqual(['invalid-view @group']);
    expect(read({ as: 'rows' })).toEqual(['invalid-view @group']);
    expect(read('-')).toEqual(['invalid-view @group']);
    expect(read({ by: 'status', as: 'columns' })).toEqual(['invalid-view @group.as']);
    expect(read({ by: 'status', sort: 'cost' })).toEqual(['invalid-view @group.sort']);
    expect(read('status', { layout: 'key-value' })).toEqual(['invalid-view @group']);
  });

  it('checks that the field exists, has one plain value, and is not the only one shown', () => {
    const context = { sets: new Map([['risks', RISKS]]) };
    const check = (body: Record<string, unknown>) =>
      codes(checkView(view({ data: 'risks', ...body }), context));
    expect(check({ group: 'status' })).toEqual([]);
    expect(check({ group: 'colour' })).toEqual(['unknown-view-field @group']);
    expect(check({ group: 'mitigation' })).toEqual(['group-field-type @group']);
    expect(check({ group: 'status', fields: ['status'] })).toEqual(['invalid-view @fields']);
  });

  it('has the groups in the order of the field, the rows in the order of the sort', () => {
    const body = { group: 'likelihood', sort: ['title'] };
    expect(headings(body)).toEqual(['low 1', 'medium 1', 'high 2', 'None 1']);
    expect(titles(body)).toEqual(['flood', 'Apathy', 'Fire', '\u00e9clair', 'Drought']);
  });

  it('turns the groups round, with those without a value still last', () => {
    expect(headings({ group: '-likelihood' })).toEqual(['high 2', 'medium 1', 'low 1', 'None 1']);
    expect(headings({ group: 'cost' })).toEqual(['50 1', '300 1', '1200.5 1', 'None 2']);
  });

  it('names the field of a yes-no value, and writes values as the stylesheet says', () => {
    const { group } = drawView(view({ data: 'risks', group: 'insured' }), RISKS, {
      formats: { ...DEFAULT_VALUE_FORMATS, yesNo: ['ja', 'nee'], none: 'Onbekend' },
    }).table;
    expect(group?.groups.map(({ heading, cell }) => [heading, cell.text])).toEqual([
      ['Insured: ja', 'ja'],
      ['Insured: Onbekend', 'Onbekend'],
    ]);
  });

  it('does not show the field a second time, and keeps texts that differ in case apart', () => {
    const table = grouped({ fields: ['title', 'status', 'cost'], group: 'status' });
    expect(table.header).toEqual(['Risk', 'Cost']);
    expect(table.group?.label).toBe('Status');
    const both = set('risks', RISK, [
      { title: 'a', status: 'open', cost: '1' },
      { title: 'A', status: 'open' },
      { title: 'a', status: 'accepted' },
    ]);
    const { group } = drawView(view({ data: 'risks', group: 'title' }), both).table;
    expect(group?.groups.map(({ heading, rows }) => [heading, rows])).toEqual([
      ['A', 1],
      ['a', 2],
    ]);
  });

  it('gives the records in the order they are drawn', () => {
    const definition = view({ data: 'risks', group: 'status', sort: ['title'] });
    expect(viewRecords(definition, RISKS)).toEqual(
      drawView(definition, RISKS).table.rows.map((row) => row.record),
    );
  });
});

describe('numbers with units in a view (ADR 0188)', () => {
  const PART: RecordType = {
    name: 'part',
    label: 'Part',
    fields: [
      { name: 'name', label: 'Name', type: { kind: 'text' }, required: true },
      { name: 'mass', label: 'Mass', type: { kind: 'number', unit: 'kg' }, required: false },
    ],
  };
  const PARTS = set('parts', PART, [
    { name: 'A', mass: '12.5' },
    { name: 'B', mass: '3' },
    { name: 'C' },
  ]);
  const drawn = (body: unknown, unit: 'header' | 'value' = 'header') =>
    drawView(view(body), PARTS, { formats: { ...DEFAULT_VALUE_FORMATS, unit } }).table;

  it('puts the unit in the header, and the decimal marks in line', () => {
    const table = drawn({ data: 'parts' });
    expect(table.header).toEqual(['Name', 'Mass (kg)']);
    expect(table.align).toEqual(['default', 'right']);
    expect(table.rows.map((row) => row.cells[1])).toEqual([
      { text: '12.5', drawn: '12.5\uFEFF', rich: false },
      { text: '3', drawn: '3\u2008\u2007\uFEFF', rich: false },
      { text: '', rich: false },
    ]);
  });

  it('puts the unit after each value, behind the padding', () => {
    const table = drawn({ data: 'parts' }, 'value');
    expect(table.header).toEqual(['Name', 'Mass']);
    expect(table.rows[1]?.cells[1]).toEqual({
      text: '3\u00A0kg',
      drawn: '3\u2008\u2007\uFEFF\u00A0kg',
      rich: false,
    });
  });

  it('has the unit after the value where there is no column', () => {
    const table = drawn({ data: 'parts', layout: 'key-value', key: '1' });
    expect(table.align).toBeUndefined();
    expect(table.rows.map((row) => row.cells.map((cell) => cell.drawn ?? cell.text))).toEqual([
      ['Name', 'A'],
      ['Mass', '12.5\u00A0kg'],
    ]);
    const grouped = drawn({ data: 'parts', fields: ['name'], group: 'mass' });
    expect(grouped.group?.groups.map((group) => group.heading)).toEqual([
      '3\u00A0kg',
      '12.5\u00A0kg',
      'None',
    ]);
  });
});

describe('the rows of an unlocked view (ADR 0191)', () => {
  const definition = view({ data: 'risks', fields: ['title'], filter: { status: 'open' } });
  const named = (at: number): { key?: string; place: number } => {
    const key = RISKS.records[at - 1]?.key;
    return { ...(key !== undefined ? { key } : {}), place: at };
  };

  it('stay in the order they had, whatever the filter says, and new ones come after them', () => {
    const drawn = viewRecords(definition, RISKS);
    const other = RISKS.records.find((each) => !drawn.includes(each));
    const last = drawn.at(-1);
    if (other === undefined || last === undefined) throw new Error('Too few records.');
    const held = [named(last.place), named(other.place)];
    const records = heldRecords(definition, RISKS, held);
    expect(records.slice(0, 2)).toEqual([last, other]);
    expect(records).toHaveLength(drawn.length + 1);
    expect(drawView(definition, RISKS, { held }).table.rows.map((row) => row.record)).toEqual(
      records,
    );
  });

  it('are gone when their record is', () => {
    const held = [
      { key: 'gone', place: 1 },
      { key: 'gone', place: 99 },
    ];
    expect(heldRecords(definition, RISKS, held)).toEqual(viewRecords(definition, RISKS));
  });

  it('keep the one record of a key-value view', () => {
    const one = view({ data: 'risks', layout: 'key-value', filter: { status: 'nothing' } });
    const { table, diagnostics } = drawView(one, RISKS, { held: [named(1)] });
    expect(table.record).toBe(RISKS.records[0]);
    expect(diagnostics).toEqual([]);
  });
});
