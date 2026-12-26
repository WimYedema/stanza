import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as vscode from 'vscode';
import { NEW_PROJECT_COMMAND, registerNewProject } from './new-project-command.js';
import { openWaitingDocument } from './open-new-document.js';
import { fakeMemento, reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const FOLDER = '/w/p';
let state: vscode.Memento;

async function run(): Promise<void> {
  registerNewProject(state);
  const handler = world.commandHandlers.get(NEW_PROJECT_COMMAND);
  if (handler === undefined) throw new Error('The command is not registered.');
  await (handler as () => Promise<void>)();
}

beforeEach(() => {
  reset({}, `${FOLDER}/none.stanza.md`, '');
  state = fakeMemento();
  world.dialogFolder = FOLDER;
  world.inputValue = 'My Report';
});

describe('Stanza: New Project', () => {
  it('writes the project into the folder and opens the style editor in front of the first document', async () => {
    await run();
    expect([...world.files.keys()].sort()).toEqual([
      `${FOLDER}/.gitignore`,
      `${FOLDER}/AGENTS.md`,
      `${FOLDER}/documents/my-report.stanza.md`,
      `${FOLDER}/stanza.yaml`,
      `${FOLDER}/styles/default.yaml`,
    ]);
    expect(world.files.get(`${FOLDER}/stanza.yaml`)).toContain("title: 'My Report'");
    expect(world.commands).toEqual(['vscode.openWith', 'stanza.editStyles']);
    // Back to document leads to the first document (ADR 0107).
    expect(world.commandArgs[1]).toEqual([
      { from: `file://${FOLDER}/documents/my-report.stanza.md` },
    ]);
    const [uri, viewType] = world.commandArgs[0] ?? [];
    expect((uri as { path: string }).path).toBe(`${FOLDER}/documents/my-report.stanza.md`);
    expect(viewType).toBe('stanza.editor');
    expect(world.errors).toEqual([]);
  });

  it('suggests the name of the folder as the title, and wants a title', async () => {
    await run();
    expect(world.inputOptions?.value).toBe('p');
    expect(world.inputOptions?.validateInput?.('  ')).toBe('A title is needed.');
    expect(world.inputOptions?.validateInput?.('Report')).toBeUndefined();
  });

  it('does nothing when the folder or the title is not given', async () => {
    world.dialogFolder = undefined;
    await run();
    expect(world.files.size).toBe(0);
    world.dialogFolder = FOLDER;
    world.inputValue = undefined;
    await run();
    expect(world.files.size).toBe(0);
    expect(world.commands).toEqual([]);
  });

  it('keeps an AGENTS.md that is in the folder, writes the project, and says so', async () => {
    world.files.set(`${FOLDER}/AGENTS.md`, 'My own rules.\n');
    await run();
    expect(world.files.get(`${FOLDER}/AGENTS.md`)).toBe('My own rules.\n');
    expect(world.files.has(`${FOLDER}/stanza.yaml`)).toBe(true);
    expect(world.infos).toEqual([expect.stringContaining('AGENTS.md already')]);
    expect(world.errors).toEqual([]);
  });

  it('writes nothing and says why when the folder has a project already', async () => {
    world.files.set(`${FOLDER}/stanza.yaml`, 'stanza-format: 1\n');
    await run();
    expect(world.files.size).toBe(1);
    expect(world.errors).toHaveLength(1);
    expect(world.errors[0]).toContain('stanza.yaml');
    expect(world.commands).toEqual([]);
  });

  it('says so when the files cannot be written', async () => {
    world.failWrites = true;
    await run();
    expect(world.errors[0]).toContain('could not be written');
    expect(world.errors[0]).toContain('EBUSY');
  });

  it('leaves a project from before the rename alone', async () => {
    world.files.set(`${FOLDER}/phrase.yaml`, '');
    await run();
    expect(world.files.size).toBe(1);
    expect(world.errors).toEqual([expect.stringContaining('stanza migrate')]);
  });

  it('opens a folder that is not in the window, where the document and the styles then open', async () => {
    world.outsideWorkspace = true;
    world.workspaceFolders = [];
    await run();
    expect(world.commands).toEqual(['vscode.openFolder']);
    expect(world.commandArgs[0]?.[1]).toEqual({ forceNewWindow: false });

    world.outsideWorkspace = false;
    world.workspaceFolders = [FOLDER];
    await openWaitingDocument(state);
    expect(world.commands.slice(1)).toEqual(['vscode.openWith', 'stanza.editStyles']);
    await openWaitingDocument(state);
    expect(world.commands).toHaveLength(3);
  });

  it('opens the folder in a window of its own when this one has a folder, and waits for it', async () => {
    world.outsideWorkspace = true;
    world.workspaceFolders = ['/w/other'];
    await run();
    expect(world.commandArgs[0]?.[1]).toEqual({ forceNewWindow: true });
    await openWaitingDocument(state);
    expect(world.commands).toEqual(['vscode.openFolder']);
  });
});
