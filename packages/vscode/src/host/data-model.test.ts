import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadProject, type ProjectStorage } from '@stanza/project';
import { parseProject } from '@stanza/format';
import { dataChangeCount, dataModel, fieldSources } from './data-model.js';

const EXAMPLE = fileURLToPath(new URL('../../../../examples/risk-register', import.meta.url));

/** The example project on disk, with some files replaced or added in memory. */
function storage(overrides: Readonly<Record<string, string>> = {}): ProjectStorage {
  const read = async (path: string): Promise<string> =>
    overrides[path] ?? (await readFile(join(EXAMPLE, path), 'utf8'));
  return {
    readText: read,
    readBytes: async (path) => new TextEncoder().encode(await read(path)),
    list: async (directory) => {
      const entries = await readdir(join(EXAMPLE, directory), { withFileTypes: true });
      const names = new Set(entries.map((entry) => entry.name));
      const added = Object.keys(overrides)
        .filter((path) => path.startsWith(directory === '' ? '' : `${directory}/`))
        .map((path) => path.slice(directory === '' ? 0 : directory.length + 1))
        .filter((rest) => !rest.includes('/') && !names.has(rest))
        .map((name) => ({ name, directory: false }));
      return [
        ...entries
          .filter((entry) => entry.name !== 'build')
          .map((entry) => ({ name: entry.name, directory: entry.isDirectory() })),
        ...added,
      ];
    },
    writeFile: () => Promise.reject(new Error('read only')),
    writeText: () => Promise.reject(new Error('read only')),
  };
}

async function model(overrides: Readonly<Record<string, string>> = {}) {
  const project = await loadProject(storage(overrides));
  if (project.settings === undefined) throw new Error('The example has errors.');
  return dataModel(project, project.settings);
}

