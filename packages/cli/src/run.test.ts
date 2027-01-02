import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { createProject } from '@stanza/project';
import { nodeStorage } from './node-storage.js';
import { run } from './run.js';

const EXAMPLE = fileURLToPath(new URL('../../../fixtures/example-project/', import.meta.url));

let work: string;
beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'stanza-cli-'));
  const project = join(work, 'project');
  // A build of the fixture may have left a build directory behind.
  cpSync(EXAMPLE, project, { recursive: true, filter: (source) => basename(source) !== 'build' });
  // A working copy on Windows may have CRLF, and a canonical project has LF.
  for (const file of [
    'keimeno.yaml',
    'styles/default.yaml',
    'documents/introduction.k.md',
    'documents/reference.k.md',
  ]) {
    const path = join(project, ...file.split('/'));
    writeFileSync(path, readFileSync(path, 'utf8').replace(/\r\n/g, '\n'));
  }
});
afterEach(() => {
  rmSync(work, { recursive: true, force: true });
});

async function stanza(...argv: string[]): Promise<{ code: number; out: string; err: string }> {
  let out = '';
  let err = '';
  const code = await run(argv, {
    cwd: work,
    stdout: (text) => (out += text),
    stderr: (text) => (err += text),
  });
  return { code, out, err };
}

const bytesOf = (...path: string[]): Buffer => readFileSync(join(work, ...path));

describe('stanza validate', () => {
  it('suggests explicit list repairs without changing the project', async () => {
    const file = join(work, 'project', 'keimeno.yaml');
    const before = `${readFileSync(file, 'utf8')}documents: [documents/introduction.k.md, gone.k.md]\n`;
    writeFileSync(file, before);
    const result = await stanza('validate', 'project');
    expect(result.code).toBe(1);
    expect(result.out).toContain(
      'Suggestion: remove "gone.k.md" from the documents list in keimeno.yaml.',
    );
    expect(result.out).toContain(
      'Suggestion: add "documents/reference.k.md" to the documents list in keimeno.yaml.',
    );
    expect(readFileSync(file, 'utf8')).toBe(before);
  });
  it('validates selected files with cross-document reference context and writes nothing', async () => {
    const first = join(work, 'project', 'documents', 'introduction.k.md');
    const second = join(work, 'project', 'documents', 'reference.k.md');
    const target = /<!-- keimeno: #([0-9a-z]+)(?: | -->)/.exec(readFileSync(second, 'utf8'))?.[1];
    expect(target).toBeDefined();
    writeFileSync(second, `${readFileSync(second, 'utf8')}\n[Unrelated](#zzzzzzzzzz)\n`);
    writeFileSync(
      first,
      `---\nkeimeno-format: 1\ndocument-number: "EX-001"\n---\n\n[Other](#${target ?? ''})\n`,
    );
    const before = readFileSync(first);
    const result = await stanza('validate', 'project', '--file', 'documents\\introduction.k.md');
    expect(result.code).toBe(0);
    expect(result.out).toContain('Checked 1 document: 0 errors, 0 warnings.');
    expect(result.out).toContain('not a full-project check');
    expect(result.out).not.toContain('broken-reference');
    expect(readFileSync(first).equals(before)).toBe(true);
  });

  it('bounds displayed diagnostics without hiding the failure or total counts', async () => {
    writeFileSync(
      join(work, 'project', 'documents', 'bad.k.md'),
      '---\nkeimeno-format: 1\ndocument-number: "EX-003"\n---\n\n> unsupported quote\n\n[Missing](#aaaaaaaaaa) and [Missing too](#bbbbbbbbbb)\n',
    );
    const result = await stanza('validate', 'project', '--max-diagnostics', '1');
    expect(result.code).toBe(1);
    expect(result.out).toContain('warning blockquote-unsupported');
    expect(result.out).not.toContain(': error broken-reference:');
    expect(result.out).toContain('2 diagnostics omitted');
    expect(result.out).toContain('2 errors, 1 warning');
  });

  it('suggests a declared mark variant without changing the document or stylesheet', async () => {
    const file = join(work, 'project', 'documents', 'reference.k.md');
    const text = readFileSync(file, 'utf8').replace('# Reference', '# **Reference**');
    writeFileSync(file, text);
    // No style of the chain of heading-1 says anything about strong.
    const sheetFile = join(work, 'project', 'styles', 'default.yaml');
    writeFileSync(
      sheetFile,
      readFileSync(sheetFile, 'utf8')
        .replace('      strong: { bold: true }\n', '')
        .replace('      strong: false\n', ''),
    );
    const sheet = bytesOf('project', 'styles', 'default.yaml');
    const result = await stanza('validate', 'project');
    expect(result.code).toBe(1);
    expect(result.out).toContain(
      'Suggestion: declare the "strong" variant on style "heading-1" if intended.',
    );
    expect(readFileSync(file, 'utf8')).toBe(text);
    expect(bytesOf('project', 'styles', 'default.yaml').equals(sheet)).toBe(true);
  });

  it('suggests nothing for a mark that a style leaves off on purpose (ADR 0107)', async () => {
    const file = join(work, 'project', 'documents', 'reference.k.md');
    writeFileSync(file, readFileSync(file, 'utf8').replace('# Reference', '# **Reference**'));
    const result = await stanza('validate', 'project');
    expect(result.code).toBe(1);
    expect(result.out).toContain('"strong" is left off on purpose in the style "heading-1".');
    expect(result.out).not.toContain('Suggestion: declare');
  });
  it('keeps global duplicate-ID errors even when the later duplicate is unselected', async () => {
    const first = readFileSync(join(work, 'project', 'documents', 'introduction.k.md'), 'utf8');
    writeFileSync(join(work, 'project', 'documents', 'zz-duplicate.k.md'), first);
    const result = await stanza('validate', 'project', '--file', 'documents/introduction.k.md');
    expect(result.code).toBe(1);
    expect(result.out).toContain('zz-duplicate.k.md: error duplicate-id:');
  });

  it('reports an unknown selected file instead of succeeding with an empty selection', async () => {
    const result = await stanza('validate', 'project', '--file', 'missing.k.md');
    expect(result.code).toBe(1);
    expect(result.out).toContain('missing.k.md: error invalid-selection:');
  });

  it('accepts the example project', async () => {
    const result = await stanza('validate', 'project');
    expect(result.code).toBe(0);
    expect(result.out).toBe('Checked 2 documents: 0 errors, 0 warnings.\n');
  });

  it('uses the current directory by default', async () => {
    let out = '';
    const code = await run(['validate'], {
      cwd: join(work, 'project'),
      stdout: (text) => (out += text),
      stderr: () => undefined,
    });
    expect(code).toBe(0);
    expect(out).toContain('Checked 2 documents');
  });

  it('prints the problems of a document with file and line, and exits with 1', async () => {
    writeFileSync(
      join(work, 'project', 'documents', 'bad.k.md'),
      '---\nkeimeno-format: 1\ndocument-number: "N"\n---\n\n<div>x</div>\n\n<!-- keimeno: .missing -->\nText\n',
    );
    const result = await stanza('validate', 'project');
    expect(result.code).toBe(1);
    expect(result.out).toContain('documents/bad.k.md:6: warning html-unsupported: ');
    expect(result.out).toMatch(/documents\/bad\.k\.md: error unknown-style: .* \[blocks\[0\]\]/);
    expect(result.out).toContain('Checked 3 documents: 1 error, 1 warning.');
  });

  it('exits with 2 when the project cannot be read', async () => {
    const result = await stanza('validate', 'nowhere');
    expect(result.code).toBe(2);
    expect(result.out).toContain('keimeno.yaml: error file-unreadable: ');
  });
});

