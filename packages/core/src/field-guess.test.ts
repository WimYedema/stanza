import { describe, expect, it } from 'vitest';
import {
  guessFieldType,
  guessedFieldType,
  newFieldPlace,
  type RecordType,
} from './record-types.js';

/** A field added from a line of a record (ADR 0127): its type, guessed, and its place. */

const ITEM: RecordType = {
  name: 'item',
  label: 'Item',
  key: 'number',
  fields: [
    { name: 'number', label: 'Number', type: { kind: 'text' }, required: true },
    { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
    { name: 'size', label: 'Size', type: { kind: 'text' }, required: false },
    { name: 'text', label: 'Text', type: { kind: 'rich-text' }, required: false },
  ],
};

describe('a field from a line', () => {
  it('guesses its type from the value', () => {
    expect(
      ['12', '-1.5', '2026-12-09', '2026-12', 'yes', 'a, b', 'M', ''].map(guessFieldType),
    ).toEqual(['number', 'number', 'date', 'month', 'yes-no', 'list', 'text', 'text']);
    expect(guessedFieldType('month')).toEqual({ kind: 'date', month: true });
    expect(guessedFieldType('list')).toEqual({ kind: 'list', of: { kind: 'text' } });
  });

  it('goes after the field of the line above, else before that of the line below, else last', () => {
    expect(newFieldPlace(ITEM, ['size', 'owner'], 1)).toBe(3);
    expect(newFieldPlace(ITEM, ['owner', 'size'], 0)).toBe(2);
    expect(newFieldPlace(ITEM, ['owner'], 0)).toBe(4);
  });
});
