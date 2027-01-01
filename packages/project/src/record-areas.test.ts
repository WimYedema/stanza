import { describe, expect, it } from 'vitest';
import { formatProject, loadProject, recordTypeUses, type LoadedProject } from './index.js';
import { memoryStorage } from './memory-storage.testing.js';
import { drawDocumentRecords } from './record-drawing.js';
import { MINIMAL_STYLESHEET } from './stylesheet.testing.js';

const PROJECT = `stanza-format: 1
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
  `<!-- stanza: #${id} records="${records}" -->\n## Part ${id[0] ?? ''}\n\n${sections}`;
const record = (id: string, heading: string, fields: string): string =>
  `<!-- stanza: #${id} -->\n### ${heading}\n\n${fields}\n\nText.\n`;
const document = (body: string): string => `---\nstanza-format: 3\n---\n\n${body}`;
const A = document(
  `Prose.\n\n${part('aaaaaaaaaa', 'need', record('bbbbbbbbbb', 'REQ-1: One', '- priority: high'))}\n<!-- stanza: #cccccccccc -->\n## Rest\n\n<!-- stanza: #dddddddddd -->\n### Not one\n\n- priority: none\n`,
);
const B = document(
  part('eeeeeeeeee', 'need', record('ffffffffff', 'REQ-2: Two', '- priority: low\n- after: REQ-1')),
);
const load = (files: Record<string, string>): Promise<LoadedProject> =>
  loadProject(memoryStorage({ 'stanza.yaml': PROJECT, 's.yaml': MINIMAL_STYLESHEET, ...files }));
const errors = (project: LoadedProject): string[] =>
  project.diagnostics
    .filter((each) => each.severity === 'error')
    .map((each) => `${each.file} ${each.nodeId ?? each.path ?? ''} ${each.code}`);

describe('records under a heading (ADR 0176)', () => {
  it('are one set of their type, across documents, with their references', async () => {
    const project = await load({ 'a.stanza.md': A, 'b.stanza.md': B });
    expect(errors(project)).toEqual([]);
    const set = project.data.find((each) => each.name === 'need');
    expect(set).toMatchObject({ catalogued: true, source: { kind: 'headings', of: [0, 1] } });
    expect(set?.set.records.map((each) => each.key)).toEqual(['REQ-1', 'REQ-2']);
    expect(recordTypeUses(project, 'need').map((use) => `${use.path} ${use.what}`)).toEqual([
      'a.stanza.md sections',
      'b.stanza.md sections',
    ]);
  });

  it('are a set of their own when the heading names one', async () => {
    const own = B.replace('records="need"', 'records="need" set="later"');
    const project = await load({ 'a.stanza.md': A, 'b.stanza.md': own });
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
    expect(errors(await load({ 'a.stanza.md': wrong }))).toEqual([
      'a.stanza.md bbbbbbbbbb record-heading-key',
      'a.stanza.md bbbbbbbbbb value-not-allowed',
      'a.stanza.md bbbbbbbbbb missing-key',
    ]);
  });

  it('refuse a set that a table, another type or the catalogue has', async () => {
    const table = document(
      '<!-- stanza: #gggggggggg type="need" -->\n| Number | Title | Priority |\n| --- | --- | --- |\n| REQ-9 | T | low |\n',
    ).replace('stanza-format: 3', 'stanza-format: 1');
    expect(errors(await load({ 'a.stanza.md': A, 't.stanza.md': table }))).toEqual([
      'a.stanza.md aaaaaaaaaa invalid-data-set',
    ]);
    const other = B.replace('records="need"', 'records="other" set="need"');
    expect(errors(await load({ 'a.stanza.md': A, 'b.stanza.md': other }))).toEqual([
      'b.stanza.md eeeeeeeeee invalid-data-set',
    ]);
    const unknown = B.replace('records="need"', 'records="none"');
    expect(errors(await load({ 'b.stanza.md': unknown }))).toEqual([
      'b.stanza.md eeeeeeeeee unknown-record-type',
    ]);
  });

  it('are drawn as those of a document of records, and the rest is left', async () => {
    const project = await load({ 'a.stanza.md': A });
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
      'stanza.yaml': PROJECT,
      's.yaml': MINIMAL_STYLESHEET,
      'b.stanza.md': B.replace(
        '- priority: low\n- after: REQ-1',
        '- after: REQ-1\n- priority: low',
      ),
    });
    await formatProject(storage, { check: false });
    expect(storage.texts.get('b.stanza.md')).toBe(B);
  });

  it('show in a view by the name of their set', async () => {
    const view = document('```stanza-view\ndata: need\nfields: [number, priority]\n```\n').replace(
      'stanza-format: 3',
      'stanza-format: 1',
    );
    const storage = memoryStorage({
      'stanza.yaml': PROJECT,
      's.yaml': MINIMAL_STYLESHEET,
      'a.stanza.md': A,
      'v.stanza.md': view,
    });
    await formatProject(storage, { check: false });
    expect(storage.texts.get('v.stanza.md')).toContain(
      '| [REQ-1](a.stanza.md#bbbbbbbbbb) | high |',
    );
  });
});
