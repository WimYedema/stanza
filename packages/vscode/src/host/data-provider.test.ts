import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as vscode from 'vscode';
import type { DataHostMessage, DataModel, ShownRecord } from '../shared/data-protocol.js';
import { DataEditorProvider } from './data-provider.js';
import { fakePanel, fromWebview, reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const read = (path: string): string =>
  readFileSync(
    new URL(`../../../../examples/risk-register/${path}`, import.meta.url),
    'utf8',
  ).replaceAll('\r\n', '\n');
const PROJECT = read('stanza.yaml');
const RISKS = read('data/risks.yaml');
const FILE = '/w/p/data/risks.yaml';

const posted = <T extends DataHostMessage['type']>(type: T) =>
  (world.posted as DataHostMessage[]).filter(
    (message): message is Extract<DataHostMessage, { type: T }> => message.type === type,
  );
const model = (): DataModel => {
  const last = posted('model').at(-1);
  if (last === undefined) throw new Error('No model.');
  return last.model;
};
const statuses = (): string[] =>
  (model().sets.find((set) => set.name === 'risks')?.records ?? []).map(
    (record) => `${record.key ?? ''} ${record.values['status'] ?? ''}`,
  );
const risk = (place: number, of = 4): ShownRecord => ({ key: `R-00${String(place)}`, place, of });

beforeEach(async () => {
  reset(
    {
      '/w/p/stanza.yaml': PROJECT,
      '/w/p/styles/register.yaml': read('styles/register.yaml'),
      [FILE]: RISKS,
      '/w/p/data/owners.csv': read('data/owners.csv'),
    },
    '/w/p/stanza.yaml',
    PROJECT,
  );
  new DataEditorProvider(
    { extensionUri: { path: '/ext' } } as unknown as vscode.ExtensionContext,
    { appendLine: () => undefined } as unknown as vscode.OutputChannel,
    () => Promise.resolve(),
  ).resolveCustomTextEditor(
    world.document as unknown as vscode.TextDocument,
    fakePanel() as unknown as vscode.WebviewPanel,
  );
  fromWebview({ type: 'ready' });
  await vi.waitFor(() => {
    expect(statuses()).toEqual(['R-001 open', 'R-002 open', 'R-003 mitigated', 'R-004 open']);
  });
});

describe('records in the data editor', () => {
  it('changes a field in the data file, which waits to be saved', async () => {
    fromWebview({
      type: 'edit-record',
      set: 'risks',
      record: risk(2),
      field: 'status',
      value: 'closed',
    });
    await vi.waitFor(() => {
      expect(statuses()[1]).toBe('R-002 closed');
    });
    expect(posted('changes').at(-1)?.count).toBe(1);
  });

  it('writes a value that does not fit too, for the author to see and mend', async () => {
    fromWebview({ type: 'edit-record', set: 'risks', record: risk(1), field: 'cost', value: 'x' });
    await vi.waitFor(() => {
      const set = model().sets.find((each) => each.name === 'risks');
      expect(set?.records[0]?.written?.['cost']).toBe('x');
      expect(set?.records[0]?.problems).toBe(1);
    });
    expect(posted('edit-refused')).toEqual([]);
  });

  it('adds a record with the next key, though its required fields are empty', async () => {
    fromWebview({ type: 'add-record', set: 'risks' });
    await vi.waitFor(() => {
      expect(statuses()).toHaveLength(5);
    });
    expect(posted('record-added')).toEqual([{ type: 'record-added', set: 'risks', place: 5 }]);
    expect(statuses()[4]).toBe('R-005 ');
  });

  it('changes the record that was shown when another goes first (B-467)', async () => {
    fromWebview({ type: 'remove-record', set: 'risks', record: risk(1) });
    fromWebview({
      type: 'edit-record',
      set: 'risks',
      record: risk(2),
      field: 'status',
      value: 'closed',
    });
    await vi.waitFor(() => {
      expect(statuses()).toEqual(['R-002 closed', 'R-003 mitigated', 'R-004 open']);
    });
    fromWebview({ type: 'remove-record', set: 'risks', record: risk(1) });
    await vi.waitFor(() => {
      expect(posted('edit-refused').at(-1)?.message).toMatch(/has no record R-001 any more/);
    });
  });
});
