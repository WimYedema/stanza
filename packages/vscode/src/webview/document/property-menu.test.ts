import { describe, expect, it } from 'vitest';
import type { RecordType } from '@stanza/core';
import { newPropertyOf } from './property-menu.js';

const TYPES: readonly RecordType[] = [
  {
    name: 'need',
    label: 'Need',
    fields: [
      { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
      { name: 'owner', label: 'Held by', type: { kind: 'text' }, required: false },
    ],
  },
];
const asked = (label: string, recordType = 'need') =>
  newPropertyOf(TYPES, { recordType, label, place: 1 });

describe('the name of a new property (ADR 0204)', () => {
  it('is a field of text with the name as its label, at its place', () => {
    const made = asked('Reviewed by');
    expect(made).toMatchObject({ field: 'reviewed-by' });
    const fields = 'recordTypes' in made ? made.recordTypes[0]?.fields : undefined;
    expect(fields?.map((field) => field.label)).toEqual(['Title', 'Reviewed by', 'Held by']);
  });

  it('is the property that the type has, by its label or its name', () => {
    expect(asked('held BY')).toEqual({ field: 'owner' });
    expect(asked('Owner')).toEqual({ field: 'owner' });
  });

  it('is refused, with the reason, when it cannot be one', () => {
    expect(asked('!?')).toEqual({
      refused: 'Give the property a name with a letter from A to Z.',
    });
    expect(asked('Title')).toEqual({
      refused: 'The heading gives each section its title already.',
    });
    expect(asked('x'.repeat(101))).toHaveProperty('refused');
    expect(asked('Owner', 'risk')).toEqual({ refused: 'The project has no type risk.' });
  });
});
