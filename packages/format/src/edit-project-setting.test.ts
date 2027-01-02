import { describe, expect, it } from 'vitest';
import { editReviewFolder, editReviewProtection } from './edit-project-setting.js';
import { parseProject } from './project.js';

const LINK = "https://example.sharepoint.com/:f:/s/Team/Abc?e=x'1";
const BASE = "keimeno-format: 1\nstylesheet: 'styles/default.yaml'\n";

describe('editReviewFolder (ADR 0211)', () => {
  const edited = (source: string): string => {
    const edit = editReviewFolder(source, LINK);
    if (!edit.ok) throw new Error(edit.message);
    return edit.text;
  };

  it('adds the address at the end and leaves the rest as it is written', () => {
    const source = `# Our project\n${BASE}terms: glossary # the terms`;
    const text = edited(source.replace('terms: glossary # the terms', "title: 'T' # a title"));
    expect(text.startsWith(`# Our project\n${BASE}title: 'T' # a title\nreview-folder: `)).toBe(
      true,
    );
    expect(parseProject(text).settings.reviewFolder).toBe(LINK);
    expect(edited(BASE.replaceAll('\n', '\r\n'))).toMatch(/\r\nreview-folder: .*\r\n$/);
  });

  it('replaces the address that is there, also a wrong or an empty one', () => {
    for (const old of ['https://example.org/old', "'C:/Review'", '']) {
      const text = edited(`${BASE}review-folder: ${old} # where\ntitle: 'T'\n`);
      expect(text).toContain("# where\ntitle: 'T'\n");
      expect(parseProject(text)).toMatchObject({
        settings: { reviewFolder: LINK },
        diagnostics: [],
      });
    }
  });

  it('refuses what is no address, and a project file with errors', () => {
    expect(editReviewFolder(BASE, 'http://example.org').ok).toBe(false);
    expect(editReviewFolder(BASE, 'C:\\Review').ok).toBe(false);
    expect(editReviewFolder('keimeno-format: 1\nunknown: 1\n', LINK).ok).toBe(false);
  });
});

describe('editReviewProtection (B-523)', () => {
  it('changes the setting where it is and keeps its comment', () => {
    const source = `${BASE}review-protection: comments # desktop only\ntitle: 'T'\n`;
    expect(editReviewProtection(source, 'none')).toEqual({
      ok: true,
      text: source.replace('comments #', 'none #'),
    });
  });
});
