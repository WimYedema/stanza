import { describe, expect, it } from 'vitest';
import type { PlainDataSet } from '@stanza/core';
import { documentProperties } from './properties.js';

const text = (name: string, label: string) => ({
  name,
  label,
  type: { kind: 'text' as const },
  required: false,
});
const RISKS: PlainDataSet = {
  name: 'risks',
  catalogued: true,
  hasErrors: false,
  type: {
    name: 'risk',
    label: 'Risk',
    key: 'id',
    fields: [text('id', 'ID'), text('level', 'Level')],
  },
  records: [
    {
      key: 'R 1',
      values: { id: 'R 1', level: 'high' },
      source: { path: 'a.stanza.md', nodeId: 'tt00000001', row: 'R 1' },
    },
  ],
};
const known = documentProperties({
  meta: { title: 'Note', fields: { version: '2', 'page-template': 'plain' } },
  defaults: { classification: 'Internal' },
  fields: new Map([['version', 'Version']]),
  others: [
    {
      path: 'b.stanza.md',
      title: 'B',
      headings: [],
      captions: [{ id: 'ff00000001', text: 'A pump' }],
    },
  ],
  sets: [RISKS],
});

describe('what the references of a document can show (ADR 0178)', () => {
  it('lists the properties of the document that have a value, with the defaults', () => {
    expect(known.own.map(({ label, text: value }) => `${label}: ${value}`)).toEqual([
      'Title: Note',
      'Classification: Internal',
      'Version: 2',
    ]);
  });

  it('gives the fields of the record a target names, and a title where there is one', () => {
    expect(known.choices('tt00000001/R%201').map((each) => each.label)).toEqual(['ID', 'Level']);
    expect(known.choices('hh00000001').map((each) => each.label)).toEqual(['Title']);
  });

  it('reads the captions of other documents', () => {
    expect(known.read({ property: 'title', target: 'ff00000001' })).toEqual({
      kind: 'text',
      text: 'A pump',
    });
  });
});
