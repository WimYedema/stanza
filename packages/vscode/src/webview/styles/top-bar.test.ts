// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTopBar, type TopBar, type ViewId } from './top-bar.js';

let toolbar: HTMLElement;
let bar: TopBar;
const onView = vi.fn<(view: ViewId) => void>();
const onFind = vi.fn<(text: string) => void>();
const onDiff = vi.fn<() => void>();

beforeEach(() => {
  toolbar = document.createElement('div');
  document.body.append(toolbar);
  onView.mockClear();
  onFind.mockClear();
  onDiff.mockClear();
  bar = createTopBar(toolbar, { view: 'styles', onView, onFind, onDiff });
});
afterEach(() => {
  document.body.replaceChildren();
});

const tab = (title: string): HTMLButtonElement => {
  const found = [...toolbar.querySelectorAll<HTMLButtonElement>('button.view')].find(
    (button) => button.textContent === title,
  );
  if (found === undefined) throw new Error(`No ${title}.`);
  return found;
};
const find = (): HTMLInputElement => {
  const found = toolbar.querySelector<HTMLInputElement>('input[type="search"]');
  if (found === null) throw new Error('No Find.');
  return found;
};
const shown = (): string[] =>
  [...toolbar.querySelectorAll<HTMLElement>('.group')]
    .filter((group) => !group.hidden)
    .map((group) => group.dataset['group'] ?? '');

describe('the top bar of the style editor (ADR 0107)', () => {
  it('has the views as tabs, the one shown selected', () => {
    expect([...toolbar.querySelectorAll('button.view')].map((b) => b.textContent)).toEqual([
      'Styles',
      'Page layout',
      'Theme',
      'Uses in project',
    ]);
    expect(tab('Styles').getAttribute('aria-selected')).toBe('true');
    tab('Theme').click();
    expect(onView).toHaveBeenLastCalledWith('theme');
    expect(tab('Theme').getAttribute('aria-selected')).toBe('true');
    tab('Theme').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(onView).toHaveBeenLastCalledWith('uses');
    tab('Uses in project').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(onView).toHaveBeenLastCalledWith('styles');
  });

  it('has Find for the styles and the tokens, and none in Page layout', () => {
    expect(find().getAttribute('aria-label')).toBe('Find a style');
    find().value = 'note';
    find().dispatchEvent(new Event('input'));
    expect(onFind).toHaveBeenLastCalledWith('note');
    find().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onFind).toHaveBeenLastCalledWith('');
    bar.setView('layout');
    expect(shown()).not.toContain('find');
    bar.setView('theme');
    expect(find().getAttribute('aria-label')).toBe('Find a token');
    bar.setView('uses');
    expect(shown()).not.toContain('find');
  });

  it('shows Back to document only when opened from one, first, and never folds it', () => {
    const onBack = vi.fn();
    toolbar.replaceChildren();
    bar = createTopBar(toolbar, { view: 'styles', onView, onFind, onDiff, onBack });
    expect(shown()).not.toContain('back');
    bar.setOrigin('report.stanza.md');
    expect(shown()[0]).toBe('back');
    const back = toolbar.querySelector<HTMLButtonElement>('button.back');
    expect(back?.title).toBe('Return to report.stanza.md');
    back?.click();
    expect(onBack).toHaveBeenCalledOnce();
    Object.defineProperty(toolbar, 'clientWidth', { configurable: true, get: () => 10 });
    Object.defineProperty(toolbar, 'scrollWidth', { configurable: true, get: () => 1000 });
    bar.fit();
    expect(shown()).toContain('back');
    bar.setOrigin(undefined);
    expect(shown()).not.toContain('back');
  });

  it('puts the buttons it is given at the end, each in a group of its own', () => {
    toolbar.replaceChildren();
    const list = document.createElement('button');
    bar = createTopBar(toolbar, {
      view: 'styles',
      onView,
      onFind,
      onDiff,
      end: [{ name: 'list', element: list }],
    });
    const groups = [...toolbar.querySelectorAll<HTMLElement>('.group')];
    expect(groups.at(-1)?.dataset['group']).toBe('list');
    expect(groups.at(-1)?.firstElementChild).toBe(list);
  });

  it('shows the unsaved changes and Diff only while there are some', () => {
    expect(shown()).not.toContain('changes');
    bar.setChanges(1);
    expect(toolbar.querySelector('.unsaved')?.textContent).toBe('1 unsaved change');
    bar.setChanges(2);
    expect(toolbar.querySelector('.unsaved')?.textContent).toBe('2 unsaved changes');
    [...toolbar.querySelectorAll('button')].find((b) => b.textContent === 'Diff')?.click();
    expect(onDiff).toHaveBeenCalledOnce();
    bar.setChanges(0);
    expect(shown()).not.toContain('changes');
  });

  it('shows the count of undeclared marks only when there are some, and opens the gaps', () => {
    const onGaps = vi.fn();
    toolbar.replaceChildren();
    bar = createTopBar(toolbar, { view: 'styles', onView, onFind, onDiff, onGaps });
    expect(shown()).not.toContain('gaps');
    bar.setGaps(3);
    expect(shown()).toContain('gaps');
    const button = toolbar.querySelector<HTMLButtonElement>('button.gaps');
    expect(button?.textContent).toBe('3 undeclared marks');
    button?.click();
    expect(onGaps).toHaveBeenCalledOnce();
    bar.setGaps(1);
    expect(button?.textContent).toBe('1 undeclared mark');
    bar.setGaps(0);
    expect(shown()).not.toContain('gaps');
  });

  describe('folding when narrow', () => {
    /** Lays the bar out as if Find were 200 px wide and each other control 100 px, in a bar of the given width. */
    const layOut = (width: number): void => {
      Object.defineProperty(toolbar, 'clientWidth', { configurable: true, get: () => width });
      Object.defineProperty(toolbar, 'scrollWidth', {
        configurable: true,
        get: () =>
          [...toolbar.querySelectorAll('button, select, input')]
            .filter(
              (control) => control.closest('[hidden]') === null && !(control as HTMLElement).hidden,
            )
            .reduce((sum, control) => sum + (control.tagName === 'INPUT' ? 200 : 100), 0),
      });
    };

    it('folds Find, then Diff, then the views, in that order', () => {
      bar.setChanges(1);
      // Four tabs, Find and Diff: 700 px.
      layOut(700);
      bar.fit();
      expect(find().hidden).toBe(false);
      layOut(699);
      bar.fit();
      expect(find().hidden).toBe(true);
      expect(toolbar.querySelector<HTMLElement>('.find-button')?.hidden).toBe(false);
      expect(shown()).toEqual(['views', 'find', 'changes']);
      // The More button takes the room of Diff, so the views fold as well.
      layOut(550);
      bar.fit();
      expect(shown()).toEqual(['view-list', 'find', 'changes', 'more']);
      expect(toolbar.querySelector('select')?.value).toBe('styles');
    });

    it('opens the folded Find with its button', () => {
      layOut(300);
      bar.fit();
      toolbar.querySelector<HTMLButtonElement>('.find-button')?.click();
      expect(find().hidden).toBe(false);
      expect(document.activeElement).toBe(find());
    });
  });
});

