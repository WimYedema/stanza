import { describe, expect, it } from 'vitest';
import {
  checkRecordSet,
  checkReferences,
  parseDataSource,
  validateCatalogue,
  type DataRecord,
  type RecordSet,
} from './data-sets.js';
import type { NodeId } from './ids.js';
import type { RecordType } from './record-types.js';
import type { RawValue } from './record-values.js';

const risk: RecordType = {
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
  ],
};

const region: RecordType = {
  name: 'region',
  label: 'Region',
  key: 'name',
  fields: [{ name: 'name', label: 'Name', type: { kind: 'text' }, required: true }],
};

const action: RecordType = {
  name: 'action',
  label: 'Action',
  key: 'number',
  fields: [
    { name: 'number', label: 'Number', type: { kind: 'text' }, required: true, sequence: 'A-0' },
    { name: 'risk', label: 'Risk', type: { kind: 'reference', to: 'risk' }, required: false },
    {
      name: 'regions',
      label: 'Regions',
      type: { kind: 'list', of: { kind: 'reference', to: 'region' } },
      required: false,
    },
  ],
};

const rec = (values: Record<string, RawValue>, extra: Partial<DataRecord> = {}): DataRecord => ({
  values: new Map(Object.entries(values)),
  ...extra,
});

const set = (
  name: string,
  type: RecordType,
  records: DataRecord[],
  writesKeys = true,
): RecordSet => ({ name, type, records, writesKeys });

const codes = (s: RecordSet) =>
  checkRecordSet(s).diagnostics.map((d) => [d.severity, d.code, d.path]);

describe('parseDataSource', () => {
  it('reads a file and a table of a document', () => {
    expect(parseDataSource('data/regions.csv')).toEqual({ kind: 'file', path: 'data/regions.csv' });
    expect(parseDataSource('documents/risks.stanza.md#rk7c2m9x4a')).toEqual({
      kind: 'table',
      document: 'documents/risks.stanza.md',
      id: 'rk7c2m9x4a',
    });
  });

  it('refuses paths out of the project and IDs that are no IDs', () => {
    expect(parseDataSource('../x.csv')).toBeUndefined();
    expect(parseDataSource('/x.csv')).toBeUndefined();
    expect(parseDataSource('a.stanza.md#table-1')).toBeUndefined();
    expect(parseDataSource('')).toBeUndefined();
  });
});

describe('validateCatalogue', () => {
  const check = (...entries: Parameters<typeof validateCatalogue>[0]) =>
    validateCatalogue(entries, [risk, region]).map((d) => [d.code, d.path]);

  it('takes the record sections of document types, of one record type (ADR 0118)', () => {
    const types = [
      { name: 'risks-a', records: { type: 'risk' } },
      { name: 'risks-b', records: { type: 'risk' } },
      { name: 'regions', records: { type: 'region' } },
      { name: 'plain' },
    ];
    const sections = (...names: string[]) =>
      validateCatalogue([{ name: 'set', sections: names }], [risk, region], types).map((d) => [
        d.code,
        d.path,
      ]);
    expect(sections('risks-a', 'risks-b')).toEqual([]);
    expect(sections('risks-a', 'regions')).toEqual([['invalid-data-set', 'data.set.sections']]);
    expect(sections('plain', 'gone')).toEqual([
      ['invalid-data-set', 'data.set.sections'],
      ['unknown-document-type', 'data.set.sections'],
    ]);
  });

  it('accepts files with a type and tables without one', () => {
    expect(
      check(
        { name: 'risks', source: 'risks.stanza.md#rk7c2m9x4a' },
        { name: 'regions', source: 'data/regions.csv', type: 'region', read: { delimiter: ';' } },
      ),
    ).toEqual([]);
  });

  it('reports bad names, sources and types', () => {
    expect(
      check(
        { name: 'Risks', source: 'risks.stanza.md#rk7c2m9x4a' },
        { name: 'a', source: '../a.csv', type: 'region' },
        { name: 'b', source: 'b.csv', type: 'nothing' },
        { name: 'c', source: 'c.csv' },
        { name: 'd', source: 'd.stanza.md#rk7c2m9x4a', read: { decimal: ',' } },
      ),
    ).toEqual([
      ['invalid-data-set', 'data.Risks'],
      ['invalid-source', 'data.a.source'],
      ['unknown-record-type', 'data.b.type'],
      ['unknown-record-type', 'data.c'],
      ['invalid-data-set', 'data.d.read'],
    ]);
  });

  it('lets Stanza own a data file that is a list of records alone (ADR 0112)', () => {
    expect(
      check(
        { name: 'a', source: 'data/a.yaml', type: 'region', owned: true },
        { name: 'b', source: 'data/b.csv', type: 'region', owned: false, read: { decimal: ',' } },
        { name: 'c', source: 'c.stanza.md#rk7c2m9x4a', owned: true },
        { name: 'd', source: 'data/d.csv', type: 'region', owned: true, read: { delimiter: ';' } },
        { name: 'e', source: 'data/e.json', type: 'region', owned: true, records: 'items' },
      ),
    ).toEqual([
      ['invalid-data-set', 'data.c.owned'],
      ['invalid-data-set', 'data.d.owned'],
      ['invalid-data-set', 'data.e.owned'],
    ]);
  });
});

