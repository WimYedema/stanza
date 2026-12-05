import { describe, expect, it } from 'vitest';
import { parseDataSelection, parseDataWebviewMessage } from './data-protocol.js';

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
