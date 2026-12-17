import { describe, expect, it, vi } from 'vitest';
import { formatProject, type ProjectStorage } from '@stanza/project';
import { overlayStorage } from './palette-commands.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const PROJECT = "stanza-format: 1\ntitle: 'Project'\nstylesheet: 'styles/default.yaml'\n";
const SAVED = '---\nstanza-format: 1\ntitle: "T"\n---\n\n# Saved\n';
/** What the buffer holds: not canonical, and a heading without an ID. */
const OPEN = '---\nstanza-format: 1\ntitle: "T"\n---\n# Open\nSome   text.\n';

function memory(): { storage: ProjectStorage; writes: string[] } {
  const files = new Map([
    ['stanza.yaml', PROJECT],
    ['documents/one.stanza.md', SAVED],
  ]);
  const writes: string[] = [];
  const storage: ProjectStorage = {
    readText: (path) => {
      const text = files.get(path);
      return text === undefined ? Promise.reject(new Error(path)) : Promise.resolve(text);
    },
    readBytes: (path) => Promise.reject(new Error(path)),
    list: (directory) =>
      Promise.resolve(
        directory === ''
          ? [
              { name: 'stanza.yaml', directory: false },
              { name: 'documents', directory: true },
            ]
          : directory === 'documents'
            ? [{ name: 'one.stanza.md', directory: false }]
            : [],
      ),
    writeFile: (path) => {
      writes.push(path);
      return Promise.resolve();
    },
    writeText: (path) => {
      writes.push(path);
      return Promise.resolve();
    },
  };
  return { storage, writes };
}

describe('Stanza: Format and Stanza: Assign IDs (B-53)', () => {
  it('format the open text of the document, and write nothing to the disk', async () => {
    const { storage: base, writes } = memory();
    const { storage, written } = overlayStorage(base, 'documents/one.stanza.md', OPEN);
    const result = await formatProject(storage, {
      check: false,
      files: ['documents/one.stanza.md'],
      generateId: () => 'k7m2q9x4zb',
    });
    expect(writes).toEqual([]);
    expect(result.files.find((file) => file.path === 'documents/one.stanza.md')?.assigned).toBe(1);
    const after = written.get('documents/one.stanza.md') ?? '';
    expect(after).toContain('<!-- stanza: #k7m2q9x4zb -->\n# Open');
    expect(after).not.toContain('Saved');
  });

  it('refuse to write anything else', async () => {
    const { storage: base } = memory();
    const { storage } = overlayStorage(base, 'documents/one.stanza.md', OPEN);
    await expect(storage.writeFile('build/one.docx', new Uint8Array())).rejects.toThrow(
      'does not write build/one.docx',
    );
  });
});
