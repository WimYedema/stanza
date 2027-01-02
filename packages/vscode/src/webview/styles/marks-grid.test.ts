// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseStylesheet } from '@stanza/format';
import type { StyleName } from '@stanza/core';
import {
  createMarksGrid,
  gapCount,
  gridRows,
  type GridCell,
  type MarksGrid,
} from './marks-grid.js';

const RESERVED = [
  'heading-1',
  'heading-2',
  'heading-3',
  'heading-4',
  'heading-5',
  'heading-6',
  'code',
  'list-bulleted',
  'list-numbered',
]
  .map((style) => `  ${style}: { based-on: body }\n`)
  .join('');

const stylesheet = parseStylesheet(
  `keimeno-format: 1
paragraph-styles:
  body:
    variants:
      strong: { bold: true }
      emphasis: { italic: true }
${RESERVED}  note:
    label: Note
    based-on: body
    variants:
      strong: false
table-styles:
  table: {}
`,
).stylesheet;

const n = (name: string): StyleName => name as StyleName;

describe('gridRows', () => {
  const rows = gridRows(stylesheet);
  const cell = (style: string, mark: string): GridCell | undefined =>
    rows.find((row) => row.name === style)?.cells.find((each) => each.mark === mark);

  it('has a row per style that takes marks, built-in ones too, and none for code or figure', () => {
    const names = rows.map((row) => row.name);
    expect(names).toContain('note');
    expect(names).toContain('caption');
    expect(names).not.toContain('code');
    expect(names).not.toContain('figure');
  });

  it('tells a declared, inherited, left-off and undeclared cell apart', () => {
    expect(cell('body', 'strong')?.kind).toBe('declared');
    expect(cell('heading-1', 'strong')?.kind).toBe('inherited');
    expect(cell('note', 'strong')?.kind).toBe('left-off');
    expect(cell('note', 'code')).toMatchObject({
      kind: 'undeclared',
      state: { state: 'undeclared', start: 'body' },
    });
  });

  it('counts the gaps: only the undeclared cells', () => {
    const undeclared = rows.flatMap((row) => row.cells).filter((c) => c.kind === 'undeclared');
    expect(gapCount(rows)).toBe(undeclared.length);
    expect(gapCount(rows)).toBeGreaterThan(0);
  });
});

describe('the marks grid', () => {
  let root: HTMLElement;
  let grid: MarksGrid;
  const select = vi.fn<(cell: GridCell | undefined) => void>();
  const selectStyle = vi.fn<(name: StyleName) => void>();
  const cellButton = (style: string, mark: string): HTMLButtonElement | null =>
    root.querySelector(`.mark-cell[data-key="${style}:${mark}"]`);
  const rowNames = (): string[] =>
    [...root.querySelectorAll('tbody .row-name .link-button')].map((b) => b.textContent);

  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    root = document.createElement('div');
    document.body.append(root);
    select.mockClear();
    selectStyle.mockClear();
    grid = createMarksGrid({ root, select, selectStyle });
    grid.show(stylesheet);
  });
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('draws each cell with the mark in the style and says its state', () => {
    const left = cellButton('note', 'strong');
    expect(left?.classList.contains('left-off')).toBe(true);
    expect(left?.querySelector('p')?.className).toBe('stanza-p-note');
    expect(left?.querySelector('.stanza-m-strong')?.textContent).toBe('pump');
    expect(left?.querySelector('.cell-state')?.textContent).toBe('left off');
    expect(cellButton('heading-1', 'emphasis')?.textContent).toContain('as in body');
    expect(cellButton('note', 'link')?.classList.contains('undeclared')).toBe(true);
  });

  it('selects a cell', () => {
    cellButton('note', 'code')?.click();
    expect(select).toHaveBeenLastCalledWith(
      expect.objectContaining({ style: 'note', mark: 'code' }),
    );
    expect(cellButton('note', 'code')?.getAttribute('aria-pressed')).toBe('true');
    expect(grid.selected()).toMatchObject({ style: 'note', mark: 'code' });
  });

  it('filters by group, by Find, and to the rows with a gap', () => {
    const groups = root.querySelector<HTMLSelectElement>('.grid-filters select');
    if (groups === null) throw new Error('No group filter.');
    groups.value = 'headings';
    groups.dispatchEvent(new Event('change'));
    expect(rowNames()).toEqual([
      'heading-1',
      'heading-2',
      'heading-3',
      'heading-4',
      'heading-5',
      'heading-6',
      'record-heading',
    ]);
    groups.value = '';
    groups.dispatchEvent(new Event('change'));
    grid.setFind('not');
    expect(rowNames()).toEqual(['Note']);
    grid.setFind('');
    const all = rowNames().length;
    grid.setOnlyGaps(true);
    expect(root.querySelector<HTMLInputElement>('.only-gaps input')?.checked).toBe(true);
    expect(rowNames().length).toBeLessThanOrEqual(all);
  });

  it('goes to the next gap, row by row, and around', () => {
    grid.select(n('note'), 'code');
    expect(grid.nextGap()).toMatchObject({ style: 'note', mark: 'link' });
    grid.select(n('note'), 'link');
    const next = grid.nextGap();
    expect(next?.kind).toBe('undeclared');
    expect(next).not.toMatchObject({ style: 'note', mark: 'link' });
  });

  it('selects a cell that a filter hides, clearing the filter', () => {
    grid.setFind('heading');
    grid.select(n('note'), 'strong');
    expect(rowNames()).toContain('Note');
    expect(grid.selected()).toMatchObject({ style: 'note', mark: 'strong' });
  });

  it('shows a style from its row name', () => {
    (root.querySelector('tbody .row-name .link-button') as HTMLButtonElement).click();
    expect(selectStyle).toHaveBeenCalledWith('body');
  });

  it('keeps the selected cell with its new state when the stylesheet changes', () => {
    grid.select(n('note'), 'code');
    const declared = parseStylesheet(
      `keimeno-format: 1
paragraph-styles:
  body: {}
${RESERVED}  note:
    based-on: body
    variants:
      code: {}
table-styles:
  table: {}
`,
    ).stylesheet;
    grid.show(declared);
    expect(grid.selected()).toMatchObject({ style: 'note', mark: 'code', kind: 'declared' });
  });
});
