import { describe, expect, it } from 'vitest';
import { inlineText, type StyleName, type TableCell } from '@stanza/core';
import { parseDocument, parseProject } from '@stanza/format';
import { buildProject } from './build.js';
import { exportDocument } from './export-document.js';
import { formatProject } from './format.js';
import { loadProject } from './load.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';
import { drawDocumentRecords } from './record-drawing.js';

/** Records in sections (ADR 0118): a backlog in two documents, read, checked, formatted, drawn. */

const settings = `stanza-format: 1
stylesheet: styles/default.yaml
record-types:
  backlog-item:
    label: 'Backlog item'
    key: number
    fields:
      number: { type: text, sequence: '0', required: true }
      title: { type: text, required: true }
      size: { type: choice, values: [XS, S, M, L, XL], required: true }
      theme: { type: text }
      depends-on: { label: 'Depends on', type: list, of: reference, to: backlog-item }
      done: { type: date }
      text: { type: rich-text }
document-types:
  backlog:
    records: { type: backlog-item, level: 3, body: text, group: { level: 2, field: theme } }
  backlog-done:
    records: { type: backlog-item, level: 2, body: text }
data:
  backlog: { sections: [backlog, backlog-done] }
`;

const open = `---
stanza-format: 1
title: Backlog
type: backlog
---

<!-- stanza: #hd00000001 -->
# Backlog

Highest first.

<!-- stanza: #hd00000002 -->
## Data

The work on data.

<!-- stanza: #hd00000003 -->
### Dogfood the backlog

- number: 158
- size: S
- depends-on: 207, 317

The backlog as *typed* records.

<!-- stanza: #hd00000004 -->
### Records in sections

- size: M
- number: 317

In sections.
`;

const done = `---
stanza-format: 1
title: Done
type: backlog-done
---

<!-- stanza: #hd00000005 -->
# Done

<!-- stanza: #hd00000006 -->
## Record types

- number: 207
- size: L
- done: 2026-12-04

Record types and keys.
`;

function project(files: Record<string, string> = {}) {
  const example = exampleProject();
  const kept = Object.fromEntries(
    Object.entries(example).filter(
      ([path]) => !path.endsWith('.stanza.md') && path !== 'stanza.yaml',
    ),
  );
  return memoryStorage({
    ...kept,
    'stanza.yaml': settings,
    'backlog.stanza.md': open,
    'backlog-done.stanza.md': done,
    ...files,
  });
}

const problems = async (files: Record<string, string> = {}) =>
  (await loadProject(project(files))).diagnostics
    .filter((d) => !['unlisted-document', 'no-documents'].includes(d.code))
    .map((d) => `${d.file}: ${d.code}${d.nodeId !== undefined ? ` at ${d.nodeId}` : ''}`);

