import { describe, expect, it } from 'vitest';
import { loadProject } from './load.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';

const settings = `stanza-format: 1
stylesheet: styles/default.yaml
record-types:
  risk:
    fields:
      title: { label: 'Risk', type: text, required: true }
      likelihood: { type: choice, values: [low, medium, high] }
  region:
    key: name
    fields:
      name: { type: text, required: true }
  sale:
    fields:
      number: { type: text, required: true }
      region: { type: reference, to: region }
      amount: { type: number }
  action:
    fields:
      title: { type: text }
      risk: { type: reference, to: risk }
data:
  risks: { source: 'risks.stanza.md#rk7c2m9x4a' }
  regions: { source: 'data/regions.csv', type: region }
  sales: { source: 'data/sales.csv', type: sale, read: { delimiter: ';', decimal: ',' } }
`;

const risks = `---
stanza-format: 1
title: Risks
---

<!-- stanza: #rk7c2m9x4a type="risk" -->
| key | Risk | Likelihood |
| --- | --- | --- |
| r7k2 | Flood | low |
| q8p1 | Fire | Medium |

<!-- stanza: #ac7c2m9x4b type="action" -->
| key | Title | Risk |
| --- | --- | --- |
| a1b2 | Raise the wall | r7k2 |
| c3d4 | Buy pumps | gone |
`;

/** The example project's stylesheet, with these settings, documents and data files. */
function project(files: Record<string, string>) {
  const example = exampleProject();
  const kept = Object.fromEntries(
    Object.entries(example).filter(
      ([path]) => !path.endsWith('.stanza.md') && path !== 'stanza.yaml',
    ),
  );
  return memoryStorage({ ...kept, 'stanza.yaml': settings, ...files });
}

const dataProblems = async (files: Record<string, string>) =>
  (await loadProject(project(files))).diagnostics
    .filter((d) => !['unlisted-document', 'no-documents'].includes(d.code))
    .map((d) => `${d.file}: ${d.code}${d.line !== undefined ? `@${String(d.line)}` : ''}`);

const goodFiles = {
  'risks.stanza.md': risks,
  'data/regions.csv': 'name\nNorth\nSouth\n',
  'data/sales.csv': 'number;region;amount\nS-1;North;1234,5\nS-2;East;3\n',
};

describe('loading the data of a project (ADR 0108)', () => {
  it('reads and checks the sets of the catalogue and the typed tables it does not name', async () => {
    const loaded = await loadProject(project(goodFiles));
    expect(loaded.data.map((d) => [d.name, d.catalogued, d.file, d.set.records.length])).toEqual([
      ['risks', true, 'risks.stanza.md', 2],
      ['regions', true, 'data/regions.csv', 2],
      ['sales', true, 'data/sales.csv', 2],
      // A typed table the catalogue does not name is the set of its type (ADR 0151).
      ['action', true, 'risks.stanza.md', 2],
    ]);
    expect(Object.fromEntries(loaded.data[2]?.set.records[0]?.values ?? [])).toEqual({
      number: 'S-1',
      region: 'North',
      amount: '1234.5',
    });
    expect(await dataProblems(goodFiles)).toEqual([
      // The entry of a typed table is not needed (ADR 0151).
      'stanza.yaml: set-in-catalogue',
      'risks.stanza.md: value-not-allowed',
      'data/sales.csv: unknown-reference@3',
      'risks.stanza.md: unknown-reference',
    ]);
  });

  it('reports a source that names no document or table, and a missing data file', async () => {
    const files = {
      ...goodFiles,
      'stanza.yaml': `${settings}  gone: { source: 'gone.stanza.md#rk7c2m9x4a' }\n  other: { source: 'risks.stanza.md#zzzzzzzzzz' }\n  more: { source: 'data/more.csv', type: region }\n`,
    };
    const problems = await dataProblems(files);
    expect(problems.filter((p) => p.startsWith('stanza.yaml'))).toEqual([
      'stanza.yaml: set-in-catalogue',
      'stanza.yaml: invalid-source',
      'stanza.yaml: invalid-source',
      'stanza.yaml: data-file-unreadable',
    ]);
  });

  it('reports a typed table whose type does not exist', async () => {
    const files = {
      'risks.stanza.md': risks.replace('type="action"', 'type="nothing"'),
      'data/regions.csv': 'name\nNorth\n',
      'data/sales.csv': 'number\nS-1\n',
    };
    expect(await dataProblems(files)).toContain('risks.stanza.md: unknown-record-type');
  });

  it('reports the problems of reading a data file in that file', async () => {
    const files = { ...goodFiles, 'data/regions.csv': 'name\n"North\n' };
    expect(await dataProblems(files)).toContain('data/regions.csv: data-file-unreadable@2');
  });

  it('asks for a key of each record of an owned file, as of a table (ADR 0112)', async () => {
    const actions = { ...goodFiles, 'data/actions.yaml': '- title: Raise the wall\n' };
    const catalogue = (owned: string) =>
      `${settings}  actions: { source: 'data/actions.yaml', type: action${owned} }\n`;
    expect(await dataProblems({ ...actions, 'stanza.yaml': catalogue('') })).not.toContain(
      'data/actions.yaml: missing-key@1',
    );
    expect(await dataProblems({ ...actions, 'stanza.yaml': catalogue(', owned: true') })).toContain(
      'data/actions.yaml: missing-key@1',
    );
  });
});

