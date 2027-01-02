import { describe, expect, it } from 'vitest';
import { formatProject } from './format.js';
import { loadProject } from './load.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';
import { addDocument } from './new-document.js';

const INTRODUCTION = 'documents/introduction.k.md';

/** The example project with one file of a newer Stanza, which holds what this one does not know. */
function withNewer(path: string): Record<string, string> {
  const files = exampleProject();
  const text = (files[path] ?? '').replace(/^keimeno-format: \d+$/m, 'keimeno-format: 9\nlater: x');
  return { ...files, [path]: text };
}

const randomBytes = (): Uint8Array => new Uint8Array(10).fill(7);

describe('a project of a newer Stanza (ADR 0209)', () => {
  it.each(['keimeno.yaml', 'styles/default.yaml'])(
    'is not read and not written when that is %s',
    async (path) => {
      const files: Record<string, string> = {
        ...withNewer(path),
        ...(path === 'keimeno.yaml' ? { 'types/risk.yaml': 'later: x\n' } : {}),
      };
      const loaded = await loadProject(memoryStorage(files));
      expect(loaded.diagnostics).toMatchObject([{ file: path, code: 'newer-format' }]);

      const storage = memoryStorage({
        ...withNewer(path),
        [INTRODUCTION]: `${files[INTRODUCTION] ?? ''}\n\n\nMore.\n`,
      });
      const formatted = await formatProject(storage, { check: false });
      expect(formatted.diagnostics).toMatchObject([{ file: path, code: 'newer-format' }]);
      expect(await addDocument(storage, { title: 'New', randomBytes })).toEqual({
        ok: false,
        reason: 'project',
      });
      expect(storage.texts.size).toBe(0);
    },
  );

  it('keeps the other documents open when only one document is newer', async () => {
    const storage = memoryStorage(withNewer(INTRODUCTION));
    const loaded = await loadProject(storage);
    expect(loaded.diagnostics).toMatchObject([{ file: INTRODUCTION, code: 'newer-format' }]);
    expect(loaded.documents).toHaveLength(2);
    await formatProject(storage, { check: false });
    expect(storage.texts.has(INTRODUCTION)).toBe(false);
  });
});
