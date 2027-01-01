import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UNLOCK_TABLE_COMMAND, registerUnlockTable } from './unlock-table-command.js';
import { reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

async function run(toggled: boolean): Promise<void> {
  registerUnlockTable(() => toggled);
  const handler = world.commandHandlers.get(UNLOCK_TABLE_COMMAND);
  if (handler === undefined) throw new Error('The command is not registered.');
  await (handler as () => Promise<void>)();
}

beforeEach(() => {
  reset({}, '/w/p/documents/one.stanza.md', '');
});

describe('Stanza: Unlock or Lock Table', () => {
  it('asks the editor in front, and says what to do when there is none', async () => {
    await run(true);
    expect(world.infos).toEqual([]);
    await run(false);
    expect(world.infos).toEqual([expect.stringContaining('select a table')]);
  });
});
