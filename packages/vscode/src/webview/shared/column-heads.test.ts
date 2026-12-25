// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { nextSort, type ColumnSort } from './column-heads.js';

const up = (field: string): ColumnSort => ({ field, descending: false });
const down = (field: string): ColumnSort => ({ field, descending: true });

describe('nextSort', () => {
  it('goes from ascending to descending to none with clicks', () => {
    expect(nextSort([], 'a', false)).toEqual([up('a')]);
    expect(nextSort([up('a')], 'a', false)).toEqual([down('a')]);
    expect(nextSort([down('a')], 'a', false)).toEqual([]);
  });

  it('starts again with the field alone when there were more', () => {
    expect(nextSort([up('a'), up('b')], 'b', false)).toEqual([up('b')]);
    expect(nextSort([up('a')], 'b', false)).toEqual([up('b')]);
  });

  it('adds, turns and removes one field with Shift, and leaves the others', () => {
    expect(nextSort([up('a')], 'b', true)).toEqual([up('a'), up('b')]);
    expect(nextSort([up('a'), up('b')], 'a', true)).toEqual([down('a'), up('b')]);
    expect(nextSort([down('a'), up('b')], 'a', true)).toEqual([up('b')]);
  });
});
