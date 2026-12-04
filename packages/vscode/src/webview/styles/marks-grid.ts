import {
  VARIANT_MARKS,
  markState,
  stylesTakingMarks,
  withBuiltInStyles,
  type MarkState,
  type StyleName,
  type Stylesheet,
  type VariantMark,
} from '@stanza/core';
import { SCOPE_CLASS, markClass, paragraphClass } from '@stanza/css';
import { el, option } from '../shared/dom.js';
import { SAMPLE_GROUPS, matches, paragraphGroup, type SampleGroup } from './style-groups.js';

/**
 * The marks grid, the Marks part of the Styles view (ADR 0107): one row per paragraph style whose
 * blocks take marks, one column per mark, each cell drawing the mark in that style. A cell is
 * declared here, inherited from a base, left off on purpose (here or in a base), or undeclared: a
 * gap, which no style of the chain mentions. The grid is read-only; a click selects a cell, which
 * the inspector shows and answers.
 */

export const MARK_TITLES: Readonly<Record<VariantMark, string>> = {
  strong: 'Strong',
  emphasis: 'Emphasis',
  code: 'Code',
  link: 'Link',
};

/** The few words a cell draws, with the mark on the middle one. */
const CELL_WORDS: Readonly<Record<VariantMark, readonly [string, string, string]>> = {
  strong: ['The ', 'pump', ' runs'],
  emphasis: ['The ', 'pump', ' runs'],
  code: ['Set ', 'flow', ' to 4'],
  link: ['See ', 'the plan', ''],
};

/** How a cell is drawn: declared here, inherited, left off on purpose, or a gap. */
export type CellKind = 'declared' | 'inherited' | 'left-off' | 'undeclared';

export interface GridCell {
  readonly style: StyleName;
  readonly mark: VariantMark;
  readonly state: MarkState;
  readonly kind: CellKind;
}

export interface GridRow {
  readonly name: StyleName;
  readonly label: string | undefined;
  readonly group: SampleGroup;
  readonly cells: readonly GridCell[];
}

export const kindOf = (style: StyleName, state: MarkState): CellKind =>
  state.state === 'undeclared'
    ? 'undeclared'
    : state.state === 'left-off'
      ? 'left-off'
      : state.from === style
        ? 'declared'
        : 'inherited';

/** What a cell says in a few words. */
export function cellText(cell: GridCell): string {
  const { state, style } = cell;
  switch (state.state) {
    case 'declared':
      return state.from === style ? 'declared' : `as in ${state.from}`;
    case 'left-off':
      return state.from === style ? 'left off' : `left off in ${state.from}`;
    case 'undeclared':
      return 'undeclared';
  }
}

/** The rows of the grid, built-in styles included, in the order of the stylesheet. */
export function gridRows(stylesheet: Stylesheet): readonly GridRow[] {
  const sheet = withBuiltInStyles(stylesheet);
  return stylesTakingMarks(sheet).map((name) => ({
    name,
    label: sheet.paragraphStyles.get(name)?.label,
    group: paragraphGroup(sheet.paragraphStyles, name),
    cells: VARIANT_MARKS.map((mark) => {
      const state = markState(sheet, name, mark);
      return { style: name, mark, state, kind: kindOf(name, state) };
    }),
  }));
}

/** The count of gaps, which the top bar shows. */
export const gapCount = (rows: readonly GridRow[]): number =>
  rows.reduce((sum, row) => sum + row.cells.filter((cell) => cell.kind === 'undeclared').length, 0);

export interface MarksGridOptions {
  readonly root: HTMLElement;
  /** Where the filters go, beside the page in a bar; the root when not given. */
  readonly filtersRoot?: HTMLElement;
  /** Called when a cell is selected, or undefined when the selected one is gone. */
  readonly select: (cell: GridCell | undefined) => void;
  /** Called when a style's name is clicked, to show the style. */
  readonly selectStyle: (name: StyleName) => void;
}

export interface MarksGrid {
  show(stylesheet: Stylesheet): void;
  setFind(text: string): void;
  /** Shows only the rows that have a gap. */
  setOnlyGaps(on: boolean): void;
  /** Selects a cell and brings it into view; the filters let it be seen. */
  select(style: StyleName, mark: VariantMark): void;
  selected(): GridCell | undefined;
  /** The next gap after the selected cell, row by row, among the rows shown; undefined for none. */
  nextGap(): GridCell | undefined;
  /** The count of gaps in the whole stylesheet. */
  gaps(): number;
}

const keyOf = (style: string, mark: string): string => `${style}:${mark}`;

