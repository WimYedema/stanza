import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildProject } from './build.js';
import { formatProject } from './format.js';
import { loadProject } from './load.js';
import { plainDataSets } from './views.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';

const SETTINGS = `stanza-format: 1
stylesheet: styles/default.yaml
documents:
  - documents/risks.stanza.md
  - documents/report.stanza.md
record-types:
  risk:
    key: name
    fields:
      name: { label: 'Risk', type: text, required: true }
      likelihood: { type: choice, values: [low, medium, high] }
      cost: { type: number }
      status: { type: choice, values: [open, mitigated], required: true }
      mitigation: { type: rich-text }
data:
  risks: { source: 'documents/risks.stanza.md#rk7c2m9x4a' }
`;

const UNITS = SETTINGS.replace(
  'cost: { type: number }',
  'cost: { type: number, unit: EUR, decimals: 2 }',
);

const RISKS = `---
stanza-format: 1
title: "Risks"
---

<!-- stanza: #rk7c2m9x4a type="risk" -->
| Risk | Likelihood | Cost | Status | Mitigation |
| --- | --- | --- | --- | --- |
| Flood | low | 1200.5 | open | Sandbags. |
| Fire | high | 300 | mitigated | **Alarms** |
| Drought | high | 50 | open |  |
`;

const view = (id: string, body: string, annotation = '') =>
  `<!-- stanza: #${id}${annotation} -->\n\`\`\`stanza-view\n${body}\`\`\``;

const report = (...blocks: string[]) =>
  `---\nstanza-format: 1\ntitle: "Report"\n---\n\n${blocks.join('\n\n')}\n`;

function project(document: string, stylesheetValues = '', risks = RISKS, settings = SETTINGS) {
  const kept = Object.fromEntries(
    Object.entries(exampleProject()).filter(
      ([path]) => !path.endsWith('.stanza.md') && path !== 'stanza.yaml',
    ),
  );
  const stylesheet = kept['styles/default.yaml'];
  return memoryStorage({
    ...kept,
    ...(typeof stylesheet === 'string' && stylesheetValues !== ''
      ? { 'styles/default.yaml': `${stylesheet}\n${stylesheetValues}` }
      : {}),
    'stanza.yaml': settings,
    'documents/risks.stanza.md': risks,
    'documents/report.stanza.md': document,
  });
}

const problems = async (document: string) =>
  (await loadProject(project(document))).diagnostics
    // The catalogue here names its tables, as projects before ADR 0151 do.
    .filter((d) => d.code !== 'missing-id' && d.code !== 'set-in-catalogue')
    .map((d) => `${d.file}: ${d.severity} ${d.code}${d.path !== undefined ? ` @${d.path}` : ''}`);

/** The text of the document part of the built report, cell by cell, with the table look. */
async function built(document: string, stylesheetValues = '', settings = SETTINGS) {
  const storage = project(document, stylesheetValues, RISKS, settings);
  const result = await buildProject(storage, {
    outDir: 'build',
    timestamp: new Date('2026-03-04T05:06:07Z'),
  });
  expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  const docx = storage.written.get('build/documents/report.docx') ?? new Uint8Array();
  const xml = strFromU8(unzipSync(docx)['word/document.xml'] ?? new Uint8Array());
  const tables = [...xml.matchAll(/<w:tbl>.*?<\/w:tbl>/gs)].map(([table]) => ({
    look: /<w:tblLook [^>]*\/>/.exec(table)?.[0] ?? '',
    style: /<w:tblStyle w:val="([^"]*)"/.exec(table)?.[1],
    groupRows: [...table.matchAll(/<w:tr[ >].*?<\/w:tr>/gs)]
      .map(([row]) => row)
      .filter((row) => row.includes('<w:gridSpan')),
    merges: [...table.matchAll(/<w:vMerge w:val="([a-z]+)"\/>/g)].map(([, value]) => value),
    rows: [...table.matchAll(/<w:tr[ >].*?<\/w:tr>/gs)].map(([row]) =>
      [...row.matchAll(/<w:tc>.*?<\/w:tc>/gs)].map(([cell]) =>
        [...cell.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((t) => t[1]).join(''),
      ),
    ),
  }));
  const paragraphs = [...xml.matchAll(/<w:p[ >].*?<\/w:p>/gs)].map(([p]) =>
    [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((t) => t[1]).join(''),
  );
  return {
    tables,
    paragraphs,
    styles: strFromU8(unzipSync(docx)['word/styles.xml'] ?? new Uint8Array()),
  };
}

