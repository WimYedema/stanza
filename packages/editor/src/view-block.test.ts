// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RESERVED_TABLE_STYLE, type RecordSource } from '@stanza/core';
import { parseDocument, parseStylesheet, serializeDocument } from '@stanza/format';
import { GROUP_CELL_CLASS, GROUP_ROW_CLASS, tableClass } from '@stanza/css';
import { columnAlignCss } from './column-align.js';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import {
  VIEW_PROBLEM_CLASS,
  VIEW_RECORD_CLASS,
  type DrawnView,
  type ViewDrawer,
} from './stanza-block-view.js';

const stylesheet = parseStylesheet(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../../fixtures/example-project/styles/default.yaml',
    ),
    'utf8',
  ),
).stylesheet;

const SOURCE = [
  '---',
  'stanza-format: 1',
  '---',
  '',
  'Before.',
  '',
  '<!-- stanza: #v4k8p2m7qa -->',
  '```stanza-view',
  'data: risks',
  '```',
  '',
].join('\n');

const FLOOD: RecordSource = { path: 'risks.stanza.md', nodeId: 'rk7c2m9x4a' };

const GRID: DrawnView = {
  data: 'risks',
  layout: 'grid',
  header: ['Risk', 'Cost'],
  rows: [
    { cells: [['Flood'], ['1,200.5']], source: FLOOD },
    { cells: [['Fire'], ['• Alarms', '• Sprinklers']] },
  ],
  problems: [],
};

let element: HTMLElement;
let editor: StanzaEditor | undefined;

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
});

afterEach(() => {
  editor?.destroy();
  editor = undefined;
  element.remove();
});

function open(drawView?: ViewDrawer, onOpenRecord?: (source: RecordSource) => void) {
  const parsed = parseDocument(SOURCE);
  expect(parsed.diagnostics).toEqual([]);
  editor = createStanzaEditor({
    element,
    stylesheet,
    document: parsed.document,
    ...(drawView !== undefined ? { drawView } : {}),
    ...(onOpenRecord !== undefined ? { onOpenRecord } : {}),
  });
  return editor;
}

const view = (): HTMLElement | null => element.querySelector('.stanza-block');
const rows = (): string[][] =>
  [...element.querySelectorAll('.stanza-block tr')].map((row) =>
    [...row.children].map((cell) =>
      [...cell.querySelectorAll('p')].map((line) => line.textContent).join(' / '),
    ),
  );

/** Selects the view as a whole. */
function selectView(api: StanzaEditor): void {
  const pos = api.positionOf('v4k8p2m7qa');
  if (pos === undefined) throw new Error('no view');
  api.selectAt(pos);
}