describe('check levels, the baseline and suppressions (ADR 0110)', () => {
  const doc = (): string => join(work, 'project', 'documents', 'introduction.k.md');
  const baselineFile = (): string => join(work, 'project', 'keimeno-baseline.yaml');
  const addBrokenLink = (annotation = ''): void => {
    writeFileSync(doc(), `${readFileSync(doc(), 'utf8')}\n${annotation}[Missing](#aaaaaaaaaa)\n`);
  };

  it('accepts what is found now with --update-baseline, and then builds', async () => {
    addBrokenLink();
    expect((await stanza('validate', 'project')).code).toBe(1);

    const updated = await stanza('validate', 'project', '--update-baseline');
    expect(updated.code).toBe(0);
    expect(updated.out).toContain('Wrote keimeno-baseline.yaml with 1 entry.');
    expect(updated.out).toContain('0 errors, 0 warnings; 1 accepted by the baseline.');
    expect(readFileSync(baselineFile(), 'utf8')).toBe(
      [
        '# Written by "stanza validate --update-baseline". Accepted diagnostics, one per entry.',
        'documents/introduction.k.md:',
        '  broken-reference: 1',
        '',
      ].join('\n'),
    );

    const again = await stanza('validate', 'project');
    expect(again.code).toBe(0);
    expect(again.out).not.toContain('broken-reference');
    const build = await stanza('build', 'project');
    expect(build.code).toBe(0);
    expect(build.out).toContain('1 accepted by the baseline');
    // The document with the accepted error is built too (B-392).
    expect(build.out).toContain('Wrote 2 files to build/.');
    expect(existsSync(join(work, 'project', 'build', 'documents', 'introduction.docx'))).toBe(true);
  });

  it('reports a stale entry as information, and shows what the count no longer covers', async () => {
    addBrokenLink();
    await stanza('validate', 'project', '--update-baseline');
    const original = readFileSync(doc(), 'utf8');

    writeFileSync(doc(), original.replace('[Missing](#aaaaaaaaaa)\n', ''));
    const fixed = await stanza('validate', 'project');
    expect(fixed.code).toBe(0);
    expect(fixed.out).toContain('keimeno-baseline.yaml: info stale-baseline: ');
    expect(fixed.out).toContain('1 information, 1 stale baseline entry.');

    writeFileSync(doc(), `${original}\n[Missing too](#bbbbbbbbbb)\n`);
    const more = await stanza('validate', 'project');
    expect(more.code).toBe(1);
    expect(more.out).toContain('2 errors, 0 warnings.');
  });

  it('writes no baseline when there is nothing to accept', async () => {
    const result = await stanza('validate', 'project', '--update-baseline');
    expect(result.code).toBe(0);
    expect(result.out).toContain('Nothing to accept; no baseline was written.');
    expect(existsSync(baselineFile())).toBe(false);
  });

  it('uses the levels of keimeno.yaml, and --max-warnings', async () => {
    addBrokenLink();
    const project = join(work, 'project', 'keimeno.yaml');
    writeFileSync(
      project,
      `${readFileSync(project, 'utf8')}checks:\n  broken-reference: warning\n`,
    );
    const warned = await stanza('validate', 'project');
    expect(warned.code).toBe(0);
    expect(warned.out).toContain('warning broken-reference');
    expect(warned.out).toContain('0 errors, 1 warning.');

    const strict = await stanza('validate', 'project', '--max-warnings', '0');
    expect(strict.code).toBe(1);
    expect(strict.out).toContain('More than 0 warnings (--max-warnings).');
    expect((await stanza('validate', 'project', '--max-warnings', '1')).code).toBe(0);
  });

  it('suppresses a check on a block with a reason', async () => {
    addBrokenLink('<!-- keimeno: #m4n8p2r6t9 suppress="broken-reference: an example link" -->\n');
    const result = await stanza('validate', 'project');
    expect(result.code).toBe(0);
    expect(result.out).toContain('0 errors, 0 warnings; 1 suppressed.');
  });

  it.each([
    [['build', '--max-warnings', '1'], '--max-warnings applies to validate only'],
    [['validate', '--max-warnings', '1.5'], '--max-warnings must be 0 or a positive'],
    [['format', '--update-baseline'], '--update-baseline applies to validate only'],
    [['validate', 'a.k.md', '--update-baseline'], '--update-baseline needs a project'],
  ])('refuses %j', async (argv, message) => {
    const result = await stanza(...argv);
    expect(result.code).toBe(2);
    expect(result.err).toContain(message);
  });
});

describe('stanza new document (ADRs 0044, 0109)', () => {
  const addTypes = (): void => {
    const file = join(work, 'project', 'keimeno.yaml');
    writeFileSync(
      file,
      `${readFileSync(file, 'utf8')}${[
        'record-types:',
        '  adr:',
        '    key: number',
        '    fields:',
        "      number: { type: text, sequence: '0000', required: true }",
        'document-types:',
        '  adr:',
        '    record: adr',
        "    file-name: '{number}-{title}'",
        '    sections:',
        "      - { heading: 'Context' }",
      ].join('\n')}\n`,
    );
  };

  it('adds a document named after its title', async () => {
    const result = await stanza('new', 'document', 'Meeting notes', 'project');
    expect(result.code).toBe(0);
    expect(result.out).toBe('Wrote documents/meeting-notes.k.md.\n');
    expect(existsSync(join(work, 'project', 'documents', 'meeting-notes.k.md'))).toBe(true);
  });

  it('adds a numbered document of a type, with its sections', async () => {
    addTypes();
    const first = await stanza('new', 'document', 'First', 'project', '--type', 'adr');
    expect(first.out).toBe('Wrote documents/0001-first.k.md, number 0001.\n');
    const second = await stanza('new', 'document', 'Second', 'project', '--type', 'adr');
    expect(second.out).toBe('Wrote documents/0002-second.k.md, number 0002.\n');
    const text = readFileSync(join(work, 'project', 'documents', '0002-second.k.md'), 'utf8');
    expect(text).toContain('type: "adr"\nnumber: "0002"\n');
    expect(text).toContain('## Context');
  });

  it('writes nothing for a type the project does not have, or a name that is taken', async () => {
    addTypes();
    const unknown = await stanza('new', 'document', 'X', 'project', '--type', 'policy');
    expect(unknown.code).toBe(1);
    expect(unknown.out).toContain('"policy" is no document type of the project; it has adr.');
    await stanza('new', 'document', 'Notes', 'project');
    const taken = await stanza('new', 'document', 'Notes', 'project');
    expect(taken.code).toBe(1);
    expect(taken.out).toContain('documents/notes.k.md exists already');
  });

  it.each([
    [['new', 'thing', 'X'], 'new needs document and a title'],
    [['new', 'document'], 'new needs document and a title'],
    [['new', 'document', 'X', 'project', '--check'], 'new document takes --type only'],
    [['validate', '--type', 'adr'], '--type applies to new document only'],
  ])('refuses %j', async (argv, message) => {
    const result = await stanza(...argv);
    expect(result.code).toBe(2);
    expect(result.err).toContain(message);
  });
});