describe('dataModel', () => {
  it('lists records under a heading as a set in a document, each opened at its heading', async () => {
    const { sets } = await model({
      'extra.k.md':
        '---\nkeimeno-format: 3\n---\n\n<!-- keimeno: #aaaaaaaaaa records="risk" set="new-risks" -->\n## New risks\n\n<!-- keimeno: #bbbbbbbbbb -->\n### R-101: Theft\n\n- likelihood: low\n- impact: high\n- status: open\n',
    });
    const set = sets.find((each) => each.name === 'new-risks');
    expect(set).toMatchObject({
      group: 'documents',
      source: 'sections of the type risk, in extra.k.md',
      typeFrom: 'annotation',
      type: 'risk',
      problems: [],
    });
    expect(set?.access).toBeUndefined();
    expect(set?.records).toMatchObject([
      { key: 'R-101', source: { path: 'extra.k.md', nodeId: 'bbbbbbbbbb' } },
    ]);
  });

  it('lists the sets by where they are, with their source, type, access and records', async () => {
    const { sets } = await model();
    const risks = sets.find((set) => set.name === 'risks');
    const owners = sets.find((set) => set.name === 'owners');
    const actions = sets.find((set) => set.name === 'actions');
    expect(risks).toMatchObject({
      group: 'files',
      source: 'data/risks.yaml',
      type: 'risk',
      typeFrom: 'catalogue',
      key: 'number',
      access: 'owned',
      catalogued: true,
    });
    expect(owners).toMatchObject({ group: 'files', access: 'read-only' });
    expect(actions).toMatchObject({ group: 'tables', typeFrom: 'annotation', type: 'action' });
    // The table names its set; the catalogue has no entry for it (ADR 0151).
    expect(actions?.source).toBe('a table of the type action, in documents/register.k.md');
    expect(risks?.records[0]).toMatchObject({
      place: 1,
      key: 'R-001',
      source: { path: 'data/risks.yaml', line: 1 },
      problems: 0,
    });
    expect(risks?.records[0]?.values['title']).toBe('The basement floods in heavy rain');
    expect(risks?.fields.map((field) => field.name)).toContain('mitigation');
    expect(actions?.records[0]?.source).toEqual({
      path: 'documents/register.k.md',
      nodeId: 'ac7k2m9x4b',
    });
  });

  it('gives the records of an owned file as written, and the key of a new record', async () => {
    const { sets } = await model();
    const risks = sets.find((set) => set.name === 'risks');
    const owners = sets.find((set) => set.name === 'owners');
    expect(risks?.nextKey).toBe('R-005');
    expect(risks?.records[0]?.written).toMatchObject({
      number: 'R-001',
      cost: '25000',
      insured: 'yes',
      review: '2027-03-01',
    });
    // The actions in the register refer to risks; removing one would leave them without it.
    expect(risks?.records[0]?.referredBy).toEqual([
      {
        set: 'actions',
        place: 1,
        key: 'A-01',
        field: 'risk',
        source: { path: 'documents/register.k.md', nodeId: expect.any(String) as string },
      },
    ]);
    expect(risks?.records[2]?.referredBy).toEqual([]);
    // A file that is not owned is not edited, so it needs neither.
    expect(owners?.nextKey).toBeUndefined();
    expect(owners?.records[0]?.written).toBeUndefined();
  });

  it('gives the views that show a set and the sets that refer to it', async () => {
    const { sets } = await model();
    const risks = sets.find((set) => set.name === 'risks');
    expect(risks?.views.map((view) => [view.document, view.layout, view.name])).toEqual([
      ['documents/register.k.md', 'grid', 'The open risks'],
      ['documents/register.k.md', 'key-value', 'Risk R-001'],
      // A view without a caption is named by its section.
      ['documents/register.k.md', 'grid', 'Risks dealt with'],
    ]);
    expect(risks?.referredBy).toEqual([{ set: 'actions', field: 'risk', records: 3 }]);
    const owners = sets.find((set) => set.name === 'owners');
    expect(owners?.referredBy.map((referral) => referral.set)).toEqual(['risks']);
  });

  it('lists the record types with their sets, and the document types', async () => {
    const result = await model();
    expect(result.recordTypes.map((type) => [type.name, type.sets])).toEqual([
      ['risk', ['risks']],
      ['owner', ['owners']],
      ['action', ['actions']],
    ]);
    expect(result.recordTypes[0]?.fields[0]).toMatchObject({
      name: 'number',
      label: 'No.',
      type: { kind: 'text' },
      required: true,
      sequence: 'R-000',
      filled: 4,
    });
    expect(result.problemCount).toEqual({ shown: 0, accepted: 0 });
  });

  it('gives each field its records and values, and what uses the type', async () => {
    const result = await model();
    const risk = result.recordTypes.find((type) => type.name === 'risk');
    const status = risk?.fields.find((field) => field.name === 'status');
    expect(risk?.records).toBe(4);
    expect(status?.filled).toBe(4);
    expect(status?.counts?.map((each) => each.value)).toEqual(['open', 'mitigated', 'closed']);
    expect(status?.counts?.reduce((sum, each) => sum + each.count, 0)).toBe(4);
    expect(status?.views.map((view) => view.document)).toEqual([
      'documents/register.k.md',
      'documents/register.k.md',
    ]);
    expect(risk?.views.map((view) => view.layout)).toEqual(['grid', 'key-value', 'grid']);
    expect(risk?.referredBy).toEqual([{ type: 'action', field: 'risk' }]);
    const owner = result.recordTypes.find((type) => type.name === 'owner');
    expect(owner?.referredBy).toEqual([{ type: 'risk', field: 'owner' }]);
    expect(owner?.forms).toEqual([]);
    expect(owner?.documentTypes).toEqual([]);
  });

  it('gives the forms of a type, and the settings of the project (ADR 0215)', async () => {
    const project = (await readFile(join(EXAMPLE, 'keimeno.yaml'), 'utf8')).replace(
      'record-types:',
      'metadata-fields:\n  department: { type: string }\n\nrecord-types:',
    );
    const register = (await readFile(join(EXAMPLE, 'documents/register.k.md'), 'utf8')).concat(
      '\n<!-- keimeno: #fm1abcdefg form="owner" -->\n| Name | Ann |\n| --- | --- |\n',
    );
    const result = await model({
      'keimeno.yaml': project,
      'documents/register.k.md': register,
    });
    expect(result.recordTypes.find((type) => type.name === 'owner')?.forms).toEqual([
      { document: 'documents/register.k.md', nodeId: 'fm1abcdefg' },
    ]);
    expect(result.project).toMatchObject({
      title: 'Risk register',
      stylesheet: 'styles/register.yaml',
      authors: ['Project Office'],
      classification: 'Internal',
      commentsOnly: false,
      properties: [{ name: 'department', label: 'Department', type: 'string', documents: 0 }],
      links: [],
      documents: 1,
    });
  });

  it('gives the problems of a set with their record, place and way out', async () => {
    const text = await readFile(join(EXAMPLE, 'data/risks.yaml'), 'utf8');
    const broken = text.replace('  status: open\n', '  status: wilted\n');
    const { sets, problemCount } = await model({ 'data/risks.yaml': broken });
    const risks = sets.find((set) => set.name === 'risks');
    expect(risks?.problems).toHaveLength(1);
    expect(risks?.problems[0]).toMatchObject({
      severity: 'error',
      code: 'value-not-allowed',
      state: 'shown',
      place: 1,
      source: { path: 'data/risks.yaml', line: 1 },
      notAllowed: { field: 'status', value: 'wilted' },
    });
    expect(risks?.records[0]?.problems).toBe(1);
    expect(problemCount).toEqual({ shown: 1, accepted: 0 });
  });

  it('counts a problem the baseline accepts apart, and leaves out one a level turns off', async () => {
    const text = await readFile(join(EXAMPLE, 'data/risks.yaml'), 'utf8');
    const broken = text.replace('  status: open\n', '  status: wilted\n');
    const accepted = await model({
      'data/risks.yaml': broken,
      'keimeno-baseline.yaml': 'data/risks.yaml:\n  value-not-allowed: 1\n',
    });
    expect(accepted.problemCount).toEqual({ shown: 0, accepted: 1 });
    expect(accepted.sets.find((set) => set.name === 'risks')?.problems[0]?.state).toBe('accepted');
    const project = await readFile(join(EXAMPLE, 'keimeno.yaml'), 'utf8');
    const off = await model({
      'data/risks.yaml': broken,
      'keimeno.yaml': `${project}\nchecks:\n  value-not-allowed: 'off'\n`,
    });
    expect(off.problemCount).toEqual({ shown: 0, accepted: 0 });
    expect(off.sets.find((set) => set.name === 'risks')?.problems).toEqual([]);
  });

  it('shows a set of the catalogue that cannot be read, with the problem of the catalogue', async () => {
    const project = await readFile(join(EXAMPLE, 'keimeno.yaml'), 'utf8');
    const { sets } = await model({
      'keimeno.yaml': project.replace(
        'data:\n',
        "data:\n  missing: { source: 'documents/register.k.md#zz0000zz00' }\n",
      ),
    });
    const missing = sets.find((set) => set.name === 'missing');
    expect(missing?.records).toEqual([]);
    expect(missing?.problems.map((problem) => problem.code)).toEqual(['invalid-source']);
    expect(missing?.problems[0]?.source).toEqual({ path: 'keimeno.yaml' });
  });
});

