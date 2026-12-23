import { describe, expect, it } from 'vitest';
import { parseDataSelection, parseDataWebviewMessage, parseFieldType } from './data-protocol.js';

describe('parseDataWebviewMessage', () => {
  it('takes the messages without content', () => {
    for (const type of ['ready', 'open-as-text', 'diff', 'back-to-document']) {
      expect(parseDataWebviewMessage({ type })).toEqual({ type });
    }
  });

  it('takes a place to open, keeping only what a place has', () => {
    expect(
      parseDataWebviewMessage({
        type: 'open-source',
        source: { path: 'data/risks.yaml', line: 3, other: 1 },
      }),
    ).toEqual({ type: 'open-source', source: { path: 'data/risks.yaml', line: 3 } });
    expect(
      parseDataWebviewMessage({ type: 'open-source', source: { path: 'a.stanza.md', line: 0 } }),
    ).toEqual({ type: 'open-source', source: { path: 'a.stanza.md' } });
    expect(parseDataWebviewMessage({ type: 'open-source', source: { line: 3 } })).toBeUndefined();
  });

  it('takes a new set with a source or documents, not both or neither', () => {
    expect(
      parseDataWebviewMessage({
        type: 'add-set',
        set: { name: 'risks', source: 'r.csv', type: 'risk' },
      }),
    ).toEqual({ type: 'add-set', set: { name: 'risks', source: 'r.csv', type: 'risk' } });
    expect(
      parseDataWebviewMessage({ type: 'add-set', set: { name: 'adrs', documents: 'adr' } }),
    ).toEqual({ type: 'add-set', set: { name: 'adrs', documents: 'adr' } });
    expect(
      parseDataWebviewMessage({
        type: 'add-set',
        set: { name: 'x', source: 'r.csv', documents: 'adr' },
      }),
    ).toBeUndefined();
    expect(parseDataWebviewMessage({ type: 'add-set', set: { name: 'x' } })).toBeUndefined();
  });

  it('takes a value to allow in a choice, and nothing else', () => {
    expect(
      parseDataWebviewMessage({
        type: 'add-choice-value',
        recordType: 'risk',
        field: 'status',
        value: 'wilted',
      }),
    ).toEqual({ type: 'add-choice-value', recordType: 'risk', field: 'status', value: 'wilted' });
    expect(
      parseDataWebviewMessage({ type: 'add-choice-value', recordType: 'risk', field: 'status' }),
    ).toBeUndefined();
    expect(parseDataWebviewMessage({ type: 'delete-everything' })).toBeUndefined();
    expect(parseDataWebviewMessage('ready')).toBeUndefined();
  });
});