describe('stanza build', () => {
  it('reports a file that is open in Word instead of stopping, and writes the others', async () => {
    let out = '';
    const code = await run(['build', 'project'], {
      cwd: work,
      stdout: (text) => (out += text),
      stderr: () => undefined,
      // Windows refuses to write a file that Word has open; the storage does the same here.
      openStorage: (root) => {
        const storage = nodeStorage(root);
        return {
          ...storage,
          writeFile: (path, content) =>
            path.endsWith('introduction.docx')
              ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' }))
              : storage.writeFile(path, content),
        };
      },
    });
    expect(code).toBe(1);
    expect(out).toContain('output-not-written');
    expect(out).toContain('Wrote 1 file to build/.');
    expect(out).toContain('1 file could not be written; the others were.');
    expect(existsSync(join(work, 'project', 'build', 'documents', 'reference.docx'))).toBe(true);
  });

  it('protects for comments with --protection comments, and refuses other values', async () => {
    expect((await stanza('build', 'project', '--protection', 'comments')).code).toBe(0);
    const settings = strFromU8(
      unzipSync(bytesOf('project', 'build', 'documents', 'introduction.docx'))[
        'word/settings.xml'
      ] ?? new Uint8Array(),
    );
    expect(settings).toContain('documentProtection');
    const wrong = await stanza('build', 'project', '--protection', 'read-only');
    expect(wrong.code).toBe(2);
    expect(wrong.err).toContain('--protection must be comments or none.');
  });

  it('writes one DOCX per document into build/ and says what it used', async () => {
    const result = await stanza('build', 'project');
    expect(result.code).toBe(0);
    expect(existsSync(join(work, 'project', 'build', 'documents', 'introduction.docx'))).toBe(true);
    expect(existsSync(join(work, 'project', 'build', 'documents', 'reference.docx'))).toBe(true);
    expect(result.out).toContain('Wrote 2 files to build/.');
    expect(result.out).toMatch(
      /stanza \d+\.\d+\.\d+, docx \d+\.\d+\.\d+, date 1980-01-01T00:00:00.000Z\./,
    );
  });

  it('writes the same bytes every time, with or without a date', async () => {
    for (const args of [[], ['--date', '2026-03-04']]) {
      await stanza('build', 'project', '--out', 'one', ...args);
      await stanza('build', 'project', '--out', 'two', ...args);
      expect(
        bytesOf('project', 'one', 'documents', 'reference.docx').equals(
          bytesOf('project', 'two', 'documents', 'reference.docx'),
        ),
      ).toBe(true);
    }
    await stanza('build', 'project', '--out', 'dated', '--date', '2026-03-04T05:06:07Z');
    expect(
      bytesOf('project', 'dated', 'documents', 'reference.docx').equals(
        bytesOf('project', 'one', 'documents', 'reference.docx'),
      ),
    ).toBe(false);
  });

  it('accepts a time with an offset, and a trailing slash in the output directory', async () => {
    const result = await stanza(
      'build',
      'project',
      '--date',
      '2026-03-04T06:06:07+01:00',
      '--out',
      'out/',
    );
    expect(result.code).toBe(0);
    expect(result.out).toContain('Wrote 2 files to out/.');
    expect(result.out).toContain('date 2026-03-04T05:06:07.000Z');
  });

  it('writes nothing when the project has errors', async () => {
    writeFileSync(
      join(work, 'project', 'documents', 'bad.k.md'),
      '---\nkeimeno-format: 1\ndocument-number: "N"\n---\n\n<!-- keimeno: .missing -->\nText\n',
    );
    const result = await stanza('build', 'project');
    expect(result.code).toBe(1);
    expect(result.out).toContain('Nothing was written.');
    expect(existsSync(join(work, 'project', 'build'))).toBe(false);
  });
});

describe('stanza format', () => {
  it('reports stale paths read-only, dry-runs and fixes only selected reference hints', async () => {
    const source =
      '---\nkeimeno-format: 1\ndocument-number: "N-3"\n---\n\n[Introduction](old.k.md#k7m2q9x4zb)\n';
    const selected = join(work, 'project', 'notes.k.md');
    const unselected = join(work, 'project', 'unselected.k.md');
    writeFileSync(selected, source);
    writeFileSync(unselected, source.replace('N-3', 'N-4'));
    const before = readFileSync(unselected);
    const validate = await stanza('validate', 'project', '--file', 'notes.k.md');
    expect(validate.code).toBe(0);
    expect(validate.out).toContain('stale-reference-path');
    expect(validate.out).toContain('documents/introduction.k.md#k7m2q9x4zb');
    expect(readFileSync(selected, 'utf8')).toBe(source);
    const args = ['format', 'project', '--file', 'notes.k.md', '--fix-references'];
    expect((await stanza(...args, '--check')).code).toBe(1);
    expect(readFileSync(selected, 'utf8')).toBe(source);
    expect((await stanza(...args)).code).toBe(0);
    expect(readFileSync(selected, 'utf8')).toBe(
      source.replace('old.k.md', 'documents/introduction.k.md'),
    );
    expect(readFileSync(unselected).equals(before)).toBe(true);
    expect((await stanza(...args, '--check')).code).toBe(0);
    expect((await stanza('validate', 'project', '--fix-references')).code).toBe(2);
    expect((await stanza('format', selected, '--fix-references')).code).toBe(2);
  });
  const crlf = (...path: string[]): void => {
    const file = join(work, ...path);
    writeFileSync(file, readFileSync(file, 'utf8').replace(/\n/g, '\r\n'));
  };
  const introduction = join('project', 'documents', 'introduction.k.md');

  it('checks and formats repeated selected files without touching an unselected document', async () => {
    const selected = ['documents/introduction.k.md', 'documents/reference.k.md'];
    const unselected = join(work, 'project', 'documents', 'unselected.k.md');
    const untouched = '---\nkeimeno-format: 1\n---\n\n* keep this\n';
    writeFileSync(unselected, untouched);
    crlf(introduction);
    const before = bytesOf(introduction);
    const selection = selected.flatMap((file) => ['--file', file]);
    const checked = await stanza('format', 'project', ...selection, '--check');
    expect(checked.code).toBe(1);
    expect(checked.out).toContain('Checked 2 documents: 1 not canonical');
    expect(bytesOf(introduction).equals(before)).toBe(true);

    expect((await stanza('format', 'project', ...selection)).code).toBe(0);
    expect(readFileSync(unselected, 'utf8')).toBe(untouched);
    expect((await stanza('format', 'project', ...selection, '--check')).code).toBe(0);
  });

  it('leaves the example project as it is', async () => {
    const before = bytesOf(introduction);
    const result = await stanza('format', 'project');
    expect(result.code).toBe(0);
    expect(result.out).toBe('Checked 2 documents: 0 reformatted, 0 refused.\n');
    expect(bytesOf(introduction).equals(before)).toBe(true);
  });

  it('checks and writes a data file that Stanza owns (ADR 0112)', async () => {
    const settings = join(work, 'project', 'keimeno.yaml');
    writeFileSync(
      settings,
      `${readFileSync(settings, 'utf8')}record-types:
  risk:
    fields:
      title: { type: text }
data:
  risks: { source: 'risks.yaml', type: risk, owned: true }
`,
    );
    writeFileSync(join(work, 'project', 'risks.yaml'), "- title: 'Flood'\n");
    const checked = await stanza('format', 'project', '--check');
    expect(checked.code).toBe(1);
    expect(checked.out).toContain('risks.yaml: error data-file-not-canonical');
    expect(checked.out).toContain('Checked 2 documents and 1 data file: 1 not canonical');
    expect(checked.out).not.toContain('not canonical risks.yaml');

    const written = await stanza('format', 'project');
    expect(written.code).toBe(0);
    expect(written.out).toContain('reformatted risks.yaml\n');
    expect(readFileSync(join(work, 'project', 'risks.yaml'), 'utf8')).toBe('- title: Flood\n');
  });

  it('rewrites a document that is not canonical, once', async () => {
    const canonical = bytesOf(introduction);
    crlf(introduction);
    const result = await stanza('format', 'project');
    expect(result.code).toBe(0);
    expect(result.out).toContain('reformatted documents/introduction.k.md\n');
    expect(result.out).toContain('Checked 2 documents: 1 reformatted, 0 refused.');
    expect(bytesOf(introduction).equals(canonical)).toBe(true);
    expect((await stanza('format', 'project')).out).toContain('0 reformatted');
  });

  it('with --check, lists the documents that are not canonical, writes nothing, and exits with 1', async () => {
    crlf(introduction);
    const before = bytesOf(introduction);
    const result = await stanza('format', 'project', '--check');
    expect(result.code).toBe(1);
    expect(result.out).toContain('not canonical documents/introduction.k.md\n');
    expect(result.out).toContain('Checked 2 documents: 1 not canonical, 0 refused.');
    expect(bytesOf(introduction).equals(before)).toBe(true);
    expect((await stanza('format', 'project', '--check')).code).toBe(1);
  });

  it('exits with 0 when checking a canonical project', async () => {
    expect((await stanza('format', 'project', '--check')).code).toBe(0);
  });

  it('refuses a document with something the model cannot keep, and leaves it as it was', async () => {
    const file = join(work, 'project', 'documents', 'html.k.md');
    writeFileSync(file, '---\nkeimeno-format: 1\n---\n\n<div>raw</div>\n');
    const before = readFileSync(file);
    const result = await stanza('format', 'project');
    expect(result.code).toBe(1);
    expect(result.out).toContain('documents/html.k.md:5: warning html-unsupported: ');
    expect(result.out).toContain('Checked 3 documents: 0 reformatted, 1 refused.');
    expect(readFileSync(file).equals(before)).toBe(true);
  });

  it('formats a single document, which needs no project file', async () => {
    const file = join(work, 'solo.k.md');
    writeFileSync(file, '---\r\nkeimeno-format: 1\r\n---\r\n\r\n* one\r\n');
    const result = await stanza('format', 'solo.k.md');
    expect(result.code).toBe(0);
    expect(result.out).toContain('reformatted solo.k.md\n');
    expect(readFileSync(file, 'utf8')).toBe('---\nkeimeno-format: 1\n---\n\n- one\n');
  });

  it('exits with 2 when the document cannot be read', async () => {
    const result = await stanza('format', 'missing.k.md');
    expect(result.code).toBe(2);
    expect(result.out).toContain('missing.k.md: error file-unreadable: ');
  });
});

