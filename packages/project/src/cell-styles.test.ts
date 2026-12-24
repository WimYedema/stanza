import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildProject } from './build.js';
import { cellStyleUses } from './cell-style-uses.js';
import { DEFAULT_STYLESHEET } from './default-stylesheet.js';
import { loadProject } from './load.js';
import { memoryStorage } from './memory-storage.testing.js';

/** Cell styles (ADR 0181) in every place that draws a value, from the files to the DOCX. */

const PROJECT = `stanza-format: 1
stylesheet: styles/default.yaml
documents: [a.stanza.md]
`;

const TYPE = `label: 'Risk'
key: number
fields:
  number: { type: text, required: true }
  status:
    type: choice
    values: [high, low, parked]
    styles: { high: critical, low: positive }
`;

const TABLE = `<!-- stanza: #tb00000001 type="risk" set="risks" -->
| Number | Status |
| ------ | ------ |
| R1     | high   |
| R2     | low    |
| R3     | parked |
`;

const FORM = `<!-- stanza: #tb00000002 form="risk" -->
| Number | R4     |
| ------ | ------ |
| Status | high   |
`;

const VIEW = `<!-- stanza: #vw00000001 -->
\`\`\`stanza-view
data: risks
written: false
\`\`\`
`;

const files = (body: string, more: Readonly<Record<string, string>> = {}) => ({
  'stanza.yaml': PROJECT,
  'types/risk.yaml': TYPE,
  'styles/default.yaml': DEFAULT_STYLESHEET,
  'a.stanza.md': `---\nstanza-format: 1\ntitle: Risks\n---\n\n${body}`,
  ...more,
});

/** The body of the built document. */
async function bodyOf(body: string, more?: Readonly<Record<string, string>>): Promise<string> {
  const storage = memoryStorage(files(body, more));
  const result = await buildProject(storage, {
    outDir: 'build',
    timestamp: new Date('2026-03-04T05:06:07Z'),
  });
  expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  const docx = [...storage.written].find(([path]) => path.endsWith('.docx'))?.[1];
  return strFromU8(unzipSync(docx ?? new Uint8Array())['word/document.xml'] ?? new Uint8Array());
}

/** The fills of the cells of the built document, those that are not `auto`, in order. */
async function fills(body: string, more?: Readonly<Record<string, string>>): Promise<string[]> {
  const xml = await bodyOf(body, more);
  return [...xml.matchAll(/<w:tc>.*?<\/w:tc>/gs)].flatMap(([cell]) => {
    const fill = /<w:shd [^>]*w:fill="([0-9A-F]{6})"/.exec(cell)?.[1];
    return fill === undefined ? [] : [`${fill} ${cell.replace(/<[^>]+>/g, '')}`];
  });
}

describe('the label column of a form (ADR 0182)', () => {
  const widths = async (form: string, sheet = DEFAULT_STYLESHEET): Promise<string[]> =>
    [
      ...(await bodyOf(form, { 'styles/default.yaml': sheet })).matchAll(
        /<w:tcW [^>]*w:w="([\d.]+%)"/g,
      ),
    ].map(([, width]) => width ?? '');

  it('fits its labels, and leaves a table that is no form alone', async () => {
    // Short labels get the least part of the table.
    expect(await widths(FORM)).toEqual(['15%', '85%', '15%', '85%']);
    expect(await widths('| A | B |\n| - | - |\n| 1 | 2 |\n')).toEqual([]);
  });

  it('is what the table style says, unless the form has widths of its own', async () => {
    const quarter = DEFAULT_STYLESHEET.replace('  table:\n', '  table:\n    label-width: 25%\n');
    expect((await widths(FORM, quarter)).slice(0, 2)).toEqual(['25%', '75%']);
    const own = FORM.replace('form="risk"', 'form="risk" widths="40 60"');
    expect((await widths(own, quarter)).slice(0, 2)).toEqual(['40%', '60%']);
  });
});

describe('cell styles (ADR 0181)', () => {
  it('colors the cell of a value in a table of data, not its row, and none without a style', async () => {
    expect(await fills(TABLE)).toEqual(['F9DEDA high', 'DDF0E4 low']);
  });

  it('colors the value of a form and of a view', async () => {
    expect(await fills(`${TABLE}\n${FORM}`)).toEqual(['F9DEDA high', 'DDF0E4 low', 'F9DEDA high']);
    expect(await fills(`${TABLE}\n${VIEW}`)).toEqual([
      'F9DEDA high',
      'DDF0E4 low',
      'F9DEDA high',
      'DDF0E4 low',
    ]);
  });

  it('leaves a column of a table that is no data alone', async () => {
    expect(await fills(`${TABLE}\n| Status |\n| ------ |\n| high   |\n`)).toHaveLength(2);
  });

  it('says in the file of the type that the stylesheet lacks a style', async () => {
    const loaded = await loadProject(
      memoryStorage(
        files(TABLE, { 'types/risk.yaml': TYPE.replace('low: positive', 'low: calm') }),
      ),
    );
    expect(loaded.diagnostics).toEqual([
      expect.objectContaining({
        file: 'types/risk.yaml',
        severity: 'error',
        code: 'unknown-cell-style',
        path: 'fields.status.styles.low',
      }),
    ]);
  });

  it('refuses a style for a value the choice does not have', async () => {
    const loaded = await loadProject(
      memoryStorage(
        files(TABLE, { 'types/risk.yaml': TYPE.replace('low: positive', 'lwo: positive') }),
      ),
    );
    expect(loaded.diagnostics.map((d) => [d.file, d.code, d.message])).toEqual([
      ['types/risk.yaml', 'invalid-record-type', '"lwo" is no value of the choice "status".'],
    ]);
  });

  it('lists the values that name a style', async () => {
    const loaded = await loadProject(memoryStorage(files(TABLE)));
    expect(cellStyleUses(loaded.settings ?? {})).toEqual([
      { style: 'critical', recordType: 'risk', field: 'status', value: 'high' },
      { style: 'positive', recordType: 'risk', field: 'status', value: 'low' },
    ]);
  });
});
