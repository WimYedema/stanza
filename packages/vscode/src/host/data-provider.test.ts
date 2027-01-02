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
const PROJECT = read('keimeno.yaml');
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
      '/w/p/keimeno.yaml': PROJECT,
      '/w/p/styles/register.yaml': read('styles/register.yaml'),
      [FILE]: RISKS,
      '/w/p/data/owners.csv': read('data/owners.csv'),
    },
    '/w/p/keimeno.yaml',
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

  it('moves a record to before another, and to the end (ADR 0185)', async () => {
    fromWebview({ type: 'move-record', set: 'risks', record: risk(4), before: risk(1) });
    await vi.waitFor(() => {
      expect(statuses()).toEqual(['R-004 open', 'R-001 open', 'R-002 open', 'R-003 mitigated']);
    });
    fromWebview({ type: 'move-record', set: 'risks', record: risk(1) });
    await vi.waitFor(() => {
      expect(statuses().at(-1)).toBe('R-001 open');
    });
    expect(posted('edit-refused')).toEqual([]);
  });
});

describe('the settings of the project (ADR 0215)', () => {
  const text = (): string => world.document?.getText() ?? '';

  it('writes a setting, and says at its field why another is refused', async () => {
    fromWebview({
      type: 'change-project',
      change: { kind: 'setting', setting: 'classification', value: 'Public' },
    });
    await vi.waitFor(() => {
      expect(model().project.classification).toBe('Public');
    });
    expect(text()).toBe(PROJECT.replace("'Internal'", 'Public'));
    fromWebview({
      type: 'change-project',
      change: { kind: 'setting', setting: 'review-folder', value: 'C:/x' },
    });
    await vi.waitFor(() => {
      expect(posted('setting-refused')[0]?.setting).toBe('review-folder');
      expect(posted('setting-refused')[0]?.message).toMatch(/^"review-folder" must be/);
    });
    expect(posted('edit-refused')).toEqual([]);
  });

  it('names the documents that a required property breaks, before it is kept', async () => {
    world.files.set(
      '/w/p/documents/note.k.md',
      '---\nkeimeno-format: 1\n---\n\n<!-- keimeno: #aaaaaaaaaa -->\n# Note\n',
    );
    const draft = { name: 'unit', label: 'Unit', type: 'string', required: true };
    const change = { kind: 'property', draft };
    fromWebview({ type: 'preview-project', request: 1, change });
    await vi.waitFor(() => {
      expect(posted('project-effect')).toHaveLength(1);
    });
    const { breaks, refused } = posted('project-effect')[0]?.effect ?? {};
    expect(refused).toBeUndefined();
    expect(breaks).toMatchObject([{ path: 'documents/note.k.md' }]);
    expect(breaks?.[0]?.problems.join()).toMatch(/unit/i);
    expect(text()).toBe(PROJECT);
    fromWebview({ type: 'change-project', change });
    await vi.waitFor(() => {
      expect(model().project.properties).toMatchObject([{ name: 'unit', required: true }]);
    });
  });

  it('refuses a stylesheet that is not there, and a name that does not fit', async () => {
    const draft = { name: 'Bad Name', label: '', type: 'string', required: false };
    fromWebview({ type: 'preview-project', request: 1, change: { kind: 'property', draft } });
    fromWebview({
      type: 'preview-project',
      request: 2,
      change: { kind: 'setting', setting: 'stylesheet', value: 'styles/none.yaml' },
    });
    await vi.waitFor(() => {
      expect(posted('project-effect')).toHaveLength(2);
    });
    for (const { effect } of posted('project-effect')) expect(effect.refused).toBeDefined();
  });
});

describe('moving the records of a document (ADR 0185)', () => {
  const PATH = '/w/p/documents/backlog.k.md';
  const FRONT = '---\nkeimeno-format: 1\ntype: "backlog"\n---\n\n';
  const ONE = '<!-- keimeno: #aaaaaaaaaa -->\n## B-1: One\n\nText.\n';
  const TWO = '<!-- keimeno: #bbbbbbbbbb -->\n## B-2: Two\n';
  const BACKLOG = `${FRONT}${ONE}\n${TWO}`;
  const TYPES = `keimeno-format: 1
title: 'P'
stylesheet: 'styles/register.yaml'
record-types:
  item:
    key: number
    fields:
      number: { type: text, required: true }
      title: { type: text, required: true }
document-types:
  backlog:
    records: { type: item, level: 2, heading: '{number}: {title}' }
data:
  items: { sections: [backlog] }
`;
  const keys = (): (string | undefined)[] =>
    (model().sets.find((set) => set.name === 'items')?.records ?? []).map((record) => record.key);
  const move = (): void => {
    fromWebview({
      type: 'move-record',
      set: 'items',
      record: { key: 'B-2', place: 2, of: 2 },
      before: { key: 'B-1', place: 1, of: 2 },
    });
  };

  beforeEach(async () => {
    reset(
      {
        '/w/p/keimeno.yaml': TYPES,
        '/w/p/styles/register.yaml': read('styles/register.yaml'),
        [PATH]: BACKLOG,
      },
      '/w/p/keimeno.yaml',
      TYPES,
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
      expect(keys()).toEqual(['B-1', 'B-2']);
    });
  });

  it('moves the section, which waits to be saved with the project file', async () => {
    move();
    await vi.waitFor(() => {
      expect(keys()).toEqual(['B-2', 'B-1']);
    });
    expect(world.open.get(PATH)?.text).toBe(`${FRONT}${TWO}\n${ONE}`);
    expect(world.saved).toEqual([]);
    await vi.waitFor(() => {
      expect(posted('changes').at(-1)?.count).toBe(1);
    });
  });

  it('leaves a document with changes of the author that are not saved', async () => {
    const api = await import('vscode');
    const uri = { path: PATH, toString: () => `file://${PATH}` } as unknown as vscode.Uri;
    await api.workspace.openTextDocument(uri);
    const open = world.open.get(PATH);
    if (open === undefined) throw new Error('The document is not open.');
    open.isDirty = true;
    move();
    await vi.waitFor(() => {
      expect(posted('edit-refused').at(-1)?.message).toBe(
        'documents/backlog.k.md has changes that are not saved. Save or undo them first.',
      );
    });
    expect(open.text).toBe(BACKLOG);
  });
});
