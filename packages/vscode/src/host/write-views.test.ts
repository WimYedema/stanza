import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { loadProject, type ProjectStorage } from '@stanza/project';
import { writtenViewsText } from './write-views.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const ROOT = fileURLToPath(new URL('../../../../examples/risk-register/', import.meta.url));
const REGISTER = 'documents/register.stanza.md';

/** The example project, read from disk, with the register's text replaced. */
const storage = (register: string): ProjectStorage => ({
  readText: (path) =>
    path === REGISTER
      ? Promise.resolve(register)
      : Promise.resolve(readFileSync(join(ROOT, path), 'utf8').replace(/\r\n/g, '\n')),
  readBytes: (path) => Promise.resolve(new Uint8Array(readFileSync(join(ROOT, path)))),
  list: (directory) =>
    Promise.resolve(
      readdirSync(join(ROOT, directory)).map((name) => ({
        name,
        directory: statSync(join(ROOT, directory, name)).isDirectory(),
      })),
    ),
  writeFile: () => Promise.reject(new Error('read only')),
  writeText: () => Promise.reject(new Error('read only')),
});

const register = readFileSync(join(ROOT, REGISTER), 'utf8').replace(/\r\n/g, '\n');
/** The register without the rows written under its views. */
const bare = register.replace(/\n<!-- stanza: written -->\n(\|[^\n]*\n)+/g, '');

describe('the rows of the views written by the editor (ADR 0120)', () => {
  it('are written from the project as it was read, and are then unchanged', async () => {
    expect(bare).not.toContain('stanza: written');
    const loaded = await loadProject(storage(bare));
    expect(loaded.diagnostics.filter((d) => d.code === 'view-out-of-date')).toHaveLength(5);
    expect(writtenViewsText(bare, REGISTER, loaded)).toEqual({ kind: 'changed', text: register });
    expect(writtenViewsText(register, REGISTER, loaded)).toEqual({ kind: 'unchanged' });
  });

  it('leave a document that is not in normal form alone', async () => {
    const loaded = await loadProject(storage(register));
    expect(writtenViewsText(register.replace('\n# ', '\n\n\n# '), REGISTER, loaded)).toEqual({
      kind: 'refused',
    });
  });
});
