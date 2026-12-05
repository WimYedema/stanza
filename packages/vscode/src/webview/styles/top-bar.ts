import { el, option } from '../shared/dom.js';
import { createMenuButton } from '../shared/menu.js';

/**
 * The top bar of the style editor (ADR 0107): Back to document, the views, Find, the count of
 * undeclared marks, and the unsaved changes with Diff.
 * It never wraps. When it is too narrow it folds in a fixed order: Find becomes a button that
 * opens the field, then Diff goes into the More menu, then the views become a list.
 */

export type ViewId = 'styles' | 'layout' | 'theme' | 'uses';

export const VIEWS: readonly { readonly id: ViewId; readonly title: string }[] = [
  { id: 'styles', title: 'Styles' },
  { id: 'layout', title: 'Page layout' },
  { id: 'theme', title: 'Theme' },
  { id: 'uses', title: 'Uses in project' },
];

/** What Find looks for in each view; a view without one has no Find. */
const FIND_LABEL: Partial<Record<ViewId, string>> = {
  styles: 'Find a style',
  theme: 'Find a token',
};

type Fold = 'find' | 'diff' | 'views';
const FOLD_ORDER: readonly Fold[] = ['find', 'diff', 'views'];

export interface TopBarOptions<V extends string = ViewId> {
  readonly view: V;
  readonly onView: (view: V) => void;
  /** The views, as tabs; those of the style editor by default. */
  readonly views?: readonly { readonly id: V; readonly title: string }[];
  /** What Find looks for in each view; a view without one has no Find. */
  readonly findLabels?: Partial<Record<V, string>>;
  /** The text of the count beside Find; undeclared marks by default. */
  readonly countText?: (count: number) => string;
  /** The tooltip of the count. */
  readonly countTitle?: string;
  readonly onFind: (text: string) => void;
  readonly onDiff: () => void;
  /** The count of undeclared marks was clicked: the marks grid with Only gaps. */
  readonly onGaps?: () => void;
  /** Back to document was clicked. */
  readonly onBack?: () => void;
  /** Buttons at the end of the bar, each in a group of its own that never folds. */
  readonly end?: readonly { readonly name: string; readonly element: HTMLElement }[];
}

export interface TopBar<V extends string = ViewId> {
  setView(view: V): void;
  /** The count of changes against the saved file; none hides the line and Diff. */
  setChanges(count: number): void;
  /** The count of undeclared marks (ADR 0107); none hides it. It never folds. */
  setGaps(count: number): void;
  /** Shows the count as pressed, while what it filters is shown. */
  setCountPressed(pressed: boolean): void;
  /**
   * The document editor the style editor was opened from, by its file name, for Back to document;
   * none hides it. It never folds.
   */
  setOrigin(document: string | undefined): void;
  /** Folds what does not fit, in order, after unfolding everything. */
  fit(): void;
}

const changesText = (count: number): string =>
  `${String(count)} unsaved ${count === 1 ? 'change' : 'changes'}`;