describe('records in sections (ADR 0118)', () => {
  it('reads the records of the sections of both documents as one set', async () => {
    const loaded = await loadProject(project());
    const set = loaded.data.find((each) => each.name === 'backlog');
    expect(set?.catalogued).toBe(true);
    expect(set?.set.records.map((record) => record.key)).toEqual(['207', '158', '317']);
    expect(Object.fromEntries(set?.set.records[1]?.values ?? [])).toEqual({
      number: '158',
      title: 'Dogfood the backlog',
      size: 'S',
      theme: 'Data',
      'depends-on': ['207', '317'],
      text: 'The backlog as *typed* records.',
    });
    expect(set?.set.records[0]?.values.get('theme')).toBeUndefined();
    expect(loaded.data.some((each) => each.name.startsWith('sections:'))).toBe(false);
  });

  it('finds nothing wrong in a good backlog but the order of the fields', async () => {
    expect(await problems()).toEqual(['backlog.stanza.md: record-field-order at hd00000004']);
  });

  it('reports what is wrong in the document of the record, at its heading', async () => {
    const wrong = open
      .replace('- size: S\n', '- size: XXL\n- colour: red\n- size: S\n- theme: Other\n')
      .replace('- depends-on: 207, 317\n', '- depends-on: 207, 999\n- just text\n')
      .replace('In sections.\n', 'In sections.\n\n```\ncode\n```\n');
    expect(await problems({ 'backlog.stanza.md': wrong })).toEqual([
      'backlog.stanza.md: record-field-unknown at hd00000003',
      'backlog.stanza.md: record-field-repeated at hd00000003',
      'backlog.stanza.md: record-field-unknown at hd00000003',
      'backlog.stanza.md: record-field-line at hd00000003',
      'backlog.stanza.md: record-field-order at hd00000004',
      'backlog.stanza.md: record-body-content',
      'backlog.stanza.md: value-not-allowed at hd00000003',
      'backlog.stanza.md: unknown-reference at hd00000003',
    ]);
  });

  it('reports a duplicate number across the two documents, in words of the record', async () => {
    const twice = done.replace('- number: 207', '- number: 158');
    const loaded = await loadProject(project({ 'backlog-done.stanza.md': twice }));
    expect(loaded.diagnostics.find((d) => d.code === 'duplicate-key')?.message).toBe(
      'Another record, in backlog-done.stanza.md, has the key "158" as well.',
    );
    const size = await loadProject(
      project({ 'backlog.stanza.md': open.replace('- size: S', '- size: XXL') }),
    );
    expect(size.diagnostics.find((d) => d.code === 'value-not-allowed')?.message).toBe(
      'Size "XXL" is not one of XS, S, M, L, XL.',
    );
    expect(await problems({ 'backlog-done.stanza.md': twice })).toContain(
      'backlog.stanza.md: duplicate-key at hd00000003',
    );
  });

  it('makes a set of its own for a type that the catalogue does not name', async () => {
    const unnamed = settings.replace(/data:\n.*\n$/, '');
    const loaded = await loadProject(project({ 'stanza.yaml': unnamed }));
    expect(loaded.data.map((each) => each.name)).toEqual([
      'sections:backlog',
      'sections:backlog-done',
    ]);
  });

  it('puts the fields in the order of the type with stanza format, and leaves out empty ones', async () => {
    const storage = project({
      'backlog.stanza.md': open.replace(
        '- number: 317\n',
        '- number: 317\n- theme-less: x\n- done:\n',
      ),
    });
    await formatProject(storage, { check: false, files: ['backlog.stanza.md'] });
    const written = storage.texts.get('backlog.stanza.md') ?? '';
    expect(written).toContain('- number: 317\n- size: M\n- theme-less: x\n\nIn sections.');
    expect(written).toContain('- number: 158\n- size: S\n- depends-on: 207, 317\n');
  });

  it('does not warn that a table the build draws has no ID (B-475)', async () => {
    const storage = project();
    const loaded = await loadProject(storage);
    const options = { outDir: 'build', timestamp: new Date('2026-03-04T05:06:07Z') };
    const missing = (found: readonly { readonly code: string }[]): number =>
      found.filter((d) => d.code === 'missing-id').length;
    expect(missing(loaded.diagnostics)).toBe(0);
    expect(missing((await buildProject(storage, options)).diagnostics)).toBe(0);
    const one = await exportDocument(storage, loaded, 'backlog.stanza.md', options);
    expect(one.blocked).toBe(false);
    expect(missing(one.diagnostics)).toBe(0);
  });

  it('draws the fields of each record as a key-value table for the build', () => {
    const { settings: parsed } = parseProject(settings);
    const document = parseDocument(open).document;
    const drawn = drawDocumentRecords(
      document,
      parsed.documentTypes ?? [],
      parsed.recordTypes ?? [],
    );
    const tables = drawn.blocks.filter((block) => block.type === 'table');
    expect(tables).toHaveLength(2);
    const [first] = tables;
    expect(first).toMatchObject({ header: [], headerColumn: true });
    const text = (cell: TableCell): string | undefined => {
      const [block] = cell.blocks;
      return block?.type === 'paragraph' ? block.content.map(inlineText).join('') : undefined;
    };
    expect(first?.type === 'table' ? first.rows.map((row) => row.map(text)) : []).toEqual([
      ['Number', '158'],
      ['Size', 'S'],
      ['Depends on', '207, 317'],
    ]);
    expect(drawn.blocks.some((block) => block.type === 'list')).toBe(false);
    // The headings of the records take the style record-heading (ADR 0126).
    expect(
      drawn.blocks.flatMap((block) => (block.type === 'heading' ? [block.style ?? null] : [])),
    ).toEqual([null, null, 'record-heading', 'record-heading']);
  });

  it('gives the cell of a value its cell style, and its line only the text style (ADR 0181)', () => {
    const { settings: parsed } = parseProject(
      settings.replace(
        'values: [XS, S, M, L, XL]',
        'values: [XS, S, M, L, XL], styles: { S: calm }',
      ),
    );
    const drawn = (looks: Parameters<typeof drawDocumentRecords>[6]) =>
      drawDocumentRecords(
        parseDocument(open).document,
        parsed.documentTypes ?? [],
        parsed.recordTypes ?? [],
        undefined,
        undefined,
        undefined,
        looks,
      ).blocks;
    const cellStyles = new Map([['calm' as StyleName, { textStyle: 'loud' as StyleName }]]);
    const styled = drawn({ cellStyles }).flatMap((block) =>
      block.type === 'table' ? block.rows.flat().filter((cell) => cell.style !== undefined) : [],
    );
    expect(styled.map((cell) => cell.style)).toEqual(['calm']);
    const marked = drawn({ cellStyles, recordFields: { style: 'line' as StyleName } }).flatMap(
      (block) =>
        block.type === 'paragraph' && block.style === 'line'
          ? block.content.filter((run) => run.marks.length > 0).map(inlineText)
          : [],
    );
    expect(marked).toEqual(['S']);
  });

  it('draws the fields as lines when the stylesheet says so (ADR 0180)', () => {
    const { settings: parsed } = parseProject(settings);
    const drawn = drawDocumentRecords(
      parseDocument(open).document,
      parsed.documentTypes ?? [],
      parsed.recordTypes ?? [],
      undefined,
      undefined,
      undefined,
      { recordFields: { style: 'line' as StyleName, label: 'loud' as StyleName } },
    );
    expect(drawn.blocks.some((block) => block.type === 'table' || block.type === 'list')).toBe(
      false,
    );
    const lines = drawn.blocks.flatMap((block) =>
      block.type === 'paragraph' && block.style === 'line' ? [block] : [],
    );
    expect(lines.slice(0, 3).map((line) => line.content.map(inlineText).join(''))).toEqual([
      'Number\t158',
      'Size\tS',
      'Depends on\t207, 317',
    ]);
    expect(lines[0]?.content[0]).toEqual({
      type: 'text',
      text: 'Number',
      marks: [{ type: 'style', name: 'loud' }],
    });
  });
});

