import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { NEW_DOCUMENT_COMMAND, registerNewDocument } from './new-document-command.js';
import { fakeMemento, reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const PROJECT = `keimeno-format: 1
title: 'Project'
stylesheet: 'styles/default.yaml'
`;
const STYLESHEET = readFileSync(
  new URL('../../../../fixtures/example-project/styles/default.yaml', import.meta.url),
  'utf8',
);
const DOCUMENT = '/w/p/documents/one.k.md';
const NEW_DOCUMENT = '/w/p/documents/meeting-notes.k.md';

async function run(): Promise<void> {
  registerNewDocument(fakeMemento());
  const handler = world.commandHandlers.get(NEW_DOCUMENT_COMMAND);
  if (handler === undefined) throw new Error('The command is not registered.');
  await (handler as () => Promise<void>)();
}

beforeEach(() => {
  reset(
    {
      '/w/p/keimeno.yaml': PROJECT,
      '/w/p/styles/default.yaml': 'keimeno-format: 1\n',
      [DOCUMENT]: '---\nkeimeno-format: 1\n---\n',
    },
    DOCUMENT,
    '',
  );
  world.inputValue = 'Meeting Notes';
});

describe('Stanza: New Document', () => {
  it('adds a document to the project of the editor in front and opens it in the Stanza editor', async () => {
    world.activeTab = {
      input: new vscode.TabInputCustom(vscode.Uri.file(DOCUMENT), 'stanza.editor'),
    };
    await run();
    expect(world.files.get(NEW_DOCUMENT)).toContain('# Meeting Notes');
    const [uri, viewType] = world.commandArgs[0] ?? [];
    expect((uri as { path: string }).path).toBe(NEW_DOCUMENT);
    expect(viewType).toBe('stanza.editor');
    expect(world.errors).toEqual([]);
  });

  it('starts from the only project of the workspace when no file is in front', async () => {
    await run();
    expect(world.files.has(NEW_DOCUMENT)).toBe(true);
  });

  it('wants a title, and does nothing when none is given', async () => {
    world.inputValue = undefined;
    await run();
    expect(world.inputOptions?.validateInput?.(' ')).toBe('A title is needed.');
    expect(world.files.has(NEW_DOCUMENT)).toBe(false);
    expect(world.commands).toEqual([]);
  });

  it('writes nothing and says why when a document of that name exists', async () => {
    world.files.set(NEW_DOCUMENT, 'mine');
    await run();
    expect(world.files.get(NEW_DOCUMENT)).toBe('mine');
    expect(world.errors[0]).toContain('exists already');
    expect(world.commands).toEqual([]);
  });

  it('says so when the file cannot be written', async () => {
    world.failWrites = true;
    await run();
    expect(world.errors[0]).toContain('could not be written');
    expect(world.commands).toEqual([]);
  });
});

describe('Stanza: New Document with document types (ADR 0109)', () => {
  const TYPED = `${PROJECT}record-types:
  adr:
    key: number
    fields:
      number: { type: text, sequence: '0000', required: true }
document-types:
  adr:
    record: adr
    file-name: '{number}-{title}'
    sections:
      - { heading: 'Context' }
`;

  beforeEach(() => {
    world.files.set('/w/p/keimeno.yaml', TYPED);
    world.files.set('/w/p/styles/default.yaml', STYLESHEET);
  });

  it('asks for the type, and makes a document of it', async () => {
    await run();
    expect(world.quickPicks[0]).toEqual([
      expect.objectContaining({ label: 'adr' }),
      expect.objectContaining({ label: 'No type' }),
    ]);
    const text = world.files.get('/w/p/documents/0001-meeting-notes.k.md') ?? '';
    expect(text).toContain('type: "adr"\nnumber: "0001"\n');
    expect(text).toContain('## Context');
    expect(world.errors).toEqual([]);
  });

  it('makes a plain document when no type is picked', async () => {
    world.quickPickIndex = 1;
    await run();
    expect(world.files.get(NEW_DOCUMENT)).toContain('# Meeting Notes');
  });

  it('does nothing when the pick is cancelled', async () => {
    world.quickPickIndex = undefined;
    await run();
    expect(world.files.has(NEW_DOCUMENT)).toBe(false);
    expect(world.inputOptions).toBeUndefined();
  });

  it('asks nothing in a project without document types', async () => {
    world.files.set('/w/p/keimeno.yaml', PROJECT);
    await run();
    expect(world.quickPicks).toEqual([]);
  });
});

describe('Stanza: New Document without a project (ADR 0196)', () => {
  beforeEach(() => {
    reset({}, '/w/none.txt', '');
    world.inputValue = 'Meeting Notes';
  });

  it('makes a project in an empty folder, named after the folder, and says so first', async () => {
    world.files.set('/w/p/.git/HEAD', '');
    await run();
    expect(world.quickPicks).toEqual([]);
    expect((world.inputOptions as { prompt?: string }).prompt).toContain(
      'There is no project in p yet, so one is made there.',
    );
    expect(world.files.get('/w/p/keimeno.yaml')).toContain("title: 'p'");
    expect(world.files.get(NEW_DOCUMENT)).toContain('title: "Meeting Notes"');
    // To write, not to set up the look: the document is in front.
    expect(world.commands).toEqual(['vscode.openWith']);
    expect(world.errors).toEqual([]);
  });

  it('asks before it makes a project among other files', async () => {
    world.files.set('/w/p/src/main.ts', '');
    await run();
    expect(world.quickPicks).toHaveLength(1);
    expect(world.files.has('/w/p/keimeno.yaml')).toBe(true);
  });

  it('takes another folder when that is chosen', async () => {
    world.files.set('/w/p/src/main.ts', '');
    world.quickPickIndex = 1;
    world.dialogFolder = '/w/p/reports';
    await run();
    expect(world.files.has('/w/p/keimeno.yaml')).toBe(false);
    expect(world.files.get('/w/p/reports/keimeno.yaml')).toContain("title: 'reports'");
  });

  it('writes nothing when a question is cancelled', async () => {
    world.files.set('/w/p/src/main.ts', '');
    world.quickPickIndex = undefined;
    await run();
    world.quickPickIndex = 0;
    world.inputValue = undefined;
    await run();
    expect([...world.files.keys()]).toEqual(['/w/p/src/main.ts']);
    expect(world.errors).toEqual([]);
  });

  it('asks which folder when the window has several', async () => {
    world.workspaceFolders = ['/w/p', '/w/q'];
    world.quickPickIndex = 1;
    await run();
    expect(world.files.has('/w/q/keimeno.yaml')).toBe(true);
  });

  it('asks for a folder when none is open, and opens it', async () => {
    world.workspaceFolders = [];
    world.outsideWorkspace = true;
    world.dialogFolder = '/w/new';
    await run();
    expect(world.files.has('/w/new/documents/meeting-notes.k.md')).toBe(true);
    expect(world.commands).toEqual(['vscode.openFolder']);
  });

  it('adds to the project of a folder that is picked and has one', async () => {
    world.workspaceFolders = [];
    world.dialogFolder = '/w/p';
    world.files.set('/w/p/keimeno.yaml', PROJECT);
    world.files.set('/w/p/styles/default.yaml', STYLESHEET);
    vi.spyOn(vscode.workspace, 'findFiles').mockResolvedValueOnce([]);
    await run();
    expect(world.files.get('/w/p/keimeno.yaml')).toBe(PROJECT);
    expect(world.files.has(NEW_DOCUMENT)).toBe(true);
  });

  it('leaves a project of an older format alone, and offers to migrate it', async () => {
    world.files.set('/w/p/phrase.yaml', '');
    await run();
    expect(world.files.size).toBe(1);
    expect(world.warnings).toEqual([expect.stringContaining('is from an older version')]);
  });

  it('writes nothing over a file that is in the way', async () => {
    world.files.set('/w/p/styles/default.yaml', 'mine');
    await run();
    expect(world.files.size).toBe(1);
    expect(world.errors).toEqual([expect.stringContaining('styles/default.yaml already')]);
  });

  it('does nothing when there are several projects and none is picked', async () => {
    world.files.set('/w/p/a/keimeno.yaml', PROJECT);
    world.files.set('/w/p/b/keimeno.yaml', PROJECT);
    world.quickPickIndex = undefined;
    await run();
    expect(world.files.size).toBe(2);
    expect(world.errors).toEqual([]);
  });
});