describe('checkRecordSet', () => {
  it('warns of a number with more decimals than its field has, and keeps it (ADR 0188)', () => {
    const PART: RecordType = {
      name: 'part',
      label: 'Part',
      fields: [
        { name: 'mass', label: 'Mass', type: { kind: 'number', decimals: 1 }, required: false },
      ],
    };
    const parts = set('parts', PART, [rec({ mass: '1.25' }), rec({ mass: '1' })], false);
    expect(codes(parts)).toEqual([['warning', 'too-many-decimals', 'parts.1.mass']]);
    expect(checkRecordSet(parts).set.records[0]?.values.get('mass')).toBe('1.25');
  });

  it('gives the values in canonical form and the keys', () => {
    const result = checkRecordSet(
      set('risks', risk, [rec({ title: ' Flood ', likelihood: 'low' }, { key: 'r7k2' })]),
    );
    expect(result.diagnostics).toEqual([]);
    const [first] = result.set.records;
    expect(first?.key).toBe('r7k2');
    expect(first?.byPlace).toBe(false);
    expect(Object.fromEntries(first?.values ?? [])).toEqual({ title: 'Flood', likelihood: 'low' });
  });

  it('reports unknown fields, missing fields and values that do not fit', () => {
    const id = 'rk7c2m9x4a' as NodeId;
    const result = checkRecordSet(
      set('risks', risk, [
        rec({ title: '', likelihood: 'Medium', colour: 'red' }, { key: 'a', line: 7, nodeId: id }),
      ]),
    );
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        severity: 'warning',
        code: 'unknown-field',
        path: 'risks.1.colour',
        line: 7,
        nodeId: id,
      }),
      expect.objectContaining({
        code: 'missing-field',
        message: 'Record 1 of "risks": Risk (title) is required.',
      }),
      expect.objectContaining({
        code: 'value-not-allowed',
        message: 'Record 1 of "risks": Likelihood "Medium" is not one of low, medium, high.',
      }),
    ]);
    expect(result.set.records[0]?.values.size).toBe(0);
  });

  it('needs a key of its own where Stanza writes the keys', () => {
    expect(codes(set('risks', risk, [rec({ title: 'A' })]))).toEqual([
      ['error', 'missing-key', 'risks.1'],
    ]);
  });

  it('knows records of a file of another tool by their place', () => {
    const result = checkRecordSet(
      set('risks', risk, [rec({ title: 'A' }), rec({ title: 'B' })], false),
    );
    expect(result.diagnostics).toEqual([]);
    expect(result.set.records.map((r) => [r.key, r.byPlace])).toEqual([
      ['1', true],
      ['2', true],
    ]);
  });

  it('takes the key field as the key, also in a file of another tool', () => {
    const result = checkRecordSet(
      set('regions', region, [rec({ name: 'Ashby' }), rec({ name: '' })], false),
    );
    expect(result.set.records.map((r) => [r.key, r.byPlace])).toEqual([
      ['Ashby', false],
      [undefined, false],
    ]);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['missing-key']);
  });

  it('reports a key twice', () => {
    expect(
      codes(
        set('risks', risk, [
          rec({ title: 'A' }, { key: 'r7k2' }),
          rec({ title: 'B' }, { key: 'q8p1' }),
          rec({ title: 'C' }, { key: 'r7k2' }),
        ]),
      ),
    ).toEqual([['error', 'duplicate-key', 'risks.3']]);
    expect(
      checkRecordSet(set('regions', region, [rec({ name: 'A' }), rec({ name: 'A' })]))
        .diagnostics[0]?.message,
    ).toBe('Record 2 of "regions" has the key "A" of record 1.');
  });
});

describe('checkReferences', () => {
  const sets = (...all: RecordSet[]) => all.map((s) => checkRecordSet(s).set);

  it('finds keys of any set of the referred type', () => {
    const checked = sets(
      set('risks', risk, [rec({ title: 'A' }, { key: 'r7k2' })]),
      set('regions', region, [rec({ name: 'Ashby' })], false),
      set('actions', action, [
        rec({ number: 'A-1', risk: 'r7k2', regions: ['Ashby'] }),
        rec({ number: 'A-2', risk: 'gone', regions: ['Ashby', 'Nowhere'] }),
      ]),
    );
    expect(checkReferences(checked).map((d) => [d.code, d.path, d.message])).toEqual([
      [
        'unknown-reference',
        'actions.2.risk',
        'Record 2 of "actions": Risk "gone" names no record of risk.',
      ],
      [
        'unknown-reference',
        'actions.2.regions',
        'Record 2 of "actions": Regions "Nowhere" names no record of region.',
      ],
    ]);
  });

  it('checks the references of one set only, when asked', () => {
    const checked = sets(
      set('risks', risk, [rec({ title: 'A' }, { key: 'r7k2' })]),
      set('actions', action, [rec({ number: 'A-1', risk: 'gone' })]),
      set('more', action, [rec({ number: 'A-2', risk: 'gone' })]),
    );
    expect(checkReferences(checked, checked[2]).map((d) => d.path)).toEqual(['more.1.risk']);
  });

  it('warns about a reference to a record known by its place', () => {
    const checked = sets(
      set('risks', risk, [rec({ title: 'A' }), rec({ title: 'B' })], false),
      set('actions', action, [rec({ number: 'A-1', risk: '2' })]),
    );
    expect(checkReferences(checked).map((d) => [d.severity, d.code])).toEqual([
      ['warning', 'reference-by-place'],
    ]);
  });
});
