import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildProject } from './build.js';
import { formatProject } from './format.js';
import { loadProject } from './load.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';

const SETTINGS = `stanza-format: 1
stylesheet: styles/default.yaml
documents:
  - documents/supplier.stanza.md
record-types:
  supplier:
    fields:
      name: { type: text, required: true }
      country: { type: text }
      certified: { type: yes-no }
data:
  kestrel: { source: 'documents/supplier.stanza.md#fm7c2m9x4a' }
`;

const FORM = `<!-- stanza: #fm7c2m9x4a form="supplier" -->
| Name | Kestrel Metals |
| --- | --- |
| Country | Nordland |
| Certified | yes |`;

const document = (...blocks: string[]) =>
  `---\nstanza-format: 1\ntitle: "Supplier"\n---\n\n${blocks.join('\n\n')}\n`;

function project(text: string, settings = SETTINGS) {
  const kept = Object.fromEntries(
    Object.entries(exampleProject()).filter(
      ([path]) => !path.endsWith('.stanza.md') && path !== 'stanza.yaml',
    ),
  );
  return memoryStorage({
    ...kept,
    'stanza.yaml': settings,
    'documents/supplier.stanza.md': text,
  });
}

const problems = async (text: string, settings = SETTINGS) =>
  (await loadProject(project(text, settings))).diagnostics
    .filter((d) => d.code !== 'missing-id')
    .map((d) => `${d.severity} ${d.code}`);

describe('forms in a project (ADR 0113)', () => {
  it('is a set of one record, which the catalogue can name and a view can show', async () => {
    const loaded = await loadProject(project(document(FORM)));
    expect(loaded.diagnostics).toEqual([]);
    const set = loaded.data.find((each) => each.name === 'kestrel');
    expect(
      set?.set.records.map((record) => [record.key, Object.fromEntries(record.values)]),
    ).toEqual([['fm7c2m9x4a', { name: 'Kestrel Metals', country: 'Nordland', certified: 'yes' }]]);
  });

  it('is checked against its record type', async () => {
    const wrong = FORM.replace('| Country | Nordland |', '| Colour | blue |').replace(
      '| Name | Kestrel Metals |',
      '| Name |  |',
    );
    expect(await problems(document(wrong))).toEqual([
      'error form-row-unknown',
      'error form-row-missing',
      'error missing-field',
    ]);
  });

  it('has two columns, and is not also a table of records', async () => {
    const three = FORM.replace(
      '| Name | Kestrel Metals |\n| --- | --- |',
      '| Name | Kestrel | x |\n| --- | --- | --- |',
    );
    expect(await problems(document(three))).toContain('error form-not-two-columns');
    const both = FORM.replace('form="supplier"', 'type="supplier" form="supplier"');
    expect(await problems(document(both))).toContain('error form-and-type');
  });

  it('can be what a section of a document type asks for (ADR 0109)', async () => {
    const typed = `${SETTINGS}document-types:
  sheet:
    sections:
      - { heading: 'Details', level: 1, content: [{ form: supplier }] }
`;
    const text = (block: string) =>
      document('<!-- stanza: #hd7c2m9x4a -->\n# Details', block).replace(
        'title: "Supplier"',
        'title: "Supplier"\ntype: "sheet"',
      );
    expect(await problems(text(FORM), typed)).toEqual([]);
    const table = FORM.replace('form="supplier"', 'type="supplier"');
    expect(await problems(text(table), typed)).toContain('error section-content');
  });

  it('is written by format with every row in order, and with its labels', async () => {
    const storage = project(document(FORM.replace('| Country | Nordland |\n', '')));
    await formatProject(storage, { check: false });
    expect(storage.texts.get('documents/supplier.stanza.md')).toContain(
      '| Name | Kestrel Metals |\n| --- | --- |\n| Country |  |\n| Certified | yes |',
    );
  });

  it('is built with its labels as a header column and no header row', async () => {
    const storage = project(document(FORM));
    const result = await buildProject(storage, {
      outDir: 'build',
      timestamp: new Date('2026-03-04T05:06:07Z'),
    });
    expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const docx = storage.written.get('build/documents/supplier.docx') ?? new Uint8Array();
    const xml = strFromU8(unzipSync(docx)['word/document.xml'] ?? new Uint8Array());
    const table = /<w:tbl>.*?<\/w:tbl>/s.exec(xml)?.[0] ?? '';
    expect(/<w:tblLook [^>]*\/>/.exec(table)?.[0]).toContain('w:firstRow="false"');
    expect(/<w:tblLook [^>]*\/>/.exec(table)?.[0]).toContain('w:firstColumn="true"');
    expect(table).not.toContain('<w:tblHeader');
    const rows = [...table.matchAll(/<w:tr[ >].*?<\/w:tr>/gs)].map(([row]) =>
      [...row.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((match) => match[1]),
    );
    expect(rows).toEqual([
      ['Name', 'Kestrel Metals'],
      ['Country', 'Nordland'],
      ['Certified', 'yes'],
    ]);
  });
});
