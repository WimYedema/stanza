import { describe, expect, it } from 'vitest';
import { nodeIdFromRandomBytes, plainCell, type Document } from '@stanza/core';
import { exportDocx } from '@stanza/export-docx';
import { loadProject } from './load.js';
import { memoryStorage, type MemoryStorage } from './memory-storage.testing.js';
import { describeImport, importWordDocument } from './import-word.js';
import { bytes, counting, project, projectFiles } from './new-project.testing.js';
import { parseProject } from '@stanza/format';

const text = (value: string, marks: readonly { type: 'strong' }[] = []) =>
  ({ type: 'text', text: value, marks }) as const;

/** A Word file made by the exporter, which holds a heading, a paragraph and a table. */
async function wordFile(storage: MemoryStorage): Promise<Uint8Array> {
  const loaded = await loadProject(storage);
  if (loaded.stylesheet === undefined) throw new Error('No stylesheet.');
  const document: Document = {
    meta: { title: 'Threat Model', fields: {} },
    blocks: [
      {
        type: 'heading',
        level: 1,
        id: nodeIdFromRandomBytes(bytes(50)()),
        content: [text('Scope')],
      },
      { type: 'paragraph', content: [text('Some '), text('strong', [{ type: 'strong' }])] },
      {
        type: 'table',
        id: nodeIdFromRandomBytes(bytes(51)()),
        header: [plainCell([text('A')])],
        rows: [[plainCell([text('1')])]],
      },
    ],
  };
  const result = await exportDocx(document, loaded.stylesheet, {
    timestamp: new Date('2026-01-01T00:00:00Z'),
  });
  if (result.bytes === undefined) throw new Error('The export failed.');
  return result.bytes;
}

describe('importWordDocument', () => {
  it('appends an imported document to an explicit list', async () => {
    const files = await projectFiles();
    const storage = memoryStorage({
      ...files,
      'keimeno.yaml': `${files['keimeno.yaml'] ?? ''}documents: [documents/my-report.k.md]\n`,
    });
    const result = await importWordDocument(storage, await wordFile(storage), {
      name: 'Notes',
      randomBytes: counting(20),
    });
    expect(result.ok).toBe(true);
    expect(parseProject(storage.texts.get('keimeno.yaml') ?? '').settings.documents).toEqual([
      { kind: 'document', path: 'documents/my-report.k.md' },
      { kind: 'document', path: 'documents/notes.k.md' },
    ]);
  });
  it('writes the content as a new document, with IDs, and reports', async () => {
    const storage = await project();
    const result = await importWordDocument(storage, await wordFile(storage), {
      name: 'Threat Model',
      randomBytes: counting(20),
    });
    expect(result).toMatchObject({ ok: true, document: 'documents/threat-model.k.md' });
    const written = storage.texts.get('documents/threat-model.k.md') ?? '';
    expect(written).toContain('# 1 Scope');
    expect(written).toContain('Some **strong**');
    expect(written).toContain('| A |');
    expect(written).toMatch(/<!-- keimeno: #[0-9a-z]{10} -->\n# 1 Scope/);
    if (!result.ok) throw new Error(result.message);
    // The number that the exporter wrote into the heading is text now, and the report says so.
    expect(result.report.diagnostics.map((d) => d.code)).toContain('heading-number');
  });

  it('gives a document that loads in the project without errors', async () => {
    const storage = await project();
    const word = await wordFile(storage);
    const result = await importWordDocument(storage, word, {
      name: 'a',
      randomBytes: counting(20),
    });
    if (!result.ok) throw new Error(result.message);
    expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(result.assigned).toBe(2);
    const again = await loadProject(
      memoryStorage({ ...(await projectFiles()), ...Object.fromEntries(storage.texts) }),
    );
    expect(again.diagnostics).toEqual([]);
  });

  it('takes the title from the Word file, else from its name', async () => {
    const storage = await project();
    const word = await wordFile(storage);
    await importWordDocument(storage, word, { name: 'whatever', randomBytes: counting(20) });
    expect(storage.texts.get('documents/whatever.k.md')).toContain('title: "Threat Model"');
  });

  it('never writes over a document, and numbers the name instead', async () => {
    const storage = await project();
    const word = await wordFile(storage);
    const options = { name: 'My Report', randomBytes: counting(20) };
    const first = await importWordDocument(storage, word, options);
    expect(first).toMatchObject({ ok: true, document: 'documents/my-report-2.k.md' });
    expect(storage.texts.has('documents/my-report.k.md')).toBe(false);
  });

  it('makes a reference to a heading a link to an ID that the project does not have (ADR 0220)', async () => {
    const storage = await project();
    const { stylesheet } = await loadProject(storage);
    if (stylesheet === undefined) throw new Error('No stylesheet.');
    const id = nodeIdFromRandomBytes(bytes(50)());
    const exported = await exportDocx(
      {
        meta: { title: 'Linked', fields: {} },
        blocks: [
          { type: 'heading', level: 1, id, content: [text('Scope')] },
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'above', marks: [{ type: 'link', href: `#${id}` }] }],
          },
        ],
      },
      stylesheet,
      { timestamp: new Date('2026-01-01T00:00:00Z') },
    );
    if (exported.bytes === undefined) throw new Error('The export failed.');
    // The first candidate is the ID of the heading of the first document.
    const result = await importWordDocument(storage, exported.bytes, {
      name: 'a',
      randomBytes: counting(10),
    });
    if (!result.ok) throw new Error(result.message);
    const written = storage.texts.get('documents/a.k.md') ?? '';
    expect(written).toContain('<!-- keimeno: #123456789b -->');
    expect(written).toContain('[above](#123456789b)');
    expect(written).not.toContain('#123456789a');
    expect(result.assigned).toBe(1);
    expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('does not use an ID that the project has', async () => {
    const storage = await project();
    const word = await wordFile(storage);
    // The first candidate is the ID of the heading of the first document.
    const result = await importWordDocument(storage, word, {
      name: 'a',
      randomBytes: counting(10),
    });
    if (!result.ok) throw new Error(result.message);
    const written = storage.texts.get('documents/a.k.md') ?? '';
    expect(written).not.toContain('#123456789a');
    expect(written).toContain('#123456789b');
  });

  it('refuses a file that is not a DOCX, and writes nothing', async () => {
    const storage = await project();
    const result = await importWordDocument(storage, new TextEncoder().encode('no'), {
      name: 'a',
      randomBytes: bytes(20),
    });
    expect(result).toMatchObject({ ok: false, reason: 'not-a-docx' });
    expect(storage.texts.size).toBe(0);
  });

  it('refuses a folder that has no project in order', async () => {
    const storage = memoryStorage({});
    const result = await importWordDocument(storage, new Uint8Array(), {
      name: 'a',
      randomBytes: bytes(20),
    });
    expect(result).toMatchObject({ ok: false, reason: 'no-project' });
  });
});

describe('describeImport', () => {
  it('writes a line for every diagnostic, with its count and places, and the styles', () => {
    const lines = describeImport({
      diagnostics: [
        {
          severity: 'warning',
          code: 'x',
          message: 'Something was changed.',
          count: 3,
          places: ['paragraph 2'],
        },
        { severity: 'info', code: 'y', message: 'Something was left out.', count: 1, places: [] },
      ],
      styles: [{ word: 'heading 1', as: 'heading-1', count: 2 }],
    });
    expect(lines).toEqual([
      'warning: Something was changed. (3 times) Where: paragraph 2.',
      'info: Something was left out.',
      'Word styles used: heading 1 as heading-1 (2).',
    ]);
  });
});
