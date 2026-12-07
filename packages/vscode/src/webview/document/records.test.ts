import { describe, expect, it } from 'vitest';
import type { RecordType } from '@stanza/core';
import type { RecordsView } from '../../shared/protocol.js';
import { editorRecords } from './records.js';

const ITEM: RecordType = {
  name: 'item',
  label: 'Item',
  fields: [{ name: 'title', label: 'Title', type: { kind: 'text' }, required: true }],
};

const VIEW: RecordsView = {
  documentType: 'backlog',
  recordType: 'item',
  level: 3,
  group: { level: 2, field: 'theme' },
  named: ['Notes'],
  keys: ['3'],
};

describe('the records of the document in the editor (ADR 0118)', () => {
  it('are those of the type of the document, with its record type', () => {
    expect(editorRecords([VIEW], [ITEM], 'backlog')).toEqual({
      rule: { type: 'item', level: 3, group: { level: 2, field: 'theme' } },
      recordType: ITEM,
      named: ['Notes'],
      keys: ['3'],
    });
  });

  it('are none for another type, no type, or a record type the project does not have', () => {
    expect(editorRecords([VIEW], [ITEM], 'report')).toBeUndefined();
    expect(editorRecords([VIEW], [ITEM], undefined)).toBeUndefined();
    expect(editorRecords([VIEW], [], 'backlog')).toBeUndefined();
  });
});