describe('the messages of a field', () => {
  const draft = {
    name: 'status',
    label: 'Status',
    type: { kind: 'choice', values: ['open', 'closed'] },
    required: true,
  };

  it('takes a preview with a request and a draft, or without a draft to remove', () => {
    expect(
      parseDataWebviewMessage({
        type: 'preview-field',
        request: 3,
        recordType: 'risk',
        field: 'status',
        draft: { ...draft, extra: 1 },
      }),
    ).toEqual({ type: 'preview-field', request: 3, recordType: 'risk', field: 'status', draft });
    expect(
      parseDataWebviewMessage({ type: 'change-field', recordType: 'risk', field: 'status' }),
    ).toEqual({ type: 'change-field', recordType: 'risk', field: 'status' });
    expect(
      parseDataWebviewMessage({ type: 'preview-field', recordType: 'risk', field: 'status' }),
    ).toBeUndefined();
    expect(
      parseDataWebviewMessage({
        type: 'change-field',
        recordType: 'risk',
        field: 'status',
        draft: { ...draft, type: { kind: 'colour' } },
      }),
    ).toBeUndefined();
  });

  it('takes a field to add and a field to move', () => {
    expect(
      parseDataWebviewMessage({ type: 'add-field', recordType: 'risk', name: 'field' }),
    ).toEqual({ type: 'add-field', recordType: 'risk', name: 'field' });
    expect(
      parseDataWebviewMessage({ type: 'move-field', recordType: 'risk', field: 'a', to: 2 }),
    ).toEqual({ type: 'move-field', recordType: 'risk', field: 'a', to: 2 });
    expect(
      parseDataWebviewMessage({ type: 'move-field', recordType: 'risk', field: 'a', to: -1 }),
    ).toBeUndefined();
  });

  it('takes a value of a record to set, and a record to add', () => {
    expect(
      parseDataWebviewMessage({
        type: 'edit-record',
        set: 'risks',
        record: { key: 'R-002', place: 2, of: 4 },
        field: 'tags',
        value: ['a', 'b'],
      }),
    ).toEqual({
      type: 'edit-record',
      set: 'risks',
      record: { key: 'R-002', place: 2, of: 4 },
      field: 'tags',
      value: ['a', 'b'],
    });
    expect(
      parseDataWebviewMessage({
        type: 'edit-record',
        set: 'risks',
        record: { place: 1, of: 1 },
        field: 'x',
        value: '',
      }),
    ).toEqual({
      type: 'edit-record',
      set: 'risks',
      record: { place: 1, of: 1 },
      field: 'x',
      value: '',
    });
    const refused = [
      { type: 'edit-record', set: 'risks', record: { place: 0, of: 1 }, field: 'x', value: 'a' },
      { type: 'edit-record', set: 'risks', record: { place: 1, of: 1 }, field: 'x', value: 3 },
      { type: 'edit-record', set: 'risks', record: { place: 1, of: 1 }, field: 'x', value: [1] },
      { type: 'edit-record', set: 'risks', record: { place: 1, of: 1 }, value: 'a' },
      { type: 'edit-record', set: 'risks', record: { place: 2, of: 1 }, field: 'x', value: 'a' },
      {
        type: 'edit-record',
        set: 'risks',
        record: { key: 1, place: 1, of: 1 },
        field: 'x',
        value: 'a',
      },
      { type: 'edit-record', set: 'risks', place: 1, field: 'x', value: 'a' },
      { type: 'add-record' },
    ];
    for (const message of refused) expect(parseDataWebviewMessage(message)).toBeUndefined();
    expect(
      parseDataWebviewMessage({ type: 'remove-record', set: 'risks', record: { place: 3, of: 3 } }),
    ).toEqual({
      type: 'remove-record',
      set: 'risks',
      record: { place: 3, of: 3 },
    });
    expect(
      parseDataWebviewMessage({
        type: 'remove-record',
        set: 'risks',
        record: { place: 1.5, of: 3 },
      }),
    ).toBeUndefined();
    expect(parseDataWebviewMessage({ type: 'add-record', set: 'risks' })).toEqual({
      type: 'add-record',
      set: 'risks',
    });
  });

  it('takes a change of a section: a valid draft, a removal or a move', () => {
    const draft = {
      heading: 'Context',
      level: 2,
      required: true,
      content: [{ kind: 'text' }, { kind: 'form', recordType: 'note' }],
    };
    const at = { documentType: 'note', index: 0 };
    expect(
      parseDataWebviewMessage({
        type: 'preview-section',
        request: 4,
        ...at,
        change: { kind: 'set', draft },
      }),
    ).toEqual({ type: 'preview-section', request: 4, ...at, change: { kind: 'set', draft } });
    expect(
      parseDataWebviewMessage({ type: 'change-section', ...at, change: { kind: 'remove' } }),
    ).toEqual({ type: 'change-section', ...at, change: { kind: 'remove' } });
    expect(
      parseDataWebviewMessage({ type: 'change-section', ...at, change: { kind: 'move', to: 2 } }),
    ).toEqual({ type: 'change-section', ...at, change: { kind: 'move', to: 2 } });
    const set = (value: unknown) => ({
      type: 'change-section',
      ...at,
      change: { kind: 'set', draft: value },
    });
    const refused = [
      { type: 'preview-section', ...at, change: { kind: 'remove' } },
      { type: 'change-section', ...at },
      { type: 'change-section', documentType: 'note', index: -1, change: { kind: 'remove' } },
      { type: 'change-section', ...at, change: { kind: 'move', to: -1 } },
      { type: 'change-section', ...at, change: { kind: 'rename' } },
      set({ ...draft, level: 7 }),
      set({ ...draft, content: [] }),
      set({ ...draft, content: [{ kind: 'form' }] }),
      set({ ...draft, heading: '' }),
    ];
    for (const message of refused) expect(parseDataWebviewMessage(message)).toBeUndefined();
  });

  it('takes a section to add with its heading', () => {
    expect(
      parseDataWebviewMessage({
        type: 'add-section',
        documentType: 'note',
        heading: 'New section',
      }),
    ).toEqual({ type: 'add-section', documentType: 'note', heading: 'New section' });
    expect(parseDataWebviewMessage({ type: 'add-section', documentType: 'note' })).toBeUndefined();
  });

  it('reads the type of a field, a list of one type at most deep', () => {
    expect(parseFieldType({ kind: 'date' })).toEqual({ kind: 'date', month: false });
    expect(parseFieldType({ kind: 'list', of: { kind: 'reference', to: 'owner' } })).toEqual({
      kind: 'list',
      of: { kind: 'reference', to: 'owner' },
    });
    expect(parseFieldType({ kind: 'list', of: { kind: 'list', of: { kind: 'text' } } })).toBe(
      undefined,
    );
    expect(parseFieldType({ kind: 'choice', values: [1] })).toBeUndefined();
    expect(parseFieldType({ kind: 'reference' })).toBeUndefined();
  });
});

describe('parseDataSelection', () => {
  it('selects a set or a record type, and nothing for anything else', () => {
    expect(parseDataSelection({ set: 'risks', from: 'x' })).toEqual({ view: 'sets', set: 'risks' });
    expect(parseDataSelection({ recordType: 'risk' })).toEqual({
      view: 'record-types',
      recordType: 'risk',
    });
    expect(parseDataSelection({ from: 'x' })).toBeUndefined();
    expect(parseDataSelection(undefined)).toBeUndefined();
  });
});
