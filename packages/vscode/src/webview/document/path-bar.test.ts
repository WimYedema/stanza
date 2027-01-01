// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PathLevel } from '@stanza/editor';
import {
  createPathBar,
  foldCount,
  isPathBarKey,
  type PathBar,
  type PathSource,
} from './path-bar.js';

const LEVELS: readonly PathLevel[] = [
  { kind: 'document', label: 'Harbour Pump Station Refit', chosen: false },
  { kind: 'section', label: '§ 2 Design', level: 1, pos: 0, chosen: false },
  { kind: 'table', label: 'Table 1', pos: 40, chosen: false },
  { kind: 'row', label: 'Row 2', pos: 52, chosen: false },
  { kind: 'cell', label: 'Cell 3', pos: 60, chosen: false },
  { kind: 'block', label: '¶ table-cell', pos: 61, chosen: true },
];

const BESIDE = [
  { label: '1 Aim', pos: 90, current: false },
  { label: '2 Design', pos: 0, current: true },
  { label: '3 Results', pos: 95, current: false },
];
const selected: number[] = [];

let root: HTMLElement;
let bar: PathBar;
let levels: PathLevel[];
let focused: number;
const chosen: PathLevel[] = [];
const previewed: (string | undefined)[] = [];
const source: PathSource = {
  getSelectionPath: () => levels,
  choosePathLevel: (level) => {
    chosen.push(level);
    levels = levels.map((each) => ({ ...each, chosen: each.label === level.label }));
  },
  previewPathLevel: (level) => {
    previewed.push(level?.label);
  },
  getSectionsBeside: (pos) => (pos === 0 ? BESIDE : []),
  selectAt: (pos) => {
    selected.push(pos);
  },
  focus: () => {
    focused += 1;
  },
};

beforeEach(() => {
  root = document.createElement('nav');
  document.body.append(root);
  levels = [...LEVELS];
  focused = 0;
  chosen.length = 0;
  selected.length = 0;
  previewed.length = 0;
  bar = createPathBar(root, () => source);
  bar.refresh();
});
afterEach(() => {
  root.remove();
  document.querySelector('.bar-menu')?.remove();
});

const crumbs = (): HTMLButtonElement[] => [
  ...root.querySelectorAll<HTMLButtonElement>('.path-level button:not(.crumb-beside)'),
];
const press = (target: Element, key: string): void => {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
};

