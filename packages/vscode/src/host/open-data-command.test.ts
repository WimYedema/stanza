import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  OPEN_DATA_EDITOR_COMMAND,
  PROJECT_SETTINGS_COMMAND,
  registerOpenDataEditor,
} from './open-data-command.js';
import { reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const DOCUMENT = '/w/p/documents/one.k.md';

const run = (...args: unknown[]): Promise<void> => runCommand(OPEN_DATA_EDITOR_COMMAND, ...args);

async function runCommand(command: string, ...args: unknown[]): Promise<void> {
  registerOpenDataEditor();
  const handler = world.commandHandlers.get(command);
  if (handler === undefined) throw new Error('The command is not registered.');
  await (handler as (...given: unknown[]) => Promise<void>)(...args);
}

beforeEach(() => {
  reset(
    {
      '/w/p/keimeno.yaml': 'keimeno-format: 1\nstylesheet: styles/default.yaml\n',
      [DOCUMENT]: '---\nkeimeno-format: 1\n---\n',
    },
    DOCUMENT,
    '',
  );
});

describe('Stanza: Open Data Editor', () => {
  it('opens the project file of the file in front in the data editor', async () => {
    world.activeTab = {
      input: new vscode.TabInputCustom(vscode.Uri.file(DOCUMENT), 'stanza.editor'),
    };
    await run();
    expect(world.commands).toEqual(['vscode.openWith']);
    const [uri, viewType] = world.commandArgs[0] ?? [];
    expect((uri as { path: string }).path).toBe('/w/p/keimeno.yaml');
    expect(viewType).toBe('stanza.data');
  });

  it('opens from the document editor that gave it, at a set', async () => {
    await run({ set: 'risks', from: vscode.Uri.file(DOCUMENT).toString() });
    expect(world.commands).toEqual(['vscode.openWith']);
    expect((world.commandArgs[0]?.[0] as { path: string }).path).toBe('/w/p/keimeno.yaml');
  });

  it('says so when there is no project', async () => {
    reset({ '/w/x/notes.md': '' }, '/w/x/notes.md', '');
    world.activeTab = { input: new vscode.TabInputText(vscode.Uri.file('/w/x/notes.md')) };
    await run();
    expect(world.commands).toEqual([]);
    expect(world.errors.at(-1)).toMatch(/no project here/);
  });
});

describe('Stanza: Project Settings (ADR 0215)', () => {
  const opened = (): unknown =>
    (world.commandArgs.at(-1)?.[0] as { path: string } | undefined)?.path;

  it('opens the project of a document, of a project in the Stanza view, or of the file in front', async () => {
    await runCommand(PROJECT_SETTINGS_COMMAND, {
      setting: 'authors',
      from: vscode.Uri.file(DOCUMENT).toString(),
    });
    await runCommand(PROJECT_SETTINGS_COMMAND, {
      kind: 'project',
      root: vscode.Uri.file('/w/p'),
      title: 'P',
    });
    expect(world.commands).toEqual(['vscode.openWith', 'vscode.openWith']);
    expect(opened()).toBe('/w/p/keimeno.yaml');
    world.activeTab = {
      input: new vscode.TabInputCustom(vscode.Uri.file(DOCUMENT), 'stanza.editor'),
    };
    await runCommand(PROJECT_SETTINGS_COMMAND);
    expect(world.commands).toHaveLength(3);
    expect(opened()).toBe('/w/p/keimeno.yaml');
  });
});
