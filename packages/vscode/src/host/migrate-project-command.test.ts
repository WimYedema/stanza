import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  MIGRATE_PROJECT_COMMAND,
  offerMigrationOnStart,
  registerMigrateProject,
} from './migrate-project-command.js';
import { reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const OLD = '/w/p/documents/one.stanza.md';
const NEW = '/w/p/documents/one.k.md';

const files = (root = '/w/p'): void => {
  world.files.set(`${root}/stanza.yaml`, 'stanza-format: 1\ntitle: P\nstylesheet: s.yaml\n');
  world.files.set(`${root}/s.yaml`, 'stanza-format: 1\n');
  world.files.set(
    `${root}/documents/one.stanza.md`,
    '---\nstanza-format: 1\ntitle: "One"\n---\n\n<!-- stanza: #aaaaaaaaaa -->\n# One\n',
  );
};

const run = async (): Promise<void> => {
  await world.commandHandlers.get(MIGRATE_PROJECT_COMMAND)?.();
};

beforeEach(() => {
  reset({}, '/w/p/none.k.md', '');
  registerMigrateProject();
});

describe('Stanza: Migrate Project (ADR 0208)', () => {
  it('gives the files their new names, and opens the one in front under its new name', async () => {
    files();
    const tab = { input: new vscode.TabInputCustom(vscode.Uri.file(OLD), 'stanza.document') };
    world.openTabs = [tab];
    world.activeTab = tab;
    await run();
    expect([...world.files.keys()].sort()).toEqual([NEW, '/w/p/keimeno.yaml', '/w/p/s.yaml']);
    expect(world.files.get(NEW)).toBe(
      '---\nkeimeno-format: 1\ntitle: "One"\n---\n\n<!-- keimeno: #aaaaaaaaaa -->\n# One\n',
    );
    expect(world.infos).toEqual([expect.stringContaining('migrated 3 files in p')]);
    expect(world.openTabs).toEqual([]);
    expect(world.commands).toContain('vscode.open');
  });

  it('writes nothing while a file of the project has unsaved changes', async () => {
    files();
    const file = await vscode.workspace.openTextDocument(vscode.Uri.file(OLD));
    (file as unknown as { isDirty: boolean }).isDirty = true;
    await run();
    expect(world.files.has(OLD)).toBe(true);
    expect(world.files.has('/w/p/keimeno.yaml')).toBe(false);
    expect(world.errors).toEqual([expect.stringContaining('1 file in p has changes')]);
  });

  it('says why when a new name is taken, and writes nothing', async () => {
    files();
    world.files.set(NEW, 'mine');
    await run();
    expect(world.files.get(NEW)).toBe('mine');
    expect(world.files.has('/w/p/keimeno.yaml')).toBe(false);
    expect(world.errors).toEqual([expect.stringContaining('documents/one.k.md')]);
  });

  it('is offered when an old project is opened, and writes nothing until it is chosen', async () => {
    files();
    await offerMigrationOnStart();
    expect(world.warnings).toEqual([expect.stringContaining('is from an older version')]);
    expect(world.files.has(OLD)).toBe(true);
    world.warningChoice = 'Migrate Project';
    await offerMigrationOnStart();
    expect(world.files.has(NEW)).toBe(true);
  });

  it('is not offered for a file of another tool, or a stylesheet, with that name', async () => {
    world.files.set('/w/p/styles/stanza.yaml', 'stanza-format: 1\n');
    world.files.set('/w/p/stanza.yaml', 'name: other\n');
    await offerMigrationOnStart();
    expect(world.warnings).toEqual([]);
  });
});
