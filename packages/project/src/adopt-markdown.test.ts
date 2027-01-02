import { describe, expect, it } from 'vitest';
import { adoptMarkdownDocument } from './adopt-markdown.js';
import { describeImport } from './import-word.js';
import { parseProject } from '@stanza/format';
import { loadProject } from './load.js';
import { memoryStorage } from './memory-storage.testing.js';
import { bytes, counting, project, projectFiles } from './new-project.testing.js';

const SOURCE =
  '# Notes\n\nSome *text* and a [link][a].\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n[a]: https://example.com\n';

describe('adoptMarkdownDocument', () => {
  it('appends an adopted document to an explicit list', async () => {
    const files = await projectFiles();
    const storage = memoryStorage({
      ...files,
      'keimeno.yaml': `${files['keimeno.yaml'] ?? ''}documents: [documents/my-report.k.md]\n`,
    });
    const result = await adoptMarkdownDocument(storage, SOURCE, {
      name: 'Notes',
      randomBytes: counting(20),
    });
    expect(result.ok).toBe(true);
    expect(parseProject(storage.texts.get('keimeno.yaml') ?? '').settings.documents).toEqual([
      { kind: 'document', path: 'documents/my-report.k.md' },
      { kind: 'document', path: 'documents/notes.k.md' },
    ]);
  });
  it('writes the Markdown as a new document, with IDs, and reports', async () => {
    const storage = await project();
    const result = await adoptMarkdownDocument(storage, `${SOURCE}\n> quoted\n`, {
      name: 'Team Notes',
      randomBytes: counting(20),
    });
    expect(result).toMatchObject({ ok: true, document: 'documents/team-notes.k.md' });
    if (!result.ok) throw new Error(result.message);
    const written = storage.texts.get('documents/team-notes.k.md') ?? '';
    expect(written).toContain('title: "Notes"');
    // The page of a new project shows the title, so the heading is not in the text (ADR 0219).
    expect(written).not.toContain('# Notes');
    expect(written).toContain('Some *text* and a [link](https://example.com).');
    expect(result.assigned).toBe(1);
    expect(result.report.diagnostics.map((d) => d.code)).toEqual([
      'blockquote-unsupported',
      'title-from-heading',
      'title-heading-left-out',
      'reference-links',
    ]);
  });

  it('gives a document that loads in the project without errors', async () => {
    const storage = await project();
    const result = await adoptMarkdownDocument(storage, SOURCE, {
      name: 'a',
      randomBytes: counting(20),
    });
    if (!result.ok) throw new Error(result.message);
    expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const again = await loadProject(
      memoryStorage({ ...(await projectFiles()), ...Object.fromEntries(storage.texts) }),
    );
    expect(again.diagnostics).toEqual([]);
  });

  it('takes the title from the front matter, else the first heading, else the name of the file', async () => {
    const storage = await project();
    const options = { name: 'whatever', randomBytes: counting(20) };
    await adoptMarkdownDocument(storage, '---\ntitle: Real title\n---\n\nText\n', options);
    expect(storage.texts.get('documents/whatever.k.md')).toContain('title: "Real title"');
    await adoptMarkdownDocument(storage, 'Text\n', { ...options, name: 'Plan' });
    expect(storage.texts.get('documents/plan.k.md')).toContain('title: "Plan"');
  });

  it('keeps the heading where the page template shows no title', async () => {
    const files = await projectFiles();
    const sheet = files['styles/default.yaml'] ?? '';
    const plain = sheet.replace(/^ {4}title-block:\n(?: {6}.*\n)+/gm, '');
    expect(plain).not.toBe(sheet);
    const storage = memoryStorage({ ...files, 'styles/default.yaml': plain });
    await adoptMarkdownDocument(storage, SOURCE, { name: 'a', randomBytes: counting(20) });
    const written = storage.texts.get('documents/a.k.md') ?? '';
    expect(written).toContain('title: "Notes"');
    expect(written).toContain('# Notes');
  });

  it('never writes over a document, and numbers the name instead', async () => {
    const storage = await project();
    const options = { name: 'My Report', randomBytes: counting(20) };
    const result = await adoptMarkdownDocument(storage, SOURCE, options);
    expect(result).toMatchObject({ ok: true, document: 'documents/my-report-2.k.md' });
    expect(storage.texts.has('documents/my-report.k.md')).toBe(false);
  });

  it('refuses a file that is a Stanza document already, and writes nothing', async () => {
    const storage = await project();
    const result = await adoptMarkdownDocument(
      storage,
      '---\nkeimeno-format: 1\ntitle: T\n---\n\nText\n',
      { name: 'a', randomBytes: bytes(20) },
    );
    expect(result).toMatchObject({ ok: false, reason: 'already-stanza' });
    expect(storage.texts.size).toBe(0);
  });

  it('refuses a folder that has no project in order', async () => {
    const result = await adoptMarkdownDocument(memoryStorage({}), SOURCE, {
      name: 'a',
      randomBytes: bytes(20),
    });
    expect(result).toMatchObject({ ok: false, reason: 'no-project' });
  });

  it('is described in lines like the Word import', async () => {
    const storage = await project();
    const result = await adoptMarkdownDocument(storage, '> q\n\n<div>x</div>\n', {
      name: 'a',
      randomBytes: counting(20),
    });
    if (!result.ok) throw new Error(result.message);
    expect(describeImport(result.report)).toEqual([
      'warning: Raw HTML blocks, comments included, were left out. Where: line 3.',
      'info: Block quotes were written as ordinary blocks. Where: line 1.',
    ]);
  });
});