export function createTopBar<V extends string = ViewId>(
  container: HTMLElement,
  options: TopBarOptions<V>,
): TopBar<V> {
  const views = options.views ?? (VIEWS as unknown as readonly { id: V; title: string }[]);
  const findLabels = options.findLabels ?? (FIND_LABEL as Partial<Record<V, string>>);
  const countText =
    options.countText ??
    ((count: number) => `${String(count)} undeclared ${count === 1 ? 'mark' : 'marks'}`);
  let view = options.view;
  let changes = 0;
  let gaps = 0;
  let findOpen = false;
  let origin: string | undefined;
  const folded = new Set<Fold>();

  const group = (name: string): HTMLElement => {
    const created = el('div', 'group');
    created.dataset['group'] = name;
    return created;
  };

  // Back to document, when the style editor was opened from a document editor.
  const backGroup = group('back');
  const back = el('button', 'back', '← Back to document');
  back.type = 'button';
  back.addEventListener('click', () => {
    options.onBack?.();
  });
  backGroup.append(back);

  // The views, as tabs, or as a list while folded.
  const tabs = group('views');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Views');
  const tabButtons = views.map(({ id, title }) => {
    const tab = el('button', 'view', title);
    tab.type = 'button';
    tab.setAttribute('role', 'tab');
    tab.addEventListener('click', () => {
      choose(id);
    });
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const at = views.findIndex((each) => each.id === id);
      const next = views[(at + (event.key === 'ArrowRight' ? 1 : views.length - 1)) % views.length];
      if (next === undefined) return;
      choose(next.id);
      tabButtons.find((button) => button.dataset['view'] === next.id)?.focus();
    });
    tab.dataset['view'] = id;
    return tab;
  });
  tabs.append(...tabButtons);
  const viewList = group('view-list');
  const select = el('select');
  select.setAttribute('aria-label', 'View');
  select.append(...views.map(({ id, title }) => option(id, title)));
  select.addEventListener('change', () => {
    choose(select.value as V);
  });
  viewList.append(select);

  const spacer = el('div', 'spacer');

  // Find, as a field, or as a button that opens it while folded.
  const findGroup = group('find');
  const find = el('input');
  find.type = 'search';
  find.addEventListener('input', () => {
    options.onFind(find.value);
  });
  find.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    find.value = '';
    options.onFind('');
  });
  find.addEventListener('blur', () => {
    if (!findOpen || find.value !== '') return;
    findOpen = false;
    fit();
  });
  const findButton = el('button', 'find-button', 'Find');
  findButton.type = 'button';
  findButton.addEventListener('click', () => {
    findOpen = true;
    show();
    find.focus();
  });
  findGroup.append(find, findButton);

  // The unsaved changes, and Diff, which folds into More.
  const changesGroup = group('changes');
  const status = el('span', 'unsaved');
  status.setAttribute('role', 'status');
  const diff = el('button', undefined, 'Diff');
  diff.type = 'button';
  diff.title = 'Compare with the saved file';
  diff.addEventListener('click', options.onDiff);
  changesGroup.append(status, diff);

  // The count of undeclared marks, which opens the marks grid with Only gaps.
  const gapsGroup = group('gaps');
  const gapsButton = el('button', 'gaps');
  gapsButton.type = 'button';
  gapsButton.title =
    options.countTitle ?? 'Show the marks that no style of a chain declares or leaves off';
  gapsButton.addEventListener('click', () => {
    options.onGaps?.();
  });
  gapsGroup.append(gapsButton);

  const more = createMenuButton('⋯', 'More actions', () => [
    { entries: [{ label: 'Diff', title: 'Compare with the saved file', run: options.onDiff }] },
  ]);
  const moreGroup = group('more');
  moreGroup.append(more.button);

  container.append(
    backGroup,
    tabs,
    viewList,
    spacer,
    findGroup,
    gapsGroup,
    changesGroup,
    moreGroup,
    ...(options.end ?? []).map(({ name, element }) => {
      const made = group(name);
      made.append(element);
      return made;
    }),
  );

  function choose(id: V): void {
    if (id === view) return;
    view = id;
    show();
    options.onView(id);
    fit();
  }

  /** Shows each part as the view, the changes and the folding say. */
  function show(): void {
    for (const tab of tabButtons) {
      const selected = tab.dataset['view'] === view;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    select.value = view;
    backGroup.hidden = origin === undefined;
    back.title = origin === undefined ? '' : `Return to ${origin}`;
    tabs.hidden = folded.has('views');
    viewList.hidden = !folded.has('views');

    const label = findLabels[view];
    findGroup.hidden = label === undefined;
    find.placeholder = label ?? '';
    find.setAttribute('aria-label', label ?? 'Find');
    findButton.title = label ?? 'Find';
    const findFolded = folded.has('find') && !findOpen && find.value === '';
    find.hidden = findFolded;
    findButton.hidden = !findFolded;

    gapsGroup.hidden = gaps === 0;
    gapsButton.textContent = countText(gaps);

    status.textContent = changes === 0 ? '' : changesText(changes);
    changesGroup.hidden = changes === 0;
    diff.hidden = folded.has('diff');
    moreGroup.hidden = !(folded.has('diff') && changes > 0);
  }

  const overflows = (): boolean => container.scrollWidth > container.clientWidth;

  function fit(): void {
    folded.clear();
    show();
    for (const step of FOLD_ORDER) {
      if (!overflows()) break;
      folded.add(step);
      show();
    }
  }

  show();
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      fit();
    }).observe(container);
  }

  return {
    setView(id) {
      view = id;
      show();
      fit();
    },
    setChanges(count) {
      if (count === changes) return;
      changes = count;
      fit();
    },
    setOrigin(document) {
      if (document === origin) return;
      origin = document;
      fit();
    },
    setCountPressed(pressed) {
      gapsButton.setAttribute('aria-pressed', String(pressed));
    },
    setGaps(count) {
      if (count === gaps) return;
      gaps = count;
      fit();
    },
    fit,
  };
}