describe('stanza usage', () => {
  it('shows help and the versions', async () => {
    const help = await stanza('--help');
    expect(help.code).toBe(0);
    expect(help.out).toContain('Usage: stanza <command> [project] [options]');
    const version = await stanza('--version');
    expect(version.code).toBe(0);
    expect(version.out).toMatch(/^stanza \d+\.\d+\.\d+ \(docx \d+\.\d+\.\d+\)\n$/);
  });

  it.each([
    [[], 'no command given'],
    [['publish'], 'unknown command "publish"'],
    [['validate', 'a', 'b'], 'unexpected argument "b"'],
    [['validate', '--nope'], 'nope'],
    [
      ['validate', '--out', 'x'],
      '--out, --date, --doc-version and --protection apply to build only',
    ],
    [
      ['format', '--date', '2026-03-04'],
      '--out, --date, --doc-version and --protection apply to build only',
    ],
    [['build', '--check'], '--check applies to format, migrate and diagrams only'],
    [['validate', '--check'], '--check applies to format, migrate and diagrams only'],
    [['build', '--file', 'a.k.md'], '--file applies to validate, hints and format only'],
    [['validate', '--file', '../a.k.md'], '--file must name a relative'],
    [['validate', '--file', 'styles/default.yaml'], '--file must name a relative'],
    [['format', 'a.k.md', '--file', 'a.k.md'], '--file needs a project directory'],
    [['format', '--file', 'a.k.md', '--fix-stylesheet'], '--fix-stylesheet cannot be combined'],
    [['format', '--max-diagnostics', '1'], '--max-diagnostics applies to validate only'],
    [['validate', '--max-diagnostics', '0'], '--max-diagnostics must be a positive safe integer'],
    [['validate', '--max-diagnostics', '1.5'], '--max-diagnostics must be a positive safe integer'],
    [['build', '--date', '2026-13-45'], '--date must be'],
    [['build', '--date', '2026-03-04T10:00'], '--date must be'],
    [['build', '--date', '1979-12-31'], '--date must be'],
    [['records'], 'records needs list, get, set or new'],
    [['records', 'get', 'risks'], 'records get needs a key'],
    [['records', 'list', 'risks', '.', 'more'], 'unexpected argument "more"'],
    [['records', 'list', 'risks', '--check'], 'records list takes --filter, --sort'],
    [['records', 'get', 'risks', 'R-001', '--sort', 'title'], 'records get takes --json only'],
    [['records', 'list', 'risks', '--filter', 'status'], '--filter is field=value'],
    [['records', 'list', 'risks', '--fields', 'title,title'], 'in fields more than once'],
    [['records', 'set', 'risks', 'status=open'], 'records set needs a set and a key'],
    [['records', 'set', 'risks', 'R-001'], 'records set needs a value'],
    [['records', 'set', 'risks', 'R-001', 'a=1', 'a=2'], 'a is given twice'],
    [
      ['records', 'set', 'risks', 'R-001', 'a=1', '--into', 'x'],
      'records set takes --text-file only',
    ],
    [['records', 'new'], 'records new needs a set'],
    [
      ['validate', '--json'],
      '--filter, --sort, --fields, --json, --into and --text-file apply to records only',
    ],
    [['build', '--out', '../x'], '--out must be a relative path'],
    [['build', '--out', '/x'], '--out must be a relative path'],
    [['import'], 'import needs a Word file'],
    [['import', 'notes.txt'], 'import needs a Word file'],
    [['import', 'a.docx', 'project', 'x'], 'unexpected argument "x"'],
    [['import', 'a.docx', '--check'], 'import takes no options'],
    [['import', 'cover'], 'import cover needs a Word template'],
    [['import', 'cover', 'cover.pdf'], 'import cover needs a Word template'],
    [['import', 'cover', 'a.dotx', 'project', 'x'], 'unexpected argument "x"'],
    [['import', 'a.docx', '--name', 'x'], '--name applies to import cover only'],
    [['adopt'], 'adopt needs a Markdown file'],
    [['adopt', 'notes.txt'], 'adopt needs a Markdown file'],
    [['adopt', 'a.md', 'project', 'x'], 'unexpected argument "x"'],
    [['adopt', 'a.md', '--check'], 'adopt takes no options'],
  ])('refuses %j with exit code 2 and the usage', async (argv, message) => {
    const result = await stanza(...argv);
    expect(result.code).toBe(2);
    expect(result.err).toContain(message);
    expect(result.err).toContain('Usage: stanza');
    expect(result.out).toBe('');
  });
});

describe('stanza import cover (ADR 0094)', () => {
  // A small template; the import itself is tested in import-docx.
  const TEMPLATE =
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    '<w:p><w:r><w:t>[Document title]</w:t></w:r></w:p>' +
    '<w:p><w:r><w:t>[Date], [Document number]</w:t></w:r></w:p>' +
    '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' +
    '</w:body></w:document>';

  it('adds the cover of a template as a page template, and refuses the same name again', async () => {
    writeFileSync(join(work, 'Report.dotx'), zipSync({ 'word/document.xml': strToU8(TEMPLATE) }));
    const result = await stanza('import', 'cover', 'Report.dotx', 'project', '--name', 'report');
    expect(result.err).toBe('');
    expect(result.code).toBe(0);
    expect(result.out).toContain(
      'Imported the cover of Report.dotx as the page template "report".',
    );
    expect(result.out).toContain(
      'declare in the project file (metadata-fields): date, document-number',
    );
    expect(readFileSync(join(work, 'project', 'styles', 'default.yaml'), 'utf8')).toContain(
      '\n  report:\n    size: A4\n',
    );
    const again = await stanza('import', 'cover', 'Report.dotx', 'project', '--name', 'report');
    expect(again.code).toBe(2);
    expect(again.err).toContain('page template "report" already');
  });
});