/** Record keys in the heading (ADR 0126): the same backlog, with `B-158: ` before each title. */
describe('record keys in the heading (ADR 0126)', () => {
  const keyed = settings
    .replace("sequence: '0'", "sequence: 'B-0'")
    .replace(
      'group: { level: 2, field: theme } }',
      "group: { level: 2, field: theme }, heading: '{number}: {title}' }",
    )
    .replace('level: 2, body: text }', "level: 2, body: text, heading: '{number}: {title}' }");
  const keyedOpen = open
    .replace('### Dogfood the backlog\n\n- number: 158\n', '### B-158: Dogfood the backlog\n\n')
    .replace('207, 317', 'B-207, B-317')
    .replace(
      '### Records in sections\n\n- size: M\n- number: 317\n',
      '### B-317: Records in sections\n\n- size: M\n',
    );
  const keyedDone = done.replace(
    '## Record types\n\n- number: 207\n',
    '## B-207: Record types\n\n',
  );
  const files = {
    'stanza.yaml': keyed,
    'backlog.stanza.md': keyedOpen,
    'backlog-done.stanza.md': keyedDone,
  };

  it('reads the key and the title from the heading', async () => {
    const loaded = await loadProject(project(files));
    const set = loaded.data.find((each) => each.name === 'backlog');
    expect(set?.set.records.map((record) => record.key)).toEqual(['B-207', 'B-158', 'B-317']);
    expect(set?.set.records[1]?.values.get('title')).toBe('Dogfood the backlog');
    expect(await problems(files)).toEqual([]);
  });

  it('reports a heading without a key, and a key in the list', async () => {
    const wrong = keyedOpen
      .replace('### B-317: Records in sections', '### Records in sections')
      .replace(
        '### B-158: Dogfood the backlog\n\n',
        '### B-158: Dogfood the backlog\n\n- number: B-158\n',
      );
    expect(await problems({ ...files, 'backlog.stanza.md': wrong })).toEqual([
      'backlog.stanza.md: record-key-in-list at hd00000003',
      'backlog.stanza.md: record-heading-key at hd00000004',
      'backlog.stanza.md: missing-key at hd00000004',
      // The reference to B-317 finds no record, since that heading lost its key.
      'backlog.stanza.md: unknown-reference at hd00000003',
    ]);
  });

  it('reports a pattern that names no key field, and a sequence whose keys cannot be in a heading', async () => {
    const codes = async (text: string) =>
      (await loadProject(project({ ...files, 'stanza.yaml': text }))).diagnostics
        .filter((d) => d.file === 'stanza.yaml')
        .map((d) => `${d.code} at ${d.path ?? ''}`);
    expect(
      await codes(
        keyed.replace(
          "heading: '{number}: {title}' }\n  backlog-done",
          "heading: '{size}: {title}' }\n  backlog-done",
        ),
      ),
    ).toEqual(['invalid-document-type at document-types.backlog.records.heading']);
    expect(await codes(keyed.replace("sequence: 'B-0'", "sequence: '0'"))).toEqual([
      'record-heading-key at document-types.backlog.records.heading',
      'record-heading-key at document-types.backlog-done.records.heading',
    ]);
  });

  it('moves the key into the heading with stanza format, and back when the pattern goes', async () => {
    const before = open
      .replace('158', 'B-158')
      .replace('number: 317', 'number: B-317')
      .replace('207, 317', 'B-207, B-317');
    const storage = project({ ...files, 'backlog.stanza.md': before });
    await formatProject(storage, { check: false, files: ['backlog.stanza.md'] });
    const written = storage.texts.get('backlog.stanza.md') ?? '';
    expect(written).toContain(
      '### B-158: Dogfood the backlog\n\n- size: S\n- depends-on: B-207, B-317\n',
    );
    expect(written).toContain('### B-317: Records in sections\n\n- size: M\n\nIn sections.');

    const plain = project({
      'backlog.stanza.md': written,
      'stanza.yaml': settings.replace("sequence: '0'", "sequence: 'B-0'"),
    });
    await formatProject(plain, { check: false, files: ['backlog.stanza.md'] });
    const back = plain.texts.get('backlog.stanza.md') ?? '';
    expect(back).toContain('### Dogfood the backlog\n\n- number: B-158\n- size: S\n');
    expect(back).toContain('### Records in sections\n\n- number: B-317\n- size: M\n');
  });
});
