import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseDocument, serializeDocument } from '@stanza/format';
import { buildProject } from './build.js';
import { projectHints } from './document-hints.js';
import { loadProject } from './load.js';
import { diskProject, memoryStorage } from './memory-storage.testing.js';

const LEARN = 'documents/learn-stanza.k.md';
const shipped = diskProject(fileURLToPath(new URL('../../vscode/media/tutorial', import.meta.url)));

/** The first part as a reader leaves it who did all its steps (B-550). */
const solved = (text: string): string =>
  [
    ['We wirte this', 'We write this'],
    [
      '| Invite the speakers | Bob |\n',
      '| Invite the speakers | Bob |\n| Order the coffee | Cleo |\n',
    ],
    ['Who does what is in\n', 'Who does what is in ![Table](keimeno:number:bnwwhztd8z)\n'],
    [
      '<!-- keimeno: .practice -->\nBefore the day',
      '<!-- keimeno: #aaaaaaaaaa -->\n## Before the day',
    ],
  ].reduce((made, [from = '', to = '']) => {
    expect(made).toContain(from);
    return made.replace(from, to);
  }, text);

/** The tutorial in the extension (ADR 0222) is a project like any other, and has to stay right. */
describe.each([
  ['as it comes', shipped.files],
  ['with its steps done', { ...shipped.files, [LEARN]: solved(shipped.files[LEARN] ?? '') }],
])('the tutorial, %s', (_, files) => {
  const storage = memoryStorage(files, [], shipped.binary);

  it('has no findings and no hints', async () => {
    const loaded = await loadProject(storage);
    expect(loaded.diagnostics).toEqual([]);
    expect(loaded.documents.length).toBe(2);
    expect(await projectHints(storage, loaded)).toEqual([]);
  });

  it('is in the normal form', () => {
    for (const [path, text] of Object.entries(files)) {
      if (!path.endsWith('.k.md')) continue;
      expect(serializeDocument(parseDocument(text).document), path).toBe(text);
    }
  });

  it('builds a Word file of each part', async () => {
    const built = await buildProject(storage, {
      outDir: 'build',
      timestamp: new Date('2026-03-04T05:06:07Z'),
    });
    expect(built.diagnostics).toEqual([]);
    expect(built.written).toHaveLength(2);
  });
});
