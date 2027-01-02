import { describe, expect, it } from 'vitest';
import {
  editProjectData,
  type DataChange,
  type DataPart,
  type ProjectSettingKey,
} from './edit-project-data.js';
import { parseProject } from './project.js';

const LINK = "https://example.sharepoint.com/:f:/s/Team/Abc?e=x'1";
const BASE = "keimeno-format: 1\nstylesheet: 'styles/default.yaml'\n";

function edit(source: string, part: DataPart, change: DataChange): string {
  const result = editProjectData(source, part, change);
  if (!result.ok) throw new Error(`${result.code}: ${result.message}`);
  expect(parseProject(result.text).diagnostics).toEqual([]);
  return result.text;
}
const set = (source: string, setting: ProjectSettingKey, value: string | string[]): string =>
  edit(source, { part: 'setting', setting }, { kind: 'set', value });
const remove = (source: string, setting: ProjectSettingKey): string =>
  edit(source, { part: 'setting', setting }, { kind: 'remove' });

describe('the settings of a project (ADR 0215)', () => {
  it('adds a setting that is not there, and leaves the rest as it is written', () => {
    const source = `# Our project\n${BASE}\n# The types.\ndocument-types:\n  note: { sections: [] } # why\n`;
    const titled = set(source, 'title', 'A title');
    expect(titled).toBe(source.replace('stylesheet:', "title: 'A title'\nstylesheet:"));
    const linked = set(source, 'review-folder', LINK);
    expect(linked.startsWith(source)).toBe(true);
    expect(parseProject(linked).settings.reviewFolder).toBe(LINK);
    expect(set(BASE.replaceAll('\n', '\r\n'), 'review-folder', LINK)).toMatch(
      /\r\nreview-folder: .*\r\n$/,
    );
  });

  it('changes a setting where it is and keeps its comment', () => {
    const source = `${BASE}review-protection: comments # desktop only\ntitle: 'T'\n`;
    expect(set(source, 'review-protection', 'none')).toBe(source.replace('comments #', 'none #'));
    for (const old of ['https://example.org/old', "'C:/Review'", '']) {
      const text = set(`${BASE}review-folder: ${old} # where\ntitle: 'T'\n`, 'review-folder', LINK);
      expect(text).toContain("# where\ntitle: 'T'\n");
      expect(parseProject(text).settings.reviewFolder).toBe(LINK);
    }
  });

  it('writes the defaults under one key, which goes with the last of them', () => {
    const authors = set(BASE, 'authors', ['Ann', 'Ben']);
    const both = set(authors, 'classification', 'Internal');
    expect(parseProject(both).settings.defaults).toEqual({
      authors: ['Ann', 'Ben'],
      classification: 'Internal',
    });
    expect(remove(both, 'classification')).toBe(authors);
    expect(remove(authors, 'authors')).toBe(BASE);
    expect(remove(BASE, 'authors')).toBe(BASE);
    expect(remove(`${BASE}title: 'T'\n`, 'title')).toBe(BASE);
  });

  it('refuses a value that does not fit', () => {
    const part = { part: 'setting', setting: 'review-folder' } as const;
    for (const value of ['http://example.org', 'C:\\Review']) {
      expect(editProjectData(BASE, part, { kind: 'set', value }).ok).toBe(false);
    }
  });
});

describe('the properties and the link shortcuts of a project (ADR 0215)', () => {
  const FIELD = { part: 'metadata-field', field: 'department' } as const;
  const SCHEME = { part: 'link-scheme', scheme: 'jira' } as const;
  const ADDRESS = 'https://example.com/browse/{id}';

  it('adds the first, and removes the last with its key', () => {
    const one = edit(BASE, FIELD, { kind: 'add', value: { type: 'string', required: true } });
    expect(parseProject(one).settings.fields?.get('department')).toMatchObject({ required: true });
    // An empty list of properties would refuse every property (ADR 0080).
    expect(edit(one, FIELD, { kind: 'remove' })).toBe(BASE);
    const link = edit(BASE, SCHEME, { kind: 'add', value: ADDRESS });
    expect(parseProject(link).settings.linkSchemes).toEqual({ jira: ADDRESS });
    expect(edit(link, SCHEME, { kind: 'remove' })).toBe(BASE);
  });

  it('changes and renames one among others', () => {
    const source = `${BASE}metadata-fields:\n  # Who pays.\n  department: { type: string }\n  tags: { type: list } # free\nlink-schemes:\n  jira: '${ADDRESS}' # issues\n`;
    const renamed = edit(source, FIELD, { kind: 'rename', name: 'unit' });
    expect(renamed).toBe(source.replace('department:', 'unit:'));
    const removed = edit(source, FIELD, { kind: 'remove' });
    expect(parseProject(removed).settings.fields?.size).toBe(1);
    expect(removed).toContain('tags: { type: list } # free\n');
    const moved = edit(source, SCHEME, { kind: 'set', value: 'https://example.org/{id}' });
    expect(moved).toContain("jira: 'https://example.org/{id}' # issues");
  });
});