export function createMarksGrid({
  root,
  filtersRoot,
  select,
  selectStyle,
}: MarksGridOptions): MarksGrid {
  let rows: readonly GridRow[] = [];
  let find = '';
  let onlyGaps = false;
  let group: SampleGroup | '' = '';
  let selectedKey: string | undefined;

  const filters = el('div', 'grid-filters');
  const groupSelect = el('select');
  groupSelect.setAttribute('aria-label', 'Group');
  groupSelect.addEventListener('change', () => {
    group = groupSelect.value as SampleGroup | '';
    draw();
  });
  const gapsLabel = el('label', 'only-gaps');
  const gapsBox = el('input');
  gapsBox.type = 'checkbox';
  gapsBox.addEventListener('change', () => {
    onlyGaps = gapsBox.checked;
    draw();
  });
  gapsLabel.append(gapsBox, ' Only gaps');
  filters.append(groupSelect, gapsLabel);
  const table = el('table', 'marks-grid');
  const empty = el('p', 'samples-empty');
  const paper = el('div', 'paper');
  paper.append(table, empty);
  if (filtersRoot === undefined) root.replaceChildren(filters, paper);
  else {
    filtersRoot.replaceChildren(filters);
    root.replaceChildren(paper);
  }

  const shownRows = (): readonly GridRow[] =>
    rows.filter(
      (row) =>
        (group === '' || row.group === group) &&
        (!onlyGaps || row.cells.some((cell) => cell.kind === 'undeclared')) &&
        matches(row, find),
    );
  const allCells = (): GridCell[] => rows.flatMap((row) => row.cells);
  const selected = (): GridCell | undefined =>
    allCells().find((cell) => keyOf(cell.style, cell.mark) === selectedKey);

  function cellButton(cell: GridCell): HTMLElement {
    const button = el('button', `mark-cell ${SCOPE_CLASS} ${cell.kind}`);
    button.type = 'button';
    button.dataset['key'] = keyOf(cell.style, cell.mark);
    button.setAttribute('aria-pressed', String(keyOf(cell.style, cell.mark) === selectedKey));
    button.title = `${MARK_TITLES[cell.mark]} in ${cell.style}: ${cellText(cell)}`;
    const [before, marked, after] = CELL_WORDS[cell.mark];
    const sample = el('p', paragraphClass(cell.style));
    sample.append(before, el('span', markClass(cell.mark), marked), after);
    button.append(sample, el('span', 'cell-state', cellText(cell)));
    button.addEventListener('click', () => {
      choose(cell);
    });
    return button;
  }

  function choose(cell: GridCell): void {
    selectedKey = keyOf(cell.style, cell.mark);
    draw();
    root
      .querySelector(`[data-key="${CSS.escape(selectedKey)}"]`)
      ?.scrollIntoView({ block: 'nearest' });
    select(cell);
  }

  function draw(): void {
    const groups = new Set(rows.map((row) => row.group));
    groupSelect.replaceChildren(
      option('', 'All groups'),
      ...SAMPLE_GROUPS.filter(({ id }) => groups.has(id)).map(({ id, title }) => option(id, title)),
    );
    groupSelect.value = group;
    gapsBox.checked = onlyGaps;

    const head = el('tr');
    head.append(
      el('th', undefined, 'Style'),
      ...VARIANT_MARKS.map((m) => el('th', undefined, MARK_TITLES[m])),
    );
    const shown = shownRows();
    const body = shown.map((row) => {
      const line = el('tr');
      const name = el('th', 'row-name');
      name.scope = 'row';
      const link = el('button', 'link-button', row.label ?? row.name);
      link.type = 'button';
      link.title = `Select ${row.name}`;
      link.addEventListener('click', () => {
        selectStyle(row.name);
      });
      name.append(link);
      if (row.label !== undefined) name.append(el('span', 'style-name', row.name));
      line.append(
        name,
        ...row.cells.map((cell) => {
          const td = el('td');
          td.append(cellButton(cell));
          return td;
        }),
      );
      return line;
    });
    const thead = el('thead');
    thead.append(head);
    const tbody = el('tbody');
    tbody.append(...body);
    table.replaceChildren(thead, tbody);
    table.hidden = shown.length === 0;
    empty.hidden = shown.length > 0;
    empty.textContent = onlyGaps ? 'No gaps: every mark is declared or left off.' : 'No styles.';
  }

  return {
    show(stylesheet) {
      // The selected cell keeps its place with its new state; the inspector follows it.
      rows = gridRows(stylesheet);
      if (selected() === undefined) selectedKey = undefined;
      draw();
    },
    setFind(text) {
      find = text;
      draw();
    },
    setOnlyGaps(on) {
      onlyGaps = on;
      draw();
    },
    select(style, mark) {
      const row = rows.find((each) => each.name === style);
      const cell = row?.cells.find((each) => each.mark === mark);
      if (row === undefined || cell === undefined) return;
      if (!shownRows().includes(row)) {
        group = '';
        find = '';
        if (cell.kind !== 'undeclared') onlyGaps = false;
      }
      choose(cell);
    },
    selected,
    nextGap() {
      const cells = shownRows().flatMap((row) => row.cells);
      const at = cells.findIndex((cell) => keyOf(cell.style, cell.mark) === selectedKey);
      const after = [...cells.slice(at + 1), ...cells.slice(0, Math.max(at, 0))];
      return after.find((cell) => cell.kind === 'undeclared');
    },
    gaps: () => gapCount(rows),
  };
}