describe('stanza import', () => {
  const WORD =
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Scope</w:t></w:r></w:p>' +
    '<w:p><w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t>Some text.</w:t></w:r></w:p>' +
    '</w:body></w:document>';
  const writeWord = (name = 'Meeting notes.docx'): void => {
    writeFileSync(join(work, name), zipSync({ 'word/document.xml': strToU8(WORD) }));
  };
  const documentsOf = (...path: string[]): string => join(work, 'plain', 'documents', ...path);

  // A plain project has no required fields, which the example project has.
  beforeEach(async () => {
    await createProject(nodeStorage(join(work, 'plain')), {
      title: 'Plain',
      randomBytes: () => Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
    });
  });

  it('adds the content as a new document, names it after the file and lists the losses', async () => {
    writeWord();
    const result = await stanza('import', 'Meeting notes.docx', 'plain');
    expect(result.code).toBe(0);
    expect(result.out).toContain(
      'Imported Meeting notes.docx as documents/meeting-notes.k.md (1 ID assigned).',
    );
    expect(result.out).toContain('info: Direct formatting');
    const text = readFileSync(documentsOf('meeting-notes.k.md'), 'utf8');
    expect(text).toContain('# Scope');
    expect(text).toContain('Some text.');
    expect((await stanza('validate', 'plain')).out).toBe(
      'Checked 2 documents: 0 errors, 0 warnings.\n',
    );
  });

  it('shows what the project says about the new document, and exits with 1 for an error', async () => {
    writeWord();
    const result = await stanza('import', 'Meeting notes.docx', 'project');
    expect(result.code).toBe(1);
    expect(result.out).toContain('missing-field');
    expect(existsSync(join(work, 'project', 'documents', 'meeting-notes.k.md'))).toBe(true);
  });

  it('uses the current directory by default', async () => {
    writeWord();
    let out = '';
    const code = await run(['import', '../Meeting notes.docx'], {
      cwd: join(work, 'plain'),
      stdout: (text) => (out += text),
      stderr: () => undefined,
    });
    expect(code).toBe(0);
    expect(out).toContain('documents/meeting-notes.k.md');
  });

  it('never writes over a document: a second import gets a number', async () => {
    writeWord();
    await stanza('import', 'Meeting notes.docx', 'plain');
    const first = readFileSync(documentsOf('meeting-notes.k.md'), 'utf8');
    const again = await stanza('import', 'Meeting notes.docx', 'plain');
    expect(again.out).toContain('documents/meeting-notes-2.k.md');
    expect(readFileSync(documentsOf('meeting-notes.k.md'), 'utf8')).toBe(first);
    expect(existsSync(documentsOf('meeting-notes-2.k.md'))).toBe(true);
  });

  it('says so, with exit code 2, when the Word file cannot be read', async () => {
    const result = await stanza('import', 'missing.docx', 'plain');
    expect(result.code).toBe(2);
    expect(result.err).toContain('cannot read missing.docx');
  });

  it('refuses a file that is not a DOCX, and writes nothing', async () => {
    writeFileSync(join(work, 'old.docx'), Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0]));
    const result = await stanza('import', 'old.docx', 'plain');
    expect(result.code).toBe(2);
    expect(result.err).toContain('old Word file');
    expect(existsSync(documentsOf('old.k.md'))).toBe(false);
  });

  it('refuses a folder that is not a project', async () => {
    writeWord();
    const result = await stanza('import', 'Meeting notes.docx', 'nowhere');
    expect(result.code).toBe(2);
    expect(result.err).toContain('no project in order');
  });
});

describe('stanza adopt', () => {
  const MARKDOWN = '# Meeting notes\n\nSome *text*.\n\n> quoted\n\n<div>x</div>\n';
  const writeMarkdown = (name = 'Meeting notes.md', text = MARKDOWN): void => {
    writeFileSync(join(work, name), text);
  };
  const documentsOf = (...path: string[]): string => join(work, 'plain', 'documents', ...path);

  beforeEach(async () => {
    await createProject(nodeStorage(join(work, 'plain')), {
      title: 'Plain',
      randomBytes: () => Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
    });
  });

  it('adds the Markdown as a new document, leaves the original and lists the losses', async () => {
    writeMarkdown();
    const result = await stanza('adopt', 'Meeting notes.md', 'plain');
    expect(result.code).toBe(0);
    expect(result.out).toContain(
      'Adopted Meeting notes.md as documents/meeting-notes.k.md (1 ID assigned).',
    );
    expect(result.out).toContain('warning: Raw HTML blocks, comments included, were left out.');
    expect(result.out).toContain('info: Block quotes were written as ordinary blocks.');
    const text = readFileSync(documentsOf('meeting-notes.k.md'), 'utf8');
    expect(text).toContain('# Meeting notes');
    expect(text).toContain('Some *text*.');
    expect(readFileSync(join(work, 'Meeting notes.md'), 'utf8')).toBe(MARKDOWN);
    expect((await stanza('validate', 'plain')).out).toBe(
      'Checked 2 documents: 0 errors, 0 warnings.\n',
    );
  });

  it('shows what the project says about the new document, and exits with 1 for an error', async () => {
    writeMarkdown();
    const result = await stanza('adopt', 'Meeting notes.md', 'project');
    expect(result.code).toBe(1);
    expect(result.out).toContain('missing-field');
    expect(existsSync(join(work, 'project', 'documents', 'meeting-notes.k.md'))).toBe(true);
  });

  it('never writes over a document: a second adoption gets a number', async () => {
    writeMarkdown();
    await stanza('adopt', 'Meeting notes.md', 'plain');
    const first = readFileSync(documentsOf('meeting-notes.k.md'), 'utf8');
    const again = await stanza('adopt', 'Meeting notes.md', 'plain');
    expect(again.out).toContain('documents/meeting-notes-2.k.md');
    expect(readFileSync(documentsOf('meeting-notes.k.md'), 'utf8')).toBe(first);
  });

  it('says so, with exit code 2, when the file cannot be read', async () => {
    const result = await stanza('adopt', 'missing.md', 'plain');
    expect(result.code).toBe(2);
    expect(result.err).toContain('cannot read missing.md');
  });

  it('refuses a file that is a Stanza document already, and writes nothing', async () => {
    writeMarkdown('doc.md', '---\nkeimeno-format: 1\ntitle: T\n---\n\nText\n');
    const result = await stanza('adopt', 'doc.md', 'plain');
    expect(result.code).toBe(2);
    expect(result.err).toContain('is a Stanza document');
    expect(existsSync(documentsOf('doc.k.md'))).toBe(false);
  });

  it('refuses a folder that is not a project', async () => {
    writeMarkdown();
    const result = await stanza('adopt', 'Meeting notes.md', 'nowhere');
    expect(result.code).toBe(2);
    expect(result.err).toContain('no project in order');
  });
});

