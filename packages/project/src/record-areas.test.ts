import { describe, expect, it } from 'vitest';
import { formatProject, loadProject, recordTypeUses, type LoadedProject } from './index.js';
import { memoryStorage } from './memory-storage.testing.js';
import { drawDocumentRecords } from './record-drawing.js';
import { MINIMAL_STYLESHEET } from './stylesheet.testing.js';

const PROJECT = `keimeno-format: 1
title: 'P'
stylesheet: 's.yaml'
record-types:
  need:
    key: number
    fields:
      number: { type: text, sequence: 'REQ-0', required: true }
      title: { type: text, required: true }
      priority: { type: choice, values: [low, high], required: true }
      after: { type: reference, to: need }
      text: { type: rich-text }
  other:
    fields:
      title: { type: text, required: true }
`;
const part = (id: string, records: string, sections: string): string =>
  `<!-- keimeno: #${id} records="${records}" -->\n## Part ${id[0] ?? ''}\n\n${sections}`;
const record = (id: string, heading: string, fields: string): string =>
  `<!-- keimeno: #${id} -->\n### ${heading}\n\n${fields}\n\nText.\n`;
const document = (body: string): string => `---\nkeimeno-format: 3\n---\n\n${body}`;
const A = document(
  `Prose.\n\n${part('aaaaaaaaaa', 'need', record('bbbbbbbbbb', 'REQ-1: One', '- priority: high'))}\n<!-- keimeno: #cccccccccc -->\n## Rest\n\n<!-- keimeno: #dddddddddd -->\n### Not one\n\n- priority: none\n`,
);
const B = document(
  part('eeeeeeeeee', 'need', record('ffffffffff', 'REQ-2: Two', '- priority: low\n- after: REQ-1')),
);
const load = (files: Record<string, string>): Promise<LoadedProject> =>
  loadProject(memoryStorage({ 'keimeno.yaml': PROJECT, 's.yaml': MINIMAL_STYLESHEET, ...files }));
const errors = (project: LoadedProject): string[] =>
  project.diagnostics
    .filter((each) => each.severity === 'error')
    .map((each) => `${each.file} ${each.nodeId ?? each.path ?? ''} ${each.code}`);

describe('records under a heading (ADR 0176)', () => {
  it('are one set of their type, across documents, with their references', async () => {
    const project = await load({ 'a.k.md': A, 'b.k.md': B });
    expect(errors(project)).toEqual([]);
    const set = project.data.find((each) => each.name === 'need');
    expect(set).toMatchObject({ catalogued: true, source: { kind: 'headings', of: [0, 1] } });
    expect(set?.set.records.map((each) => each.key)).toEqual(['REQ-1', 'REQ-2']);
    expect(recordTypeUses(project, 'need').map((use) => `${use.path} ${use.what}`)).toEqual([
      'a.k.md sections',
      'b.k.md sections',
    ]);
  });

  it('are a set of their own when the heading names one', async () => {
    const own = B.replace('records="need"', 'records="need" set="later"');
    const project = await load({ 'a.k.md': A, 'b.k.md': own });
    expect(errors(project)).toEqual([]);
    expect(
      project.data
        .filter((each) => each.catalogued)
        .map((each) => [each.name, each.set.records.length]),
    ).toEqual([
      ['need', 1],
      ['later', 1],
    ]);
  });

  it('have their problems at their headings', async () => {
    const wrong = A.replace('priority: high', 'priority: urgent').replace('REQ-1: One', 'One');
    expect(errors(await load({ 'a.k.md': wrong }))).toEqual([
      'a.k.md bbbbbbbbbb record-heading-key',
      'a.k.md bbbbbbbbbb value-not-allowed',
      'a.k.md bbbbbbbbbb missing-key',
    ]);
  });

  it('refuse a set that a table, another type or the catalogue has', async () => {
    const table = document(
      '<!-- keimeno: #gggggggggg type="need" -->\n| Number | Title | Priority |\n| --- | --- | --- |\n| REQ-9 | T | low |\n',
    ).replace('keimeno-format: 3', 'keimeno-format: 1');
    expect(errors(await load({ 'a.k.md': A, 't.k.md': table }))).toEqual([
      'a.k.md aaaaaaaaaa invalid-data-set',
    ]);
    const other = B.replace('records="need"', 'records="other" set="need"');
    expect(errors(await load({ 'a.k.md': A, 'b.k.md': other }))).toEqual([
      'b.k.md eeeeeeeeee invalid-data-set',
    ]);
    const unknown = B.replace('records="need"', 'records="none"');
    expect(errors(await load({ 'b.k.md': unknown }))).toEqual([
      'b.k.md eeeeeeeeee unknown-record-type',
    ]);
  });

  it('are drawn as those of a document of records, and the rest is left', async () => {
    const project = await load({ 'a.k.md': A });
    const [loaded] = project.documents;
    if (loaded === undefined) throw new Error('No document.');
    const drawn = drawDocumentRecords(loaded.document, [], project.settings?.recordTypes ?? []);
    expect(
      drawn.blocks.map(
        (block) => `${block.type}${block.style === undefined ? '' : ` ${block.style}`}`,
      ),
    ).toEqual([
      'paragraph',
      'heading',
      'heading record-heading',
      'table',
      'paragraph',
      'heading',
      'heading',
      'list',
    ]);
  });

  it('get their fields in order from stanza format', async () => {
    const storage = memoryStorage({
      'keimeno.yaml': PROJECT,
      's.yaml': MINIMAL_STYLESHEET,
      'b.k.md': B.replace('- priority: low\n- after: REQ-1', '- after: REQ-1\n- priority: low'),
    });
    await formatProject(storage, { check: false });
    expect(storage.texts.get('b.k.md')).toBe(B);
  });

  it('show in a view by the name of their set', async () => {
    const view = document('```keimeno-view\ndata: need\nfields: [number, priority]\n```\n').replace(
      'keimeno-format: 3',
      'keimeno-format: 1',
    );
    const storage = memoryStorage({
      'keimeno.yaml': PROJECT,
      's.yaml': MINIMAL_STYLESHEET,
      'a.k.md': A,
      'v.k.md': view,
    });
    await formatProject(storage, { check: false });
    expect(storage.texts.get('v.k.md')).toContain('| [REQ-1](a.k.md#bbbbbbbbbb) | high |');
  });
});
