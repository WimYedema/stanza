import { describe, expect, it } from 'vitest';
import { parseProject } from './project.js';

const base = 'stanza-format: 1\nstylesheet: s.yaml\n';

const codes = (source: string): string[] =>
  parseProject(base + source).diagnostics.map((d) => `${d.code}@${d.path ?? ''}`);

describe('record-types in stanza.yaml (ADR 0108)', () => {
  it('reads each type of field with its options, in order', () => {
    const result = parseProject(`${base}record-types:
  risk:
    label: 'Risk'
    fields:
      title: { label: 'Risk', type: text, required: true }
      likelihood: { type: choice, values: [low, medium, high] }
      notes: { type: rich-text }
      cost: { type: number }
      due: { type: date, month: true }
      done: { type: yes-no }
      owner: { type: reference, to: person }
      tags: { type: list, of: text }
      areas: { type: list, of: choice, values: [north, south] }
      helpers: { type: list, of: { type: reference, to: person } }
  person:
    key: name
    fields:
      name: { type: text, required: true }
  adr:
    key: number
    fields:
      number: { type: text, sequence: '0000', required: true }
`);
    expect(result.diagnostics).toEqual([]);
    const [risk, person, adr] = result.settings.recordTypes ?? [];
    expect(risk?.label).toBe('Risk');
    expect(risk?.fields.map((f) => [f.name, f.label, f.type, f.required])).toEqual([
      ['title', 'Risk', { kind: 'text' }, true],
      ['likelihood', 'Likelihood', { kind: 'choice', values: ['low', 'medium', 'high'] }, false],
      ['notes', 'Notes', { kind: 'rich-text' }, false],
      ['cost', 'Cost', { kind: 'number' }, false],
      ['due', 'Due', { kind: 'date', month: true }, false],
      ['done', 'Done', { kind: 'yes-no' }, false],
      ['owner', 'Owner', { kind: 'reference', to: 'person' }, false],
      ['tags', 'Tags', { kind: 'list', of: { kind: 'text' } }, false],
      [
        'areas',
        'Areas',
        { kind: 'list', of: { kind: 'choice', values: ['north', 'south'] } },
        false,
      ],
      ['helpers', 'Helpers', { kind: 'list', of: { kind: 'reference', to: 'person' } }, false],
    ]);
    expect(person).toEqual(
      expect.objectContaining({ name: 'person', label: 'Person', key: 'name' }),
    );
    expect(adr?.fields[0]?.sequence).toBe('0000');
  });

  it('reads the unit and the decimals of a number (ADR 0188)', () => {
    const read = (options: string) =>
      parseProject(`${base}record-types:\n  part:\n    fields:\n      mass: { ${options} }\n`);
    const good = read("type: number, unit: '%', decimals: 1");
    expect(good.diagnostics).toEqual([]);
    expect(good.settings.recordTypes?.[0]?.fields[0]?.type).toEqual({
      kind: 'number',
      unit: '%',
      decimals: 1,
    });
    const codes = (options: string) => read(options).diagnostics.map((d) => [d.code, d.path]);
    const at = 'record-types.part.fields.mass';
    expect(codes('type: number, decimals: two')).toEqual([['invalid-type', `${at}.decimals`]]);
    expect(codes('type: number, decimals: 1.5')).toEqual([
      ['invalid-record-type', `${at}.decimals`],
    ]);
    expect(codes("type: number, unit: '3 kg'")).toEqual([['invalid-record-type', `${at}.unit`]]);
    expect(codes('type: text, unit: kg')).toEqual([['unknown-property', `${at}.unit`]]);
    expect(codes('type: list, of: number, unit: kg')).toEqual([['unknown-property', `${at}.unit`]]);
  });

  it('reports what is written wrongly and keeps the rest', () => {
    expect(
      codes(`record-types:
  risk:
    colour: red
    fields:
      a: { type: string }
      b: { label: 'B' }
      c: { type: choice }
      d: { type: text, values: [x] }
      e: { type: reference }
      f: { type: list }
      g: { type: date, month: 'yes' }
      h: { type: text }
  empty: {}
`),
    ).toEqual([
      'unknown-property@record-types.risk.colour',
      'invalid-value@record-types.risk.fields.a.type',
      'missing-property@record-types.risk.fields.b',
      'missing-property@record-types.risk.fields.c.type',
      'unknown-property@record-types.risk.fields.d.values',
      'missing-property@record-types.risk.fields.e.type',
      'missing-property@record-types.risk.fields.f',
      'invalid-type@record-types.risk.fields.g.type.month',
      'missing-property@record-types.empty',
    ]);
  });

  it('checks the meaning once the types are read cleanly', () => {
    expect(
      codes(`record-types:
  action:
    key: number
    fields:
      risk: { type: reference, to: risk }
`),
    ).toEqual([
      'invalid-record-type@record-types.action.fields.risk',
      'invalid-record-type@record-types.action.key',
    ]);
  });
});

describe('data in stanza.yaml (ADR 0108)', () => {
  const types = `record-types:
  region:
    key: name
    fields:
      name: { type: text }
`;

  it('reads the sets of the catalogue in order', () => {
    const result = parseProject(`${base}${types}data:
  risks: { source: 'documents/risks.stanza.md#rk7c2m9x4a' }
  regions: { source: 'data/regions.csv', type: region, read: { delimiter: ';', decimal: ',' } }
  places: { source: 'data/places.yaml', type: region, owned: true }
`);
    expect(result.diagnostics).toEqual([]);
    expect(result.settings.data).toEqual([
      { name: 'risks', source: 'documents/risks.stanza.md#rk7c2m9x4a' },
      {
        name: 'regions',
        source: 'data/regions.csv',
        type: 'region',
        read: { delimiter: ';', decimal: ',' },
      },
      { name: 'places', source: 'data/places.yaml', type: 'region', owned: true },
    ]);
  });

  it('reports what is written wrongly', () => {
    expect(
      codes(`${types}data:
  a: { type: region }
  b: { source: 'b.csv', type: region, owned: 'yes' }
  c: { source: 'c.csv', type: region, read: { delimiter: ';;', decimal: ' ' } }
  d: { source: 'd.csv', type: region, read: { delimiter: ',', decimal: ',' } }
  e: 'e.csv'
`),
    ).toEqual([
      'missing-property@data.a',
      'invalid-type@data.b.owned',
      'invalid-value@data.c.read.delimiter',
      'invalid-value@data.c.read.decimal',
      'invalid-value@data.d.read',
      'invalid-type@data.e',
    ]);
  });

  it('checks the sources and types once they are read cleanly', () => {
    expect(
      codes(`${types}data:
  a: { source: '../a.csv', type: region }
  b: { source: 'b.csv', type: nothing }
`),
    ).toEqual(['invalid-source@data.a.source', 'unknown-record-type@data.b.type']);
  });
});