describe('a top bar with views of its own', () => {
  it('shows its views, its Find labels and its count, pressed while it filters', () => {
    const own = document.createElement('div');
    document.body.append(own);
    const onGaps = vi.fn();
    const custom = createTopBar<'a' | 'b'>(own, {
      view: 'a',
      views: [
        { id: 'a', title: 'First' },
        { id: 'b', title: 'Second' },
      ],
      findLabels: { a: 'Find a thing' },
      countText: (count) => `${String(count)} problems`,
      countTitle: 'Show only what has problems',
      onView: vi.fn(),
      onFind: vi.fn(),
      onDiff: vi.fn(),
      onGaps,
    });
    expect([...own.querySelectorAll('button.view')].map((tab) => tab.textContent)).toEqual([
      'First',
      'Second',
    ]);
    expect(own.querySelector('input')?.placeholder).toBe('Find a thing');
    custom.setGaps(3);
    const count = own.querySelector<HTMLButtonElement>('button.gaps');
    expect(count?.textContent).toBe('3 problems');
    expect(count?.title).toBe('Show only what has problems');
    count?.click();
    expect(onGaps).toHaveBeenCalled();
    custom.setCountPressed(true);
    expect(count?.getAttribute('aria-pressed')).toBe('true');
    custom.setView('b');
    expect(own.querySelector<HTMLElement>('[data-group="find"]')?.hidden).toBe(true);
  });
});