describe('a view in the editor (ADR 0111)', () => {
  it('says the data is not read yet, then draws the table read-only once it is', () => {
    const api = open();
    expect(view()?.textContent).toContain('The data of the project is not read yet.');
    api.setViewDrawer(() => GRID);
    expect(view()?.getAttribute('aria-label')).toBe(
      'A table of risks, drawn from its rows. Change a row where it is written to change it.',
    );
    expect(view()?.querySelector('.stanza-block-label')).toBeNull();
    expect(view()?.querySelector('table')?.className).toBe(tableClass(RESERVED_TABLE_STYLE));
    expect(rows()).toEqual([
      ['Risk', 'Cost'],
      ['Flood', '1,200.5'],
      ['Fire', '• Alarms / • Sprinklers'],
    ]);
    // The document keeps the view as it was written.
    const { document: back } = api.getDocument();
    expect(serializeDocument(back ?? { meta: { fields: {} }, blocks: [] })).toBe(SOURCE);
  });

  it('draws a row above each group, or a merged cell beside it (ADR 0184)', () => {
    const group = (as: 'rows' | 'cells'): DrawnView => ({
      ...GRID,
      group: {
        label: 'Status',
        as,
        groups: [{ cell: ['open'], heading: 'Status: open', rows: 2 }],
      },
    });
    const api = open(() => group('rows'));
    expect(rows()).toEqual([
      ['Risk', 'Cost'],
      ['Status: open'],
      ['Flood', '1,200.5'],
      ['Fire', '• Alarms / • Sprinklers'],
    ]);
    expect(view()?.querySelector(`.${GROUP_ROW_CLASS}`)?.getAttribute('colspan')).toBe('2');
    api.setViewDrawer(() => group('cells'));
    expect(rows()).toEqual([
      ['Status', 'Risk', 'Cost'],
      ['open', 'Flood', '1,200.5'],
      ['Fire', '• Alarms / • Sprinklers'],
    ]);
    expect(view()?.querySelector(`.${GROUP_CELL_CLASS}`)?.getAttribute('rowspan')).toBe('2');
  });

  it('aligns the same column in every row beside a merged cell (B-507)', () => {
    open(() => ({
      ...GRID,
      align: ['default', 'right'],
      group: {
        label: 'Status',
        as: 'cells',
        groups: [{ cell: ['open'], heading: 'Status: open', rows: 2 }],
      },
    }));
    const sheet = document.createElement('style');
    sheet.textContent = columnAlignCss();
    document.head.append(sheet);
    const right = [...(view()?.querySelectorAll('th, td') ?? [])]
      .filter((cell) => getComputedStyle(cell).textAlign === 'right')
      .map((cell) => [...cell.querySelectorAll('p')].map((line) => line.textContent).join(' / '));
    sheet.remove();
    expect(right).toEqual(['Cost', '1,200.5', '• Alarms / • Sprinklers']);
  });

  it('opens the source of a record from its row', () => {
    const opened: RecordSource[] = [];
    open(
      () => GRID,
      (source) => opened.push(source),
    );
    const [, flood, fire] = element.querySelectorAll('.stanza-block tr');
    expect(flood?.classList.contains(VIEW_RECORD_CLASS)).toBe(true);
    expect(fire?.classList.contains(VIEW_RECORD_CLASS)).toBe(false);
    flood?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, ctrlKey: true }));
    expect(opened).toEqual([FLOOD]);
  });

  it('links a key-value table as a whole to its record', () => {
    const opened: RecordSource[] = [];
    open(
      () => ({
        data: 'risks',
        layout: 'key-value',
        header: [],
        rows: [{ cells: [['Risk'], ['Flood']] }, { cells: [['Cost'], ['1,200.5']] }],
        source: FLOOD,
        problems: [],
      }),
      (source) => opened.push(source),
    );
    const table = view()?.querySelector('table');
    expect(table?.classList.contains(VIEW_RECORD_CLASS)).toBe(true);
    expect([...(table?.querySelectorAll('th') ?? [])].map((cell) => cell.textContent)).toEqual([
      'Risk',
      'Cost',
    ]);
    table
      ?.querySelector('td')
      ?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, ctrlKey: true }));
    expect(opened).toEqual([FLOOD]);
  });

  it('notes when no record matches, and shows what is wrong with the view', () => {
    const api = open(() => ({ ...GRID, rows: [] }));
    expect(rows()).toEqual([['Risk', 'Cost']]);
    expect(view()?.textContent).toContain('No record matches');
    api.setViewDrawer(() => ({ ...GRID, rows: [], problems: ['There is no set "risk".'] }));
    expect(view()?.textContent).not.toContain('No record matches');
    expect(view()?.querySelector(`.${VIEW_PROBLEM_CLASS}`)?.textContent).toBe(
      'There is no set "risk".',
    );
  });

  it('is a level of the path, with the text of its YAML', () => {
    const api = open(() => GRID);
    selectView(api);
    const level = api.getSelectionPath().at(-1);
    expect(level?.kind).toBe('view');
    expect(level?.view).toEqual({ text: 'data: risks' });
    expect(level?.family).toBe('table');
    // Where it comes from, for the Source of the inspector (ADR 0115).
    expect(level?.source).toBe(
      'A table of risks, drawn from its rows. Change a row where it is written to change it.',
    );
  });

  it('takes a new YAML text when selected, as one step', () => {
    const drawn: string[] = [];
    const api = open((text) => {
      drawn.push(text);
      return GRID;
    });
    expect(api.run({ type: 'set-view', text: 'data: other' })).toMatchObject({ ok: false });
    selectView(api);
    expect(api.run({ type: 'set-view', text: 'data: risks' })).toMatchObject({
      ok: false,
      message: 'The view is unchanged.',
    });
    expect(api.run({ type: 'set-view', text: 'data: risks\nfields: [title]' })).toEqual({
      ok: true,
    });
    expect(drawn.at(-1)).toBe('data: risks\nfields: [title]');
    expect(api.getSelectionPath().at(-1)?.kind).toBe('view');
    const { document: back } = api.getDocument();
    expect(serializeDocument(back ?? { meta: { fields: {} }, blocks: [] })).toContain(
      '```stanza-view\ndata: risks\nfields: [title]\n```',
    );
  });

  it('gets a caption when selected', () => {
    const api = open(() => GRID);
    selectView(api);
    expect(api.run({ type: 'insert-caption' })).toEqual({ ok: true });
    expect(api.getContext().textStyle).toBe('caption');
  });
});