describe('the path bar (ADR 0105)', () => {
  it('shows one button per level, the chosen one marked as current', () => {
    expect(root.getAttribute('aria-label')).toBe('Selection path');
    expect(crumbs().map((b) => b.textContent)).toEqual(LEVELS.map((l) => l.label));
    const current = crumbs().filter((b) => b.getAttribute('aria-current') === 'true');
    expect(current.map((b) => b.textContent)).toEqual(['¶ table-cell']);
    expect(root.querySelectorAll('.path-separator')).toHaveLength(LEVELS.length - 1);
  });

  it('chooses a level on click', () => {
    crumbs()[2]?.click();
    expect(chosen.map((l) => l.label)).toEqual(['Table 1']);
    expect(crumbs()[2]?.getAttribute('aria-current')).toBe('true');
  });

  it('is one tab stop, on the chosen level, and the arrows move between levels', () => {
    bar.focus();
    expect(document.activeElement?.textContent).toBe('¶ table-cell');
    expect(crumbs().filter((b) => b.tabIndex === 0)).toHaveLength(1);
    press(document.activeElement as Element, 'ArrowLeft');
    expect(document.activeElement?.textContent).toBe('Cell 3');
    press(document.activeElement as Element, 'Home');
    expect(document.activeElement?.textContent).toBe('Harbour Pump Station Refit');
    press(document.activeElement as Element, 'End');
    expect(document.activeElement?.textContent).toBe('¶ table-cell');
  });

  it('outlines the level that has the focus, and stops when the focus leaves', () => {
    const outside = document.createElement('button');
    document.body.append(outside);
    bar.focus();
    press(document.activeElement as Element, 'ArrowLeft');
    expect(previewed).toEqual(['¶ table-cell', 'Cell 3']);
    outside.focus();
    expect(previewed.at(-1)).toBeUndefined();
    outside.remove();
  });

  it('goes back to the text on Escape', () => {
    bar.focus();
    press(document.activeElement as Element, 'Escape');
    expect(focused).toBe(1);
  });

  it('keeps the focus on the level that was chosen from the keyboard', () => {
    bar.focus();
    press(document.activeElement as Element, 'ArrowLeft');
    press(document.activeElement as Element, 'ArrowLeft');
    (document.activeElement as HTMLButtonElement).click();
    expect(chosen.map((l) => l.label)).toEqual(['Row 2']);
    expect(document.activeElement?.textContent).toBe('Row 2');
  });

  it('draws again after a pause, and only when the path changed', () => {
    vi.useFakeTimers();
    try {
      const first = crumbs()[0];
      bar.schedule();
      vi.advanceTimersByTime(100);
      expect(crumbs()[0]).toBe(first);
      levels = levels.slice(0, 2).concat({ kind: 'block', label: '¶ body', pos: 3, chosen: true });
      bar.schedule();
      expect(crumbs()).toHaveLength(6);
      vi.advanceTimersByTime(100);
      expect(crumbs().map((b) => b.textContent)).toEqual([
        'Harbour Pump Station Refit',
        '§ 2 Design',
        '¶ body',
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('lists the sections beside a heading, and goes to the one chosen (B-417)', () => {
    const lists = [...root.querySelectorAll<HTMLButtonElement>('.crumb-beside')];
    expect(lists.map((list) => list.getAttribute('aria-label'))).toEqual([
      'Sections beside 2 Design',
    ]);
    lists[0]?.click();
    const entries = [...document.querySelectorAll<HTMLButtonElement>('.bar-menu button')];
    expect(entries.map((entry) => entry.textContent)).toEqual(['1 Aim', '2 Design', '3 Results']);
    expect(document.activeElement).toBe(entries[1]);
    expect(entries[1]?.getAttribute('aria-checked')).toBe('true');
    expect(lists[0]?.getAttribute('aria-expanded')).toBe('true');
    entries[2]?.click();
    expect(selected).toEqual([95]);
    expect(focused).toBe(1);
  });

  it('opens that list with Down, and Escape goes back to the level', () => {
    const design = crumbs()[1];
    design?.focus();
    press(design as Element, 'ArrowDown');
    expect(document.activeElement?.textContent).toBe('2 Design');
    press(document.activeElement as Element, 'Escape');
    expect(document.activeElement).toBe(design);
    // A level that is alone has no list.
    const table = crumbs()[2];
    table?.focus();
    press(table as Element, 'ArrowDown');
    expect(document.activeElement).toBe(table);
  });

  it('is empty where there is no editor', () => {
    const empty = document.createElement('nav');
    createPathBar(empty, () => undefined).refresh();
    expect(empty.querySelectorAll('.path-level')).toHaveLength(0);
  });
});

describe('folding the levels at the start', () => {
  it('folds none when all fit', () => {
    expect(foldCount([100, 80, 60], 300, 20)).toBe(0);
  });

  it('folds from the start until the rest and the ellipsis fit', () => {
    expect(foldCount([100, 80, 60, 50], 200, 20)).toBe(2);
  });

  it('never folds the last two levels', () => {
    expect(foldCount([100, 80, 60, 50], 10, 20)).toBe(2);
  });
});

describe('the key of the path bar', () => {
  it('is Ctrl+Shift+. or Cmd+Shift+., on the key of the period whatever it types', () => {
    const key = (init: KeyboardEventInit) => isPathBarKey(new KeyboardEvent('keydown', init));
    expect(key({ code: 'Period', key: '>', ctrlKey: true, shiftKey: true })).toBe(true);
    expect(key({ code: 'Period', key: '>', metaKey: true, shiftKey: true })).toBe(true);
    expect(key({ code: 'Period', key: '.', ctrlKey: true })).toBe(false);
    expect(key({ code: 'Period', key: '>', ctrlKey: true, shiftKey: true, altKey: true })).toBe(
      false,
    );
  });
});
