import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { EDIT_STYLES_COMMAND, registerEditStyles } from './edit-styles-command.js';
import { reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const PROJECT = `keimeno-format: 1
title: 'Project'
stylesheet: 'styles/default.yaml'
`;
const DOCUMENT = '/w/p/documents/one.k.md';

const files = (extra: Record<string, string> = {}): Record<string, string> => ({
  '/w/p/keimeno.yaml': PROJECT,
  '/w/p/styles/default.yaml': 'keimeno-format: 1\n',
  [DOCUMENT]: '---\nkeimeno-format: 1\n---\n',
  ...extra,
});

async function run(...args: unknown[]): Promise<void> {
  registerEditStyles(askActive);
  const handler = world.commandHandlers.get(EDIT_STYLES_COMMAND);
  if (handler === undefined) throw new Error('The command is not registered.');
  await (handler as (...given: unknown[]) => Promise<void>)(...args);
}

let askActive = (): boolean => false;

beforeEach(() => {
  reset(files(), DOCUMENT, '');
  askActive = () => false;
});

describe('Stanza: Edit Styles', () => {
  it('opens the stylesheet of the project of the editor in front, in the style editor', async () => {
    world.activeTab = {
      input: new vscode.TabInputCustom(vscode.Uri.file(DOCUMENT), 'stanza.editor'),
    };
    await run();
    expect(world.commands).toEqual(['vscode.openWith']);
    const [uri, viewType] = world.commandArgs[0] ?? [];
    expect((uri as { path: string }).path).toBe('/w/p/styles/default.yaml');
    expect(viewType).toBe('stanza.styles');
  });

  it('opens the stylesheet for the layout of a document (ADR 0207)', async () => {
    await run({ layout: 'page-cover', from: vscode.Uri.file(DOCUMENT).toString() });
    expect(world.commands).toEqual(['vscode.openWith']);
    expect(world.errors).toEqual([]);
  });

  it('works from a text editor too', async () => {
    world.activeTab = {
      input: new vscode.TabInputText(vscode.Uri.file('/w/p/styles/default.yaml')),
    };
    await run();
    expect(world.commands).toEqual(['vscode.openWith']);
  });

  it('starts from the only project of the workspace when no file is in front', async () => {
    await run();
    expect(world.commands).toEqual(['vscode.openWith']);
    expect((world.commandArgs[0]?.[0] as { path: string }).path).toBe('/w/p/styles/default.yaml');
  });

  it('asks which project when there are several', async () => {
    reset(
      files({
        '/w/q/keimeno.yaml': PROJECT,
        '/w/q/styles/default.yaml': 'keimeno-format: 1\n',
      }),
      DOCUMENT,
      '',
    );
    await run();
    expect(world.commands).toEqual(['vscode.openWith']);
  });

  it('opens the stylesheet whether or not it is given a style to select', async () => {
    await run({ kind: 'table-style', name: 'table' });
    await run({ kind: 'color', name: 5 });
    await run('table');
    expect(world.commands).toEqual(['vscode.openWith', 'vscode.openWith', 'vscode.openWith']);
  });

  it('asks the document editor in front for the style at its cursor, when given none', async () => {
    const asked = vi.fn(() => true);
    askActive = asked;
    await run();
    expect(asked).toHaveBeenCalledOnce();
    expect(world.commands).toEqual([]);
    await run({ kind: 'table-style', name: 'table' });
    expect(asked).toHaveBeenCalledOnce();
    expect(world.commands).toEqual(['vscode.openWith']);
  });

  it('opens from the document a document editor names, without asking it again', async () => {
    const asked = vi.fn(() => true);
    askActive = asked;
    await run({ from: vscode.Uri.file(DOCUMENT).toString() });
    expect(asked).not.toHaveBeenCalled();
    expect(world.commands).toEqual(['vscode.openWith']);
  });

  it('says so when there is no project', async () => {
    reset({}, DOCUMENT, '');
    await run();
    expect(world.commands).toEqual([]);
    expect(world.errors).toEqual([expect.stringContaining('there is no project here')]);
  });

  it('says what is wrong with a project that has an error', async () => {
    reset(files({ '/w/p/keimeno.yaml': 'keimeno-format: 1\n' }), DOCUMENT, '');
    world.activeTab = {
      input: new vscode.TabInputText(vscode.Uri.file(DOCUMENT)),
    };
    await run();
    expect(world.commands).toEqual([]);
    expect(world.errors[0]).toContain('The project has errors');
  });
});