describe('fieldSources (B-364)', () => {
  it('says where each type with records takes a field from, and where only the fields give it', async () => {
    const text = await readFile(
      fileURLToPath(new URL('../../../../docs/keimeno.yaml', import.meta.url)),
      'utf8',
    );
    const { settings } = parseProject(text);
    const of = (field: string) =>
      fieldSources(settings, 'backlog-item', field).map(
        (each) => `${each.documentType}: ${each.kind}`,
      );
    expect(of('theme')).toEqual([
      'backlog: group',
      'backlog-done: fields',
      'release-notes: fields',
    ]);
    expect(of('text')).toEqual(['backlog: body', 'backlog-done: body', 'release-notes: body']);
    expect(of('number')).toEqual(['backlog: key', 'backlog-done: key', 'release-notes: key']);
    expect(of('size')).toEqual([]);
    expect(fieldSources(settings, 'adr', 'number')).toEqual([]);
  });
});

describe('dataChangeCount', () => {
  const BASE = `keimeno-format: 1
stylesheet: house.yaml
record-types:
  risk:
    fields:
      title: { type: text }
data:
  risks: { source: 'risks.csv', type: risk }
`;

  it('counts nothing for the same text, and each part that differs', () => {
    expect(dataChangeCount(BASE, BASE)).toBe(0);
    expect(dataChangeCount(BASE, BASE.replace('{ type: text }', '{ type: number }'))).toBe(1);
    expect(
      dataChangeCount(
        BASE,
        `${BASE.replace('risks.csv', 'r.csv')}checks:\n  missing-section: warning\n`,
      ),
    ).toBe(2);
    // Each setting of the project, each property and each link shortcut counts (ADR 0215).
    expect(
      dataChangeCount(
        BASE,
        `${BASE.replace('house', 'other')}title: T
defaults: { authors: [Ann], classification: Internal }
metadata-fields:
  a: { type: string }
  b: { type: list }
link-schemes: { jira: 'https://example.com/{id}' }
`,
      ),
    ).toBe(7);
  });

  it('counts a change of a comment as one', () => {
    expect(dataChangeCount(BASE, `# A note.\n${BASE}`)).toBe(1);
  });
});
