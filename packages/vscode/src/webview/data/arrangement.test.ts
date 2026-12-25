import { describe, expect, it } from 'vitest';
import type { DataSetView, RecordFieldType } from '../../shared/data-protocol.js';
import { arranged, arrangementOf, AS_WRITTEN, filterOptions, filterText } from './arrangement.js';

const column = (name: string, type: RecordFieldType) => ({ name, label: name, type });
const LEVEL = { kind: 'choice', values: ['low', 'high'] } as const;
const SET: DataSetView = {
  name: 'risks',
  group: 'files',
  catalogued: true,
  source: 'risks.yaml',
  type: 'risk',
  typeFrom: 'catalogue',
  fields: [
    column('level', LEVEL),
    column('cost', { kind: 'number' }),
    column('done', { kind: 'yes-no' }),
    column('tags', { kind: 'list', of: LEVEL }),
  ],
  records: [
    { place: 1, values: { level: 'high', cost: '10', done: 'yes' }, problems: 0 },
    {
      place: 2,
      values: { level: 'low', cost: '9', tags: 'low, high' },
      lists: { tags: ['low', 'high'] },
      problems: 0,
    },
    { place: 3, values: { level: 'high', tags: 'high' }, lists: { tags: ['high'] }, problems: 0 },
  ],
  problems: [],
  views: [],
  referredBy: [],
};
const places = (by: Partial<typeof AS_WRITTEN>): number[] =>
  arranged(SET, { ...AS_WRITTEN, ...by }).map((record) => record.place);
const sort = (field: string, descending = false) => ({ field, descending });

describe('arranged', () => {
  it('sorts as a view does: choices in their order, numbers by value, none last', () => {
    expect(places({})).toEqual([1, 2, 3]);
    expect(places({ sort: [sort('level')] })).toEqual([2, 1, 3]);
    expect(places({ sort: [sort('cost')] })).toEqual([2, 1, 3]);
    expect(places({ sort: [sort('cost', true)] })).toEqual([1, 2, 3]);
    expect(places({ sort: [sort('level', true), sort('cost')] })).toEqual([1, 3, 2]);
    expect(places({ sort: [sort('tags')] })).toEqual([2, 3, 1]);
  });

  it('filters by any of the values, by none, by an item of a list, and by text', () => {
    expect(places({ filters: new Map([['level', { values: ['high'] }]]) })).toEqual([1, 3]);
    expect(places({ filters: new Map([['done', { values: [''] }]]) })).toEqual([2, 3]);
    expect(places({ filters: new Map([['tags', { values: ['low'] }]]) })).toEqual([2]);
    expect(places({ filters: new Map([['cost', { contains: '1' }]]) })).toEqual([1]);
  });
});

describe('arrangementOf', () => {
  it('leaves out the fields that the set no longer has', () => {
    const by = {
      sort: [sort('gone'), sort('cost')],
      filters: new Map([['gone', { contains: 'x' }]]),
    };
    expect(arrangementOf(SET, by)).toEqual({ sort: [sort('cost')], filters: new Map() });
  });
});

describe('filterOptions', () => {
  it('offers the values with their counts, and a text for other fields', () => {
    const options = (index: number) => {
      const field = SET.fields[index];
      return field === undefined ? undefined : filterOptions(SET, field)?.map((each) => each.text);
    };
    expect(options(0)).toEqual(['low (1)', 'high (2)']);
    expect(options(1)).toBeUndefined();
    expect(options(2)).toEqual(['yes (1)', 'no (0)', 'No value (2)']);
    expect(options(3)).toEqual(['low (1)', 'high (2)', 'No value (1)']);
  });
});

describe('filterText', () => {
  it('says what a filter keeps', () => {
    expect(filterText({ values: ['open', ''] })).toBe('open, No value');
    expect(filterText({ contains: 'x' })).toBe('contains "x"');
  });
});