describe('views in the build (ADR 0111)', () => {
  it('draws a grid as a table of the document, filtered, sorted and formatted', async () => {
    const { tables } = await built(
      report(
        view(
          'v4k8p2m7qa',
          'data: risks\nfields: [name, cost]\nfilter: { status: open }\nsort: [-cost]\n',
          ' .table-grid',
        ),
      ),
      "values:\n  number: { decimal: ',', group: '.' }\n",
    );
    expect(tables).toEqual([
      {
        look: expect.stringContaining('w:firstRow="true"') as string,
        style: 'TableGrid',
        groupRows: [],
        merges: [],
        rows: [
          ['Risk', 'Cost'],
          ['Flood', '1.200,5\uFEFF'],
          // A whole number is padded to the decimals of the column (ADR 0188).
          ['Drought', '50\u2008\u2007\uFEFF'],
        ],
      },
    ]);
  });

  it('draws groups as rows across the table, kept with the row after them (ADR 0184)', async () => {
    const { tables, styles } = await built(
      report(
        view('v4k8p2m7qa', 'data: risks\nfields: [name, cost]\ngroup: -likelihood\nsort: [name]\n'),
      ),
    );
    expect(tables[0]?.rows).toEqual([
      ['Risk', 'Cost'],
      ['high'],
      ['Drought', '50\u2008\u2007\uFEFF'],
      ['Fire', '300\u2008\u2007\uFEFF'],
      ['low'],
      ['Flood', '1200.5\uFEFF'],
    ]);
    const [group] = tables[0]?.groupRows ?? [];
    expect(group).toContain('<w:gridSpan w:val="2"/>');
    expect(group).toContain('<w:pStyle w:val="TableGroupRow"/>');
    const style = /<w:style [^>]*w:styleId="TableGroupRow".*?<\/w:style>/s.exec(styles)?.[0];
    expect(style).toContain('<w:keepNext/>');
    expect(style).toContain('<w:b/>');
  });

  it('has the unit of a column in its header, or after each value (ADR 0188)', async () => {
    const grid = view('v4k8p2m7qa', 'data: risks\nfields: [name, cost]\nsort: [name]\n');
    const one = view(
      'v4k8p2m7qb',
      'data: risks\nlayout: key-value\nfields: [cost]\nfilter: { status: mitigated }\n',
    );
    const inHeader = await built(report(grid, one), '', UNITS);
    expect(inHeader.tables.map((table) => table.rows)).toEqual([
      [
        ['Risk', 'Cost (EUR)'],
        ['Drought', '50.00'],
        ['Fire', '300.00'],
        ['Flood', '1200.50'],
      ],
      [['Cost', '300.00\u00A0EUR']],
    ]);
    const after = await built(report(grid), 'values: { unit: value }', UNITS);
    expect(after.tables[0]?.rows).toEqual([
      ['Risk', 'Cost'],
      ['Drought', '50.00\u00A0EUR'],
      ['Fire', '300.00\u00A0EUR'],
      ['Flood', '1200.50\u00A0EUR'],
    ]);
  });

  it('draws groups as merged cells in a first column (ADR 0184)', async () => {
    const { tables, styles } = await built(
      report(
        view(
          'v4k8p2m7qa',
          'data: risks\nfields: [name]\ngroup: { by: -likelihood, as: cells }\nsort: [name]\n',
        ),
      ),
    );
    expect(tables[0]?.rows).toEqual([
      ['Likelihood', 'Risk'],
      ['high', 'Drought'],
      ['', 'Fire'],
      ['low', 'Flood'],
    ]);
    expect(tables[0]?.merges).toEqual(['restart', 'continue', 'restart']);
    expect(styles).not.toContain('GroupRow');
  });

  it('numbers a captioned view with the tables of the document', async () => {
    const table = '<!-- stanza: #t1a2b3c4d5 -->\n| A |\n| --- |\n| 1 |';
    const caption = (text: string) => `<!-- stanza: .caption -->\n${text}`;
    const { paragraphs, tables } = await built(
      report(
        table,
        caption('A plain table'),
        view('v4k8p2m7qa', 'data: risks\nfields: [name, mitigation]\nsort: [name]\n'),
        caption('The risks'),
      ),
    );
    expect(paragraphs).toContain('Table 1. A plain table');
    expect(paragraphs).toContain('Table 2. The risks');
    // A rich-text value is drawn with its marks, as Markdown in a cell is.
    expect(tables[1]?.rows).toEqual([
      ['Risk', 'Mitigation'],
      ['Drought', ''],
      ['Fire', 'Alarms'],
      ['Flood', 'Sandbags.'],
    ]);
  });

  it('draws the header row alone when no record matches', async () => {
    const { tables } = await built(
      report(view('v4k8p2m7qa', 'data: risks\nfields: [name]\nfilter: { likelihood: medium }\n')),
    );
    expect(tables[0]?.rows).toEqual([['Risk']]);
  });

  it('draws a key-value view as rows of label and value, the labels a header column', async () => {
    const { tables, styles } = await built(
      report(
        view(
          'k3y4v5a6b7',
          'data: risks\nlayout: key-value\nkey: Fire\nfields: [name, likelihood, status]\n',
        ),
      ),
    );
    expect(tables[0]?.rows).toEqual([
      ['Risk', 'Fire'],
      ['Likelihood', 'high'],
      ['Status', 'mitigated'],
    ]);
    expect(tables[0]?.look).toContain('w:firstColumn="true"');
    expect(tables[0]?.look).toContain('w:firstRow="false"');
    expect(styles).toContain('<w:tblStylePr w:type="firstCol">');
  });

  it('reports what is wrong with a view, at its block, and does not build', async () => {
    expect(
      await problems(
        report(
          view('a1b2c3d4e5', 'data: hazards\n'),
          view('b1b2c3d4e5', 'data: risks\nfields: [name, owner]\nfilter: { cost: 50 }\n'),
          view('c1b2c3d4e5', 'data: risks\nlayout: key-value\nfilter: { status: open }\n'),
          view('d1b2c3d4e5', 'data: [risks\n'),
        ),
      ),
    ).toEqual([
      'documents/report.stanza.md: error unknown-set @blocks[0]',
      'documents/report.stanza.md: error unknown-view-field @blocks[1]',
      'documents/report.stanza.md: error filter-field-type @blocks[1]',
      'documents/report.stanza.md: error key-value-records @blocks[2]',
      'documents/report.stanza.md: error invalid-view @blocks[3]',
    ]);
    const storage = project(report(view('a1b2c3d4e5', 'data: hazards\n')));
    const result = await buildProject(storage, { outDir: 'build', timestamp: new Date(0) });
    expect(result.written).toEqual([]);
  });

  it('warns when the set of a view has errors of its own', async () => {
    const broken = RISKS.replace('| Fire | high |', '| Fire | huge |');
    const storage = project(report(view('a1b2c3d4e5', 'data: risks\n')), '', broken);
    const loaded = await loadProject(storage);
    expect(
      loaded.diagnostics
        .filter((d) => d.file === 'documents/report.stanza.md' && d.code !== 'missing-id')
        .map((d) => `${d.severity} ${d.code}`),
    ).toEqual(['warning view-of-invalid-set']);
  });
});

