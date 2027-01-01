import { describe, expect, it } from 'vitest';
import type { DocumentType } from '@stanza/core';
import type { LoadedDataSet } from '@stanza/project';
import { recordsViews } from './records-views.js';

const BACKLOG: DocumentType = {
  name: 'backlog',
  records: { type: 'item', level: 3, body: 'text', group: { level: 2, field: 'theme' } },
  sections: [{ heading: 'Notes', level: 3, required: false }],
};
const DONE: DocumentType = {
  name: 'backlog-done',
  records: { type: 'item', level: 2, body: 'text' },
  sections: [],
};
const PLAIN: DocumentType = { name: 'report', sections: [] };

/** A set of the sections of documents of some types, with records of these keys. */
const set = (types: readonly string[], keys: readonly (string | undefined)[]): LoadedDataSet =>
  ({
    source: { kind: 'sections', types, paths: [] },
    set: { records: keys.map((key) => ({ key })) },
  }) as unknown as LoadedDataSet;

describe('the records of the document types, for the editor (ADR 0118)', () => {
  it('give the rule of each type with records, its named headings and the keys of its set', () => {
    const data = [set(['backlog', 'backlog-done'], ['1', undefined, '9'])];
    expect(recordsViews([BACKLOG, DONE, PLAIN], data)).toEqual([
      {
        documentType: 'backlog',
        recordType: 'item',
        level: 3,
        body: 'text',
        group: { level: 2, field: 'theme' },
        named: ['Notes'],
        keys: ['1', '9'],
      },
      {
        documentType: 'backlog-done',
        recordType: 'item',
        level: 2,
        body: 'text',
        named: [],
        keys: ['1', '9'],
      },
    ]);
  });

  it('have no keys before the project is read', () => {
    expect(recordsViews([DONE], undefined)[0]?.keys).toEqual([]);
    expect(recordsViews(undefined, undefined)).toEqual([]);
  });
});