describe('sets named in their tables (ADR 0151)', () => {
  const plain = settings.replace(/\ndata:\n[\s\S]*$/, '\n');
  const actions = (id: string, rows: string, annotation = '') => `---
stanza-format: 1
title: Actions
---

<!-- stanza: #${id} type="action"${annotation} -->
| key | Title |
| --- | --- |
${rows}
`;
  const load = (files: Record<string, string>) =>
    loadProject(project({ 'stanza.yaml': plain, ...files }));

  it('makes the typed tables of a type one set, named after it, across documents', async () => {
    const loaded = await load({
      'one.stanza.md': actions('ac7c2m9x4a', '| a1b2 | Raise the wall |'),
      'two.stanza.md': actions('ac7c2m9x4b', '| c3d4 | Buy pumps |\n| e5f6 | Test |'),
    });
    const set = loaded.data.find((each) => each.name === 'action');
    expect(set?.catalogued).toBe(true);
    expect(set?.set.records.map((record) => record.key)).toEqual(['a1b2', 'c3d4', 'e5f6']);
    expect(set?.source).toEqual({
      kind: 'tables',
      type: 'action',
      tables: [
        { document: 'one.stanza.md', id: 'ac7c2m9x4a' },
        { document: 'two.stanza.md', id: 'ac7c2m9x4b' },
      ],
      of: [0, 1, 1],
    });
  });

  it('reports a key that two tables of the set have, at the row of the later table', async () => {
    const loaded = await load({
      'one.stanza.md': actions('ac7c2m9x4a', '| a1b2 | Raise the wall |'),
      'two.stanza.md': actions('ac7c2m9x4b', '| c3d4 | Buy pumps |\n| a1b2 | Again |'),
    });
    const duplicate = loaded.diagnostics.find((d) => d.code === 'duplicate-key');
    expect(duplicate).toMatchObject({ file: 'two.stanza.md', nodeId: 'ac7c2m9x4b' });
    // The place is the row in its own table, as the Properties tab counts it.
    expect(duplicate?.path).toBe('action.2');
  });

  it('keeps a table with set="…" apart, in the set of that name', async () => {
    const loaded = await load({
      'one.stanza.md': actions('ac7c2m9x4a', '| a1b2 | Raise the wall |'),
      'two.stanza.md': actions('ac7c2m9x4b', '| a1b2 | Buy pumps |', ' set="two-actions"'),
    });
    expect(loaded.data.map((each) => each.name)).toEqual(
      expect.arrayContaining(['action', 'two-actions']),
    );
    expect(loaded.diagnostics.some((d) => d.code === 'duplicate-key')).toBe(false);
  });

  it('refuses a set that the catalogue names too, or that holds rows of two types', async () => {
    const named = await loadProject(
      project({
        'stanza.yaml': `${plain}data:\n  action: { source: 'data/actions.yaml', type: action }\n`,
        'data/actions.yaml': '- title: Raise the wall\n',
        'one.stanza.md': actions('ac7c2m9x4a', '| a1b2 | Raise the wall |'),
      }),
    );
    expect(named.diagnostics).toContainEqual(
      expect.objectContaining({ file: 'one.stanza.md', code: 'invalid-data-set' }),
    );
    const mixed = await load({
      'one.stanza.md': actions('ac7c2m9x4a', '| a1b2 | Raise the wall |', ' set="mixed"'),
      'two.stanza.md': actions('rk7c2m9x4a', '| r1 | Flood |', ' set="mixed"').replace(
        'type="action"',
        'type="risk"',
      ),
    });
    expect(mixed.diagnostics).toContainEqual(
      expect.objectContaining({ file: 'two.stanza.md', code: 'invalid-data-set' }),
    );
  });
});