describe('sets of data for the editor (ADR 0111)', () => {
  it('sends each set as plain values, with the source of each record', async () => {
    const loaded = await loadProject(project(report()));
    const [risks] = plainDataSets(loaded.data);
    expect(risks?.name).toBe('risks');
    expect(risks?.catalogued).toBe(true);
    expect(risks?.hasErrors).toBe(false);
    expect(
      risks?.records.map((record) => [record.key, record.values.status, record.source]),
    ).toEqual(
      ['Flood', 'Fire', 'Drought'].map((key, index) => [
        key,
        index === 1 ? 'mitigated' : 'open',
        { path: 'documents/risks.stanza.md', nodeId: 'rk7c2m9x4a', row: key },
      ]),
    );
    expect(JSON.parse(JSON.stringify(risks))).toEqual(risks);
  });
});

describe('views written into the file (ADR 0120)', () => {
  const OPEN = view(
    'a1b2c3d4e5',
    'data: risks\nfields: [name, status]\nfilter: { status: open }\n',
  );
  const WRITTEN = [
    '<!-- stanza: written -->',
    '| Risk | Status |',
    '| --- | --- |',
    '| [Flood](risks.stanza.md#rk7c2m9x4a/Flood) | open |',
    '| [Drought](risks.stanza.md#rk7c2m9x4a/Drought) | open |',
  ].join('\n');
  const outOfDate = async (document: string) =>
    (await loadProject(project(document))).diagnostics
      .filter((d) => d.code === 'view-out-of-date')
      .map((d) => `${d.severity} ${String(d.nodeId)} ${String(d.fix?.kind)}`);

  it('are written by format under the view, the keys linked to where their records are', async () => {
    expect(await outOfDate(report(OPEN))).toEqual(['warning a1b2c3d4e5 write-views']);
    const storage = project(report(OPEN));
    const result = await formatProject(storage, { check: false });
    expect(result.files.find((f) => f.path === 'documents/report.stanza.md')?.status).toBe(
      'changed',
    );
    const written = storage.texts.get('documents/report.stanza.md');
    expect(written).toBe(report(OPEN, WRITTEN));
    expect(await outOfDate(written ?? '')).toEqual([]);
    const again = await formatProject(project(written ?? ''), { check: true });
    expect(again.files.find((f) => f.path === 'documents/report.stanza.md')?.status).toBe(
      'unchanged',
    );
  });

  it('have the unit where the view has it, and no padding (ADR 0188)', async () => {
    const block = view('a1b2c3d4e5', 'data: risks\nfields: [name, cost]\nsort: [name]\n');
    const settings = SETTINGS.replace('{ type: number }', '{ type: number, unit: EUR }');
    const written = async (values: string): Promise<string> => {
      const storage = project(report(block), values, RISKS, settings);
      await formatProject(storage, { check: false });
      return storage.texts.get('documents/report.stanza.md') ?? '';
    };
    const inHeader = await written('');
    expect(inHeader).toContain('| Risk | Cost (EUR) |');
    expect(inHeader).toContain('Drought) | 50 |');
    const after = await written('values: { unit: value }');
    expect(after).toContain('| Risk | Cost |');
    expect(after).toContain('Drought) | 50\u00A0EUR |');
    expect(inHeader + after).not.toMatch(/[\u2007\u2008\uFEFF]/);
  });

  it('have the group in their first column, in each row (ADR 0184)', async () => {
    const block = view('a1b2c3d4e5', 'data: risks\nfields: [cost]\ngroup: -likelihood\n');
    const storage = project(report(block));
    await formatProject(storage, { check: false });
    expect(storage.texts.get('documents/report.stanza.md')).toContain(
      [
        '| Likelihood | Cost |',
        '| --- | --- |',
        '| high | 300 |',
        '| high | 50 |',
        '| low | 1200.5 |',
      ].join('\n'),
    );
  });

  it('are written again when they were changed by hand, and checked as out of date', async () => {
    const edited = report(OPEN, WRITTEN.replace('| open |\n', '| closed |\n'));
    expect(await outOfDate(edited)).toEqual(['warning a1b2c3d4e5 write-views']);
    const checked = await formatProject(project(edited), { check: true });
    expect(checked.files.find((f) => f.path === 'documents/report.stanza.md')?.status).toBe(
      'changed',
    );
    const storage = project(edited);
    await formatProject(storage, { check: false });
    expect(storage.texts.get('documents/report.stanza.md')).toBe(report(OPEN, WRITTEN));
  });

  it('are not written, and not checked, for a view with written: false (ADR 0150)', async () => {
    const drawnOnly = view(
      'a1b2c3d4e5',
      'data: risks\nwritten: false\nfields: [name, status]\nfilter: { status: open }\n',
    );
    expect(await outOfDate(report(drawnOnly))).toEqual([]);
    const unchanged = await formatProject(project(report(drawnOnly)), { check: true });
    expect(unchanged.files.find((f) => f.path === 'documents/report.stanza.md')?.status).toBe(
      'unchanged',
    );
    // Rows written before go when the file is formatted.
    const storage = project(report(drawnOnly, WRITTEN));
    await formatProject(storage, { check: false });
    expect(storage.texts.get('documents/report.stanza.md')).toBe(report(drawnOnly));
  });

  it('are kept as they were by a view that cannot be drawn', async () => {
    const unknown = report(view('a1b2c3d4e5', 'data: hazards\n'), WRITTEN);
    expect(await outOfDate(unknown)).toEqual([]);
    const storage = project(unknown);
    await formatProject(storage, { check: false });
    expect(storage.texts.get('documents/report.stanza.md')).toBeUndefined();
  });

  it('write a key-value view with its first row in the header row', async () => {
    const one = view(
      'k3y4v5a6b7',
      'data: risks\nlayout: key-value\nkey: Fire\nfields: [name, status]\n',
    );
    const storage = project(report(one));
    await formatProject(storage, { check: false });
    expect(storage.texts.get('documents/report.stanza.md')).toContain(
      '<!-- stanza: written -->\n| Risk | [Fire](risks.stanza.md#rk7c2m9x4a/Fire) |\n| --- | --- |\n| Status | mitigated |\n',
    );
  });

  it('do not change what the build draws', async () => {
    const { tables } = await built(report(OPEN, WRITTEN.replace('Flood', 'Typed over')));
    expect(tables[0]?.rows).toEqual([
      ['Risk', 'Status'],
      ['Flood', 'open'],
      ['Drought', 'open'],
    ]);
  });
});
