import { strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { COVER_PRESETS, TITLE_BLOCK, checkDocumentText, parseStylesheet } from '@stanza/format';
import { buildProject } from './build.js';
import { adoptMarkdownDocument } from './adopt-markdown.js';
import { loadProject } from './load.js';
import { memoryStorage } from './memory-storage.testing.js';
import { AGENT_INSTRUCTIONS } from './agent-instructions.js';
import { createProject, createProjectAround, slugOf } from './new-project.js';

/** YAML lines indented by a number of spaces. */
const indent = (text: string, spaces: number): string =>
  text
    .split('\n')
    .map((line) => `${' '.repeat(spaces)}${line}`)
    .join('\n');

const randomBytes = (): Uint8Array => Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

/** What a project holds after `createProject`, as a project in memory. */
async function created(title: string, existing: Record<string, string> = {}) {
  const storage = memoryStorage(existing);
  const result = await createProject(storage, { title, randomBytes });
  return { storage, result, files: Object.fromEntries(storage.texts) };
}

describe('slugOf', () => {
  it.each([
    ['My Report', 'my-report'],
    ['  Café: Menü & more!  ', 'cafe-menu-more'],
    ['日本語', '日本語'],
    ['!?', 'document'],
    ['CON', 'con-document'],
    ['', 'document'],
    ['A'.repeat(60), 'a'.repeat(40)],
  ])('makes %j into %j', (title, slug) => {
    expect(slugOf(title)).toBe(slug);
  });
});

describe('createProject', () => {
  it('writes the project file, the default stylesheet and a first document', async () => {
    const { result, files } = await created('My Report');
    expect(result).toEqual({
      ok: true,
      files: ['keimeno.yaml', 'styles/default.yaml', 'documents/my-report.k.md'],
      document: 'documents/my-report.k.md',
      agentInstructions: 'written',
    });
    expect(files['AGENTS.md']).toBe(AGENT_INSTRUCTIONS);
    // Git leaves out the build output, so that a build is no change (B-436).
    expect(files['.gitignore']).toBe('build/\n');
    expect(files['keimeno.yaml']).toBe(
      "keimeno-format: 1\ntitle: 'My Report'\nstylesheet: 'styles/default.yaml'\n",
    );
    // The title block shows the title, so the document does not repeat it as a heading (ADR 0144).
    const document = files['documents/my-report.k.md'] ?? '';
    expect(document).toContain('title: "My Report"');
    expect(document).not.toContain('# My Report');
    expect(document).toContain('Start writing here.');
  });

  it('has a title block on page, and on page-cover the classic cover (ADR 0144)', async () => {
    const { files } = await created('My Report');
    const loaded = await loadProject(memoryStorage(files));
    const templates = loaded.stylesheet?.pageTemplates;
    const page = templates?.get('page' as never);
    const covered = templates?.get('page-cover' as never);
    // The same title block as Add title block writes, and the cover the preset writes.
    const reference = parseStylesheet(
      `keimeno-format: 1\npage-templates:\n  page:\n    title-block:\n${indent(TITLE_BLOCK, 6)}\n    cover:\n${indent(COVER_PRESETS.find((preset) => preset.id === 'classic')?.cover ?? '', 6)}\n`,
    ).stylesheet.pageTemplates.get('page' as never);
    expect(page?.titleBlock).toEqual(reference?.titleBlock);
    expect(page?.cover).toBeUndefined();
    expect(covered?.titleBlock).toEqual(reference?.titleBlock);
    expect(covered?.cover).toEqual(reference?.cover);
  });

  it('gives a project that loads without diagnostics', async () => {
    const { files } = await created('My Report');
    const loaded = await loadProject(memoryStorage(files));
    expect(loaded.diagnostics).toEqual([]);
    expect(loaded.settings?.title).toBe('My Report');
    expect(loaded.documents.map((d) => d.path)).toEqual(['documents/my-report.k.md']);
  });

  it('gives a first document in canonical form, with an ID on its first block', async () => {
    const { files } = await created('My Report');
    const loaded = await loadProject(memoryStorage(files));
    const stylesheet = loaded.stylesheet;
    if (stylesheet === undefined) throw new Error('No stylesheet.');
    const text = files['documents/my-report.k.md'] ?? '';
    const checked = checkDocumentText(text, stylesheet, loaded.settings);
    expect(checked.diagnostics).toEqual([]);
    expect(text).toContain('<!-- keimeno: #123456789a -->');
  });

  it('gives a project that builds a DOCX', async () => {
    const { files } = await created('My Report');
    const storage = memoryStorage(files);
    const result = await buildProject(storage, {
      outDir: 'build',
      timestamp: new Date('2026-03-04T05:06:07Z'),
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.written).toEqual(['build/documents/my-report.docx']);
    const bytes = storage.written.get('build/documents/my-report.docx');
    expect(strFromU8(bytes?.subarray(0, 2) ?? new Uint8Array())).toBe('PK');
  });

  it('writes the same files for the same title and bytes', async () => {
    expect((await created('My Report')).files).toEqual((await created('My Report')).files);
  });

  it('keeps a title with quotes and colons intact', async () => {
    const { files } = await created("Dan's plan: v2");
    expect(files['keimeno.yaml']).toContain("title: 'Dan''s plan: v2'");
    const loaded = await loadProject(memoryStorage(files));
    expect(loaded.diagnostics).toEqual([]);
    expect(loaded.settings?.title).toBe("Dan's plan: v2");
  });

  it('refuses an empty title and writes nothing', async () => {
    const { storage, result } = await created('   ');
    expect(result).toEqual({ ok: false, reason: 'empty-title' });
    expect(storage.texts.size).toBe(0);
  });

  it('refuses a folder that has any of the files, and writes nothing', async () => {
    const { storage, result } = await created('My Report', {
      'keimeno.yaml': 'keimeno-format: 1\n',
      'documents/my-report.k.md': '',
      'notes.txt': 'kept',
    });
    expect(result).toEqual({
      ok: false,
      reason: 'exists',
      existing: ['keimeno.yaml', 'documents/my-report.k.md'],
    });
    expect(storage.texts.size).toBe(0);
  });

  it('writes into a folder that has other files', async () => {
    const { result } = await created('My Report', { 'notes.txt': 'kept' });
    expect(result.ok).toBe(true);
  });

  it('leaves an AGENTS.md that is there alone, writes the project, and says so', async () => {
    const { result, files, storage } = await created('My Report', {
      'AGENTS.md': 'My own rules.\n',
    });
    expect(result).toMatchObject({ ok: true, agentInstructions: 'exists' });
    expect(storage.texts.has('AGENTS.md')).toBe(false);
    expect(files['keimeno.yaml']).toBeDefined();
  });
});

describe('a project around a first document (ADR 0196)', () => {
  it('can have a title of its own', async () => {
    const storage = memoryStorage({});
    await createProject(storage, { title: 'Notes', projectTitle: 'reports', randomBytes });
    expect(storage.texts.get('keimeno.yaml')).toContain("title: 'reports'");
    expect(storage.texts.get('documents/notes.k.md')).toContain('title: "Notes"');
  });

  it('writes the project with the document that is brought in, and loads', async () => {
    const storage = memoryStorage({ 'notes.txt': 'kept' });
    const result = await createProjectAround(storage, 'reports', (staged) =>
      adoptMarkdownDocument(staged, 'Some text.\n', { name: 'Notes', randomBytes }),
    );
    expect(result).toMatchObject({ ok: true, agentInstructions: 'written' });
    const loaded = await loadProject(memoryStorage(Object.fromEntries(storage.texts)));
    expect(loaded.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(loaded.documents.map((d) => d.path)).toEqual(['documents/notes.k.md']);
  });

  it('writes nothing when the document is refused or a file is in the way', async () => {
    const refused = memoryStorage({});
    const bring = () => Promise.resolve({ ok: false });
    expect(await createProjectAround(refused, 'reports', bring)).toMatchObject({
      reason: 'refused',
    });
    expect(refused.texts.size).toBe(0);
    const taken = memoryStorage({ 'keimeno.yaml': '' });
    expect(await createProjectAround(taken, 'reports', bring)).toEqual({
      ok: false,
      reason: 'exists',
      existing: ['keimeno.yaml'],
    });
  });
});