describe('stanza format --assign-ids', () => {
  const IDS = ['aaaaaaaaaa', 'bbbbbbbbbb', 'cccccccccc'];
  async function assign(...argv: string[]): Promise<{ code: number; out: string; err: string }> {
    let out = '';
    let err = '';
    let next = 0;
    const code = await run(argv, {
      cwd: work,
      stdout: (text) => (out += text),
      stderr: (text) => (err += text),
      generateId: () => IDS[next++] ?? 'zzzzzzzzzz',
    });
    return { code, out, err };
  }
  const reference = (): string => join(work, 'project', 'documents', 'reference.k.md');
  const withoutIds = (): void => {
    writeFileSync(
      reference(),
      readFileSync(reference(), 'utf8').replace(/<!-- keimeno: #\w+ -->\n(?=#)/g, ''),
    );
  };

  it('adds the missing IDs, and then has nothing left to do', async () => {
    withoutIds();
    expect((await stanza('validate', 'project')).out).toContain('warning missing-id');
    const result = await assign('format', 'project', '--assign-ids');
    expect(result.code).toBe(0);
    expect(result.out).toMatch(/reformatted documents\/reference\.k\.md \(\d IDs? assigned\)/);
    expect(result.out).toMatch(/Checked 2 documents: 1 reformatted, 0 refused, \d IDs? assigned\./);
    expect(readFileSync(reference(), 'utf8')).toContain('<!-- keimeno: #aaaaaaaaaa -->');
    const again = await assign('format', 'project', '--assign-ids');
    expect(again.out).toBe('Checked 2 documents: 0 reformatted, 0 refused, 0 IDs assigned.\n');
  });

  it('counts a missing ID as not canonical when checking, and writes nothing', async () => {
    withoutIds();
    const before = readFileSync(reference(), 'utf8');
    const result = await assign('format', 'project', '--assign-ids', '--check');
    expect(result.code).toBe(1);
    expect(result.out).toMatch(/not canonical documents\/reference\.k\.md \(\d IDs? missing\)/);
    expect(readFileSync(reference(), 'utf8')).toBe(before);
  });

  it('needs a project, and belongs to format', async () => {
    const single = await assign('format', 'project/documents/reference.k.md', '--assign-ids');
    expect(single.code).toBe(2);
    expect(single.err).toContain('--assign-ids needs a project directory');
    const other = await assign('build', 'project', '--assign-ids');
    expect(other.code).toBe(2);
    expect(other.err).toContain('--assign-ids applies to format only');
  });

  it('uses random IDs of the right shape by default', async () => {
    withoutIds();
    const result = await stanza('format', 'project', '--assign-ids');
    expect(result.code).toBe(0);
    expect(readFileSync(reference(), 'utf8')).toMatch(/<!-- keimeno: #[0-9a-hjkmnp-tv-z]{10} -->/);
    expect((await stanza('validate', 'project')).out).toBe(
      'Checked 2 documents: 0 errors, 0 warnings.\n',
    );
  });
});

describe('stanza format --fix-stylesheet', () => {
  const sheet = (): string => join(work, 'project', 'styles', 'default.yaml');
  // A stylesheet from before ADR 0065, with the colors written in the styles.
  const withRawColors = (): string => {
    const raw = readFileSync(sheet(), 'utf8')
      .replace('background: surface', "background: '#F2F2F2'")
      .replace('highlight: white', "highlight: '#123456'");
    writeFileSync(sheet(), raw);
    return raw;
  };

  it('is suggested by validate, and moves the colors into tokens', async () => {
    withRawColors();
    const invalid = await stanza('validate', 'project');
    expect(invalid.code).toBe(1);
    expect(invalid.out).toContain('error raw-color');
    expect(invalid.out).toContain('stanza format --fix-stylesheet');

    const fixed = await stanza('format', 'project', '--fix-stylesheet');
    expect(fixed.code).toBe(0);
    expect(fixed.out).toContain(
      'reformatted styles/default.yaml (2 values to tokens, 1 token added)',
    );
    const text = readFileSync(sheet(), 'utf8');
    expect(text).toContain('background: surface');
    expect(text).toContain('highlight: color-123456');
    expect(text).toContain("color-123456: '#123456'");
    expect((await stanza('validate', 'project')).code).toBe(0);

    const again = await stanza('format', 'project', '--fix-stylesheet');
    expect(again.out).toBe('Checked 2 documents: 0 reformatted, 0 refused.\n');
    expect(readFileSync(sheet(), 'utf8')).toBe(text);
  });

  it('only lists the stylesheet when checking', async () => {
    const raw = withRawColors();
    const result = await stanza('format', 'project', '--fix-stylesheet', '--check');
    expect(result.code).toBe(1);
    expect(result.out).toContain('not canonical styles/default.yaml (2 values to tokens');
    expect(readFileSync(sheet(), 'utf8')).toBe(raw);
  });

  it('needs a project, and belongs to format', async () => {
    const single = await stanza('format', 'project/documents/reference.k.md', '--fix-stylesheet');
    expect(single.code).toBe(2);
    expect(single.err).toContain('--fix-stylesheet needs a project directory');
    const other = await stanza('validate', 'project', '--fix-stylesheet');
    expect(other.code).toBe(2);
    expect(other.err).toContain('--fix-stylesheet applies to format only');
  });
});

describe.each(['stanza', 'phrase'])('stanza migrate on a project of %s', (old) => {
  /** Turns the copied example project back into a project of an older format (ADR 0208). */
  function makeLegacy(): void {
    const project = join(work, 'project');
    const files = [
      ['keimeno.yaml', `${old}.yaml`],
      ['styles/default.yaml', 'styles/default.yaml'],
      ['documents/introduction.k.md', `documents/introduction.${old}.md`],
      ['documents/reference.k.md', `documents/reference.${old}.md`],
    ];
    for (const [from = '', to = ''] of files) {
      const text = readFileSync(join(project, ...from.split('/')), 'utf8')
        .replace(/^keimeno-format:/gm, `${old}-format:`)
        .replace(/^<!-- keimeno:/gm, `<!-- ${old}:`)
        .replace(/\(keimeno:/g, `(${old}:`);
      rmSync(join(project, ...from.split('/')));
      writeFileSync(join(project, ...to.split('/')), text);
    }
  }

  it('reports the project in validate and names the fix', async () => {
    makeLegacy();
    const result = await stanza('validate', 'project');
    expect(result.code).toBe(1);
    expect(result.out).toContain(`${old}.yaml: error legacy-format:`);
    expect(result.out).toContain('stanza migrate');
  });

  it('lists the files with --check and writes nothing', async () => {
    makeLegacy();
    const result = await stanza('migrate', 'project', '--check');
    expect(result.code).toBe(1);
    expect(result.out).toContain(`to migrate ${old}.yaml -> keimeno.yaml`);
    expect(result.out).toContain(
      `to migrate documents/introduction.${old}.md -> documents/introduction.k.md`,
    );
    expect(existsSync(join(work, 'project', `${old}.yaml`))).toBe(true);
    expect(existsSync(join(work, 'project', 'keimeno.yaml'))).toBe(false);
  });

  it('migrates the files, after which the project validates and a second run does nothing', async () => {
    makeLegacy();
    const result = await stanza('migrate', 'project');
    expect(result.code).toBe(0);
    expect(result.out).toContain('Migrated 4 files; IDs are unchanged.');
    for (const file of [`${old}.yaml`, `documents/introduction.${old}.md`]) {
      expect(existsSync(join(work, 'project', ...file.split('/')))).toBe(false);
    }
    expect(readFileSync(join(work, 'project', 'keimeno.yaml'), 'utf8')).toContain(
      'keimeno-format: 1',
    );
    expect((await stanza('validate', 'project')).code).toBe(0);
    const again = await stanza('migrate', 'project');
    expect(again.code).toBe(0);
    expect(again.out).toContain('nothing to migrate');
  });
});

describe('stanza review send (ADR 0088)', () => {
  const DOCUMENT = 'project/documents/introduction.k.md';
  const pushed = (): string => join(work, 'review', 'introduction.docx');
  /** The pushed file as Word leaves it after a save: only the modified time changes. */
  const saveInWord = (): void => {
    const files = unzipSync(readFileSync(pushed()));
    const core = strFromU8(files['docProps/core.xml'] ?? new Uint8Array());
    files['docProps/core.xml'] = strToU8(
      core.replace(
        /(<dcterms:modified\b[^>]*>)[^<]*/,
        (_match, open: string) => `${open}2026-11-24T17:37:12.1234567Z`,
      ),
    );
    writeFileSync(pushed(), zipSync(files));
  };

  it('writes the document to a folder, replaces it, and refuses a save that was not pulled', async () => {
    mkdirSync(join(work, 'review'));
    const first = await stanza('review', 'send', DOCUMENT, 'review', 'project');
    expect(first.err).toBe('');
    expect(first.code).toBe(0);
    expect(first.out).toBe(
      'Wrote review/introduction.docx, built from documents/introduction.k.md.\n',
    );
    const again = await stanza('review', 'send', DOCUMENT, 'review', 'project');
    expect(again.out).toBe(
      'Replaced review/introduction.docx, built from documents/introduction.k.md.\n',
    );

    saveInWord();
    const saved = readFileSync(pushed());
    const refused = await stanza('review', 'send', DOCUMENT, 'review', 'project');
    expect(refused.code).toBe(2);
    expect(refused.err).toContain(
      'review/introduction.docx was saved in Word on 2026-11-24 17:37 UTC, after it was sent, and the comments of that version were not brought in.',
    );
    expect(readFileSync(pushed())).toEqual(saved);

    const forced = await stanza('review', 'send', DOCUMENT, 'review', 'project', '--force');
    expect(forced.out).toContain('Replaced review/introduction.docx');
    expect(readFileSync(pushed())).not.toEqual(saved);
  });

  it('says that the comments of a file it replaces are no longer in it', async () => {
    mkdirSync(join(work, 'review'));
    await stanza('review', 'send', DOCUMENT, 'review', 'project');
    const files = unzipSync(readFileSync(pushed()));
    files['word/comments.xml'] = strToU8(
      '<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        '<w:comment w:id="0" w:author="Ada"><w:p><w:r><w:t>Why?</w:t></w:r></w:p></w:comment>' +
        '</w:comments>',
    );
    writeFileSync(pushed(), zipSync(files));
    const again = await stanza('review', 'send', DOCUMENT, 'review', 'project');
    expect(again.out).toContain(
      '  review/introduction.docx had 1 comment. The new file is a clean copy of the document, so they are no longer in it; they stay in the review documents, where none of their threads is open.\n',
    );
  });

  it('writes a new file beside it with --new, and to a path that is given', async () => {
    mkdirSync(join(work, 'review'));
    await stanza('review', 'send', DOCUMENT, 'review', 'project');
    const fresh = await stanza('review', 'send', DOCUMENT, 'review', 'project', '--new');
    expect(fresh.code).toBe(0);
    expect(fresh.out).toMatch(/^Wrote review\/introduction-\d{4}-\d{2}-\d{2}\.docx, /);
    const named = await stanza('review', 'send', DOCUMENT, 'review/for-anna.docx', 'project');
    expect(named.out).toContain('Wrote review/for-anna.docx');
    expect(existsSync(join(work, 'review', 'for-anna.docx'))).toBe(true);
  });

  it('says what is wrong with the arguments', async () => {
    expect((await stanza('review', 'send', DOCUMENT, 'nowhere', 'project')).err).toContain(
      'the destination nowhere must be a folder that exists, or a .docx file.',
    );
    expect((await stanza('review', 'send', 'elsewhere/a.k.md', '.', 'project')).err).toContain(
      'elsewhere/a.k.md is not in the project project.',
    );
    expect((await stanza('build', 'project', '--new')).err).toContain(
      '--new and --force apply to review send only.',
    );
  });
});

describe('stanza review get <folder> (ADR 0211)', () => {
  const DOCUMENT = 'project/documents/introduction.k.md';

  it('brings in the comments of every document in the folder, and nothing the second time', async () => {
    const folder = join(work, 'review');
    mkdirSync(folder);
    await stanza('review', 'send', DOCUMENT, 'review', 'project');
    await stanza('review', 'send', 'project/documents/reference.k.md', 'review', 'project');
    const files = unzipSync(readFileSync(join(folder, 'introduction.docx')));
    files['docProps/core.xml'] = strToU8(
      strFromU8(files['docProps/core.xml'] ?? new Uint8Array()).replace(
        /(<dcterms:modified\b[^>]*>)[^<]*/,
        (_match, open: string) => `${open}2027-01-02T10:00:00Z`,
      ),
    );
    files['word/comments.xml'] = strToU8(
      '<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        '<w:comment w:id="0" w:author="Ada"><w:p><w:r><w:t>Why?</w:t></w:r></w:p></w:comment>' +
        '</w:comments>',
    );
    writeFileSync(join(folder, 'introduction.docx'), zipSync(files));
    writeFileSync(join(folder, '~$introduction.docx'), 'The lock file of Word.');

    const first = await stanza('review', 'get', 'review', 'project');
    expect(first.out).toBe(
      'documents/introduction.k.md (introduction.docx): 1 new comment, in reviews/introduction-2027-01-02.k.md\n' +
        'documents/reference.k.md (reference.docx): nothing new\n' +
        '1 new comment in 1 document.\n',
    );
    expect(first.code).toBe(0);

    writeFileSync(join(folder, 'broken.docx'), 'no file of Word');
    const second = await stanza('review', 'get', 'review', 'project');
    expect(second.out).toContain('documents/introduction.k.md (introduction.docx): nothing new\n');
    expect(second.out).toContain('broken.docx: could not be read.');
    expect(second.out).toContain('No new comments.\n');
    expect(second.code).toBe(1);
  });

  it('names the new words for the old ones', async () => {
    expect((await stanza('review', 'pull', 'a.docx')).err).toContain(
      'review pull is now called review get.',
    );
    expect((await stanza('review', 'push', DOCUMENT, '.')).err).toContain(
      'review push is now called review send.',
    );
  });
});

describe('stanza review inspect', () => {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  /** A reviewed file: one comment in the bookmark of the first heading, one before any bookmark. */
  const writeReviewed = (): void => {
    const body =
      `<w:p><w:commentRangeStart w:id="1"/><w:r><w:t>Title</w:t></w:r><w:commentRangeEnd w:id="1"/></w:p>` +
      `<w:p><w:bookmarkStart w:id="1" w:name="stanza_k7m2q9x4zb"/><w:commentRangeStart w:id="0"/>` +
      `<w:r><w:t>Heading</w:t></w:r><w:commentRangeEnd w:id="0"/><w:bookmarkEnd w:id="1"/></w:p>`;
    const comments =
      `<w:comment w:id="0" w:author="Manager" w:date="2026-11-21T10:00:00Z"><w:p><w:r><w:t>Why?</w:t></w:r></w:p></w:comment>` +
      `<w:comment w:id="1" w:author="Manager"><w:p><w:r><w:t>On the title.</w:t></w:r></w:p></w:comment>`;
    writeFileSync(
      join(work, 'reviewed.docx'),
      zipSync({
        'word/document.xml': strToU8(`<w:document ${W}><w:body>${body}</w:body></w:document>`),
        'word/comments.xml': strToU8(`<w:comments ${W}>${comments}</w:comments>`),
      }),
    );
  };

  it('lists comments by document and heading, and reports the rest', async () => {
    writeReviewed();
    const result = await stanza('review', 'inspect', 'reviewed.docx', 'project');
    expect(result.code).toBe(1);
    expect(result.out).toContain(
      'reviewed.docx: 1 bookmark, 2 comments, built from documents/introduction.k.md.',
    );
    expect(result.out).toContain('documents/introduction.k.md: ');
    // Without commentsExtensible.xml, `w:date` is local time whatever its `Z` says (ADR 0084).
    expect(result.out).toContain(
      '(#k7m2q9x4zb)\n    Manager, 2026-11-21 10:00 (time zone unknown): Why?',
    );
    expect(result.out).toContain('Not placed: 1 comment without a block of the project.');
    expect(result.out).toContain('    Manager: On the title.');
    expect(result.out).toContain(
      'no bookmark in the file (added since the build, or lost in review)',
    );
  });

  it('needs inspect or get and a Word file', async () => {
    const result = await stanza('review', 'reviewed.docx');
    expect(result.code).toBe(2);
    expect(result.err).toContain('review needs inspect or get and a Word file');
  });

  it('pulls the comments into a new review document, and keeps it out of the build', async () => {
    writeReviewed();
    const result = await stanza('review', 'get', 'reviewed.docx', 'project');
    expect(result.code).toBe(0);
    expect(result.out).toContain(
      'Wrote reviews/introduction-undated.k.md, the review of documents/introduction.k.md.',
    );
    expect(result.out).toContain('Edits not checked: the file has no revision stamp.');
    const written = readFileSync(
      join(work, 'project', 'reviews', 'introduction-undated.k.md'),
      'utf8',
    );
    expect(written).toContain('reviews: "documents/introduction.k.md"');
    expect(written).toContain('Status: open.');
    const built = await stanza('build', 'project');
    expect(built.out).toContain('Wrote 2 files to build/.');
  });
});

describe('stanza hints (ADR 0152)', () => {
  it('lists the hints of each document with its line, and exits 0 whatever it finds', async () => {
    const file = join(work, 'project', 'documents', 'introduction.k.md');
    writeFileSync(file, `${readFileSync(file, 'utf8')}\n**A bold line**\n`);
    const before = readFileSync(file, 'utf8');
    const result = await stanza('hints', 'project');
    expect(result.code).toBe(0);
    expect(result.out).toMatch(
      /^documents\/introduction\.k\.md:\d+: bold-line-heading: Make heading/m,
    );
    expect(result.out).toMatch(/\d+ hints? in \d+ documents?\. Use them in the Hints tab/);
    expect(readFileSync(file, 'utf8')).toBe(before);
  });

  it('narrows to the files named, and says when there are none', async () => {
    const result = await stanza('hints', 'project', '--file', 'documents/reference.k.md');
    expect(result.code).toBe(0);
    expect(result.out).not.toContain('introduction');
  });
});

describe('stanza records (B-466)', () => {
  const REGISTER = fileURLToPath(new URL('../../../examples/risk-register/', import.meta.url));
  const list = (...options: string[]): ReturnType<typeof stanza> =>
    stanza('records', 'list', 'risks', REGISTER, ...options);

  it('lists the records with their fields, without the long text', async () => {
    const result = await list();
    expect(result).toMatchObject({ code: 0, err: '' });
    const lines = result.out.split('\n');
    expect(lines[0]).toMatch(/^number {2}title {2,}owner {2,}likelihood {2}impact/);
    expect(lines[0]).not.toContain('mitigation');
    expect(lines[1]).toMatch(/^R-001 {3}The basement floods in heavy rain {2,}Ann Example/);
    expect(result.out).toMatch(/\n\n4 records\.\n$/);
  });

  it('filters and sorts as a view does, and shows the fields that are asked for', async () => {
    const result = await list(
      '--filter',
      'status=open',
      '--filter',
      'impact=high',
      '--filter',
      'impact=low',
      '--sort=-likelihood,number',
      '--fields',
      'likelihood, number',
    );
    expect(result.out).toBe(
      'likelihood  number\nmedium      R-001\nlow         R-002\n\n2 records.\n',
    );
  });

  it('gives JSON with the canonical values and where each record is', async () => {
    const result = await list('--json', '--fields', 'cost,insured,review', '--sort', 'number');
    const records = JSON.parse(result.out) as unknown[];
    expect(records).toHaveLength(4);
    expect(records[0]).toEqual({
      key: 'R-001',
      values: { cost: '25000', insured: 'yes', review: '2027-03-01' },
      source: { path: 'data/risks.yaml', line: 1 },
    });
  });

  it('shows one record, its text under its fields', async () => {
    const result = await stanza('records', 'get', 'risks', 'R-002', REGISTER);
    expect(result.code).toBe(0);
    expect(result.out).toMatch(/^number: R-002\ntitle: The main server fails\nowner: Ben Sample\n/);
    expect(result.out).toMatch(
      /\nstatus: open\n\nmitigation:\n\nA second server takes over within an hour\.\n$/,
    );
    const same = await stanza('records', 'get', 'risks', 'R-002', REGISTER, '--json');
    expect(JSON.parse(same.out)).toMatchObject({ key: 'R-002', values: { cost: '8000' } });
  });

  it('names a set, a field, a value or a key that is not there, with exit code 1', async () => {
    const refused = async (...argv: string[]): Promise<string> => {
      const result = await stanza('records', ...argv);
      expect(result).toMatchObject({ code: 1, out: '' });
      return result.err;
    };
    expect(await refused('list', 'dangers', REGISTER)).toMatch(
      /"dangers" is no set of the catalogue; the sets are .*owners, risks/,
    );
    expect(await refused('list', 'risks', REGISTER, '--fields', 'colour')).toMatch(
      /"colour" is no field of risk; its fields are number, title/,
    );
    expect(await refused('list', 'risks', REGISTER, '--filter', 'status=done')).toMatch(
      /done is not one of open, mitigated, closed/,
    );
    expect(await refused('list', 'risks', REGISTER, '--filter', 'owner=Ann')).toMatch(
      /filters on a choice or yes-no field/,
    );
    expect(await refused('get', 'risks', 'R-009', REGISTER)).toMatch(
      /no record of "risks" has the key "R-009"; it has 4 records/,
    );
  });

  it('says when the set has errors, and gives an error for a key of two records', async () => {
    const root = join(work, 'register');
    cpSync(REGISTER, root, { recursive: true, filter: (source) => basename(source) !== 'build' });
    const file = join(root, 'data', 'risks.yaml');
    writeFileSync(file, readFileSync(file, 'utf8').replace('R-002', 'R-001'));
    const all = await stanza('records', 'list', 'risks', root);
    expect(all.code).toBe(0);
    expect(all.err).toContain('the set "risks" has errors');
    const one = await stanza('records', 'get', 'risks', 'R-001', root);
    expect(one.code).toBe(1);
    expect(one.err).toContain('2 records of "risks" have the key "R-001"');
  });

  describe('set and new', () => {
    const root = (): string => join(work, 'register');
    const file = (): string => join(root(), 'data', 'risks.yaml');
    const text = (): string => readFileSync(file(), 'utf8').replaceAll('\r\n', '\n');
    beforeEach(() => {
      cpSync(REGISTER, root(), {
        recursive: true,
        filter: (source) => basename(source) !== 'build',
      });
    });

    it('changes one record and says where', async () => {
      const before = text();
      const result = await stanza('records', 'set', 'risks', 'R-002', root(), 'status=closed');
      expect(result).toMatchObject({ code: 0, err: '' });
      expect(result.out).toMatch(/^data\/risks\.yaml: R-002 changed\.\n/);
      expect(text().split('\n')).toHaveLength(before.split('\n').length);
      expect((await stanza('records', 'get', 'risks', 'R-002', root())).out).toContain(
        'status: closed\n',
      );
      const again = await stanza('records', 'set', 'risks', 'R-002', root(), 'status=closed');
      expect(again.out).toBe('data/risks.yaml: R-002 has these values already.\n');
    });

    it('writes nothing when a value does not fit, or there is no such record', async () => {
      const before = text();
      const unfit = await stanza('records', 'set', 'risks', 'R-002', root(), 'status=x', 'cost=1');
      expect(unfit).toMatchObject({ code: 1, out: '' });
      expect(unfit.err).toMatch(/^data\/risks\.yaml:\d+: error value-not-allowed: .*\nNothing was/);
      const gone = await stanza('records', 'set', 'risks', 'R-009', root(), 'status=open');
      expect(gone).toMatchObject({ code: 1, out: '' });
      expect(gone.err).toMatch(/has no record R-009.*\nNothing was written\./);
      expect(text()).toBe(before);
    });

    it('adds a record, its long text from a file or the standard input', async () => {
      writeFileSync(join(work, 'why.md'), 'Lock the door.\n\n- At night\n');
      const values = ['title=Theft = loss', 'likelihood=low', 'impact=high', 'status=open'];
      const result = await stanza(
        ...['records', 'new', 'risks', root(), ...values, '--text-file', 'why.md'],
      );
      expect(result).toMatchObject({ code: 0, err: '' });
      expect(result.out).toMatch(/^data\/risks\.yaml: R-005 added\.\n/);
      const added = await stanza('records', 'get', 'risks', 'R-005', root());
      expect(added.out).toContain('title: Theft = loss\n');
      expect(added.out).toContain('mitigation:\n\nLock the door.\n\n- At night\n');

      const code = await run(
        ['records', 'set', 'risks', 'R-005', root(), '--text-file', 'mitigation=-'],
        {
          cwd: work,
          stdin: () => Promise.resolve('Two locks.\n'),
          stdout: () => undefined,
          stderr: () => undefined,
        },
      );
      expect(code).toBe(0);
      expect(text()).toContain('  mitigation: Two locks.\n');
      const missing = await stanza(
        ...['records', 'set', 'risks', 'R-005', root(), '--text-file', 'no.md'],
      );
      expect(missing).toMatchObject({ code: 2, err: 'stanza: no.md cannot be read.\n' });
    });
  });
});
