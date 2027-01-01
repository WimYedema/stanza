import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { OPEN_DATA_EDITOR_COMMAND, registerOpenDataEditor } from './open-data-command.js';
import { reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const DOCUMENT = '/w/p/documents/one.stanza.md';

async function run(...args: unknown[]): Promise<void> {
  registerOpenDataEditor();
  const handler = world.commandHandlers.get(OPEN_DATA_EDITOR_COMMAND);
  if (handler === undefined) throw new Error('The command is not registered.');
  await (handler as (...given: unknown[]) => Promise<void>)(...args);
}

beforeEach(() => {
  reset(
    {
      '/w/p/stanza.yaml': 'stanza-format: 1\nstylesheet: styles/default.yaml\n',
      [DOCUMENT]: '---\nstanza-format: 1\n---\n',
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
    expect((uri as { path: string }).path).toBe('/w/p/stanza.yaml');
    expect(viewType).toBe('stanza.data');
  });

  it('opens from the document editor that gave it, at a set', async () => {
    await run({ set: 'risks', from: vscode.Uri.file(DOCUMENT).toString() });
    expect(world.commands).toEqual(['vscode.openWith']);
    expect((world.commandArgs[0]?.[0] as { path: string }).path).toBe('/w/p/stanza.yaml');
  });

  it('says so when there is no project', async () => {
    reset({ '/w/x/notes.md': '' }, '/w/x/notes.md', '');
    world.activeTab = { input: new vscode.TabInputText(vscode.Uri.file('/w/x/notes.md')) };
    await run();
    expect(world.commands).toEqual([]);
    expect(world.errors.at(-1)).toMatch(/no project here/);
  });
});
