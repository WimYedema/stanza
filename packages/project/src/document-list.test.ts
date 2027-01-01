import { describe, expect, it } from 'vitest';
import { parseProject } from '@stanza/format';
import { initializeDocumentList } from './document-list.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';

describe('initializing the document list', () => {
  it('uses discovery order, skips excluded directories and leaves document content untouched', async () => {
    const files = {
      ...exampleProject(),
      'z.k.md': 'not read',
      '.hidden/hidden.k.md': 'not listed',
      'node_modules/other.k.md': 'not listed',
    };
    const storage = memoryStorage(files);
    expect(await initializeDocumentList(storage)).toMatchObject({ ok: true });
    expect([...storage.texts.keys()]).toEqual(['keimeno.yaml']);
    const text = storage.texts.get('keimeno.yaml') ?? '';
    expect(parseProject(text).settings.documents).toEqual([
      { kind: 'document', path: 'documents/introduction.k.md' },
      { kind: 'document', path: 'documents/reference.k.md' },
      { kind: 'document', path: 'z.k.md' },
    ]);
    expect(storage.reads.every((path) => path === 'keimeno.yaml')).toBe(true);
    const again = memoryStorage({ ...files, 'keimeno.yaml': text });
    expect(await initializeDocumentList(again)).toMatchObject({ ok: false });
    expect(again.texts.size).toBe(0);
  });

  it('does not write if discovery fails or the project changes during discovery', async () => {
    const files = exampleProject();
    const storage = memoryStorage(files);
    storage.list = () => Promise.reject(new Error('Cannot list directory'));
    await expect(initializeDocumentList(storage)).rejects.toThrow('Cannot list');
    expect(storage.texts.size).toBe(0);
    const changed = memoryStorage(files);
    const read = changed.readText.bind(changed);
    let reads = 0;
    changed.readText = (path) =>
      path === 'keimeno.yaml' && reads++ > 0
        ? Promise.resolve(`${files[path] ?? ''}# newer\n`)
        : read(path);
    await expect(initializeDocumentList(changed)).rejects.toThrow('changed');
    expect(changed.texts.size).toBe(0);
  });
});
