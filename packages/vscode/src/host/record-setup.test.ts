import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { DataStep } from '@stanza/format';
import { restoreProjectFiles, writeProjectFilesKept } from './record-setup.js';
import { reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const ROOT = '/w/p';
const root = vscode.Uri.file(ROOT);
const PROJECT = 'stanza-format: 1\nstylesheet: styles/default.yaml\n';

/** The step that adds the type `pump` with one text field. */
const addPump = (label: string): readonly DataStep[] => [
  {
    part: { part: 'record-type', recordType: 'pump' },
    change: { kind: 'add', value: { label, fields: { name: { type: 'text' } } } },
  },
];

beforeEach(() => {
  reset({ [`${ROOT}/stanza.yaml`]: PROJECT }, `${ROOT}/documents/a.stanza.md`, '');
});

describe('a change of the type files that can be taken back (ADR 0145)', () => {
  it('removes the type file it made when it is taken back (B-441)', async () => {
    const written = await writeProjectFilesKept(root, () => addPump('Pump'));
    if ('refused' in written) throw new Error(written.refused);
    expect(world.files.get(`${ROOT}/types/pump.yaml`)).toContain('label: Pump');
    expect(await restoreProjectFiles(root, written.files)).toBeUndefined();
    expect(world.files.has(`${ROOT}/types/pump.yaml`)).toBe(false);
  });

  it('writes again a type that nothing uses, and puts it back when taken back (B-441)', async () => {
    const first = await writeProjectFilesKept(root, () => addPump('Pump'));
    if ('refused' in first) throw new Error(first.refused);
    const before = world.files.get(`${ROOT}/types/pump.yaml`);
    // Without being told it may, the type is there already.
    expect(await writeProjectFilesKept(root, () => addPump('Pump 2'))).toEqual({
      refused: 'The record type "pump" is there already.',
    });
    const again = await writeProjectFilesKept(root, () => addPump('Pump 2'), 'pump');
    if ('refused' in again) throw new Error(again.refused);
    expect(world.files.get(`${ROOT}/types/pump.yaml`)).toContain("label: 'Pump 2'");
    expect(await restoreProjectFiles(root, again.files)).toBeUndefined();
    expect(world.files.get(`${ROOT}/types/pump.yaml`)).toBe(before);
  });
});
