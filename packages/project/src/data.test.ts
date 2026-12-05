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
      ['risks.stanza.md#ac7c2m9x4b', false, 'risks.stanza.md', 2],
    ]);
    expect(Object.fromEntries(loaded.data[2]?.set.records[0]?.values ?? [])).toEqual({
      number: 'S-1',
      region: 'North',
      amount: '1234.5',
    });
    expect(await dataProblems(goodFiles)).toEqual([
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
