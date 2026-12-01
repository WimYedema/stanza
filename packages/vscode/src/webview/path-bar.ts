import type { PathLevel } from '@stanza/editor';

/**
 * The path bar (ADR 0105): the path of the selection under the top bar, one button per level, from
 * the document down to the mark at the cursor. Choosing a level outlines that node on the page.
 * The level that has the focus here is outlined on the page as well, so that moving through the
 * levels shows each one; typing in the text outlines nothing. When the bar is too narrow, the levels at the start fold into `…`, which lists them as a menu.
 *
 * The bar is one tab stop: the arrows move between the levels, Enter or Space chooses one, and
 * Escape goes back to the text. `Ctrl+Shift+.` (`Cmd+Shift+.`) brings the focus here, as for the
 * breadcrumbs of VS Code.
 */

/** What the bar needs of the editor. */
export interface PathSource {
  getSelectionPath(): readonly PathLevel[];
  choosePathLevel(level: PathLevel): void;
  /** Outlines a level while it has the focus here, before it is chosen; undefined stops. */
  previewPathLevel(level: PathLevel | undefined): void;
  focus(): void;
}

export interface PathBar {
  /** Draws the path now, or empties the bar where there is no editor. */
  refresh(): void;
  /** Draws after a short pause, for the changes that come with every move of the cursor. */
  schedule(): void;
  /** Moves the focus to the bar, on the chosen level. */
  focus(): void;
}

const DRAW_DELAY_MS = 80;
/** The levels at the end that never fold: the block and the one above it. */
const KEEP = 2;

/**
 * How many levels at the start fold into `…` so that the rest fits: none when all fit, and never
 * the last `keep`. A width includes the separator before the level.
 */
export function foldCount(
  widths: readonly number[],
  available: number,
  ellipsis: number,
  keep = KEEP,
): number {
  const total = widths.reduce((sum, width) => sum + width, 0);
  if (total <= available) return 0;
  const most = Math.max(0, widths.length - keep);
  let rest = total;
  for (let folded = 1; folded <= most; folded += 1) {
    rest -= widths[folded - 1] ?? 0;
    if (ellipsis + rest <= available) return folded;
  }
  return most;
}

/** Whether a key event is the key that brings the focus to the path bar. */
export const isPathBarKey = (event: KeyboardEvent): boolean =>
  (event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey && event.code === 'Period';

const signature = (levels: readonly PathLevel[]): string =>
  JSON.stringify(levels.map((level) => [level.kind, level.label, level.pos, level.chosen]));

export function createPathBar(root: HTMLElement, editor: () => PathSource | undefined): PathBar {
  root.setAttribute('aria-label', 'Selection path');
  let levels: readonly PathLevel[] = [];
  let drawn: string | undefined;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  let folded = 0;
  const items: HTMLElement[] = [];
  const buttons: HTMLButtonElement[] = [];

  const more = document.createElement('span');
  more.className = 'path-more';
  const moreButton = document.createElement('button');
  moreButton.type = 'button';
  moreButton.className = 'crumb';
  moreButton.textContent = '…';
  moreButton.setAttribute('aria-label', 'Show the levels above');
  moreButton.setAttribute('aria-haspopup', 'menu');
  moreButton.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('div');
  menu.className = 'path-menu';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  more.append(moreButton, menu);

  /** The buttons that can take the focus now, in order. */
  const reachable = (): HTMLButtonElement[] => [
    ...(folded > 0 ? [moreButton] : []),
    ...buttons.slice(folded),
  ];

  function rove(target: HTMLButtonElement | undefined): void {
    for (const button of [moreButton, ...buttons]) button.tabIndex = button === target ? 0 : -1;
  }

  const chosenButton = (): HTMLButtonElement | undefined => {
    const index = levels.findIndex((level) => level.chosen);
    const button = index < 0 ? undefined : buttons[index];
    return button !== undefined && index >= folded ? button : reachable().at(-1);
  };

  function closeMenu(): void {
    menu.hidden = true;
    moreButton.setAttribute('aria-expanded', 'false');
  }

  function choose(index: number): void {
    const level = levels[index];
    const source = editor();
    if (level === undefined || source === undefined) return;
    const hadFocus = root.contains(document.activeElement);
    closeMenu();
    source.choosePathLevel(level);
    draw();
    if (hadFocus) chosenButton()?.focus();
  }

  function openMenu(): void {
    menu.replaceChildren(
      ...levels.slice(0, folded).map((level, index) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.setAttribute('role', 'menuitem');
        item.dataset['level'] = String(index);
        item.textContent = level.label;
        item.addEventListener('click', () => {
          choose(index);
        });
        return item;
      }),
    );
    menu.hidden = false;
    moreButton.setAttribute('aria-expanded', 'true');
    menu.querySelector<HTMLButtonElement>('button')?.focus();
  }

  moreButton.addEventListener('click', () => {
    if (menu.hidden) openMenu();
    else closeMenu();
  });

  /** Folds the levels at the start that do not fit. */
  function fold(): void {
    folded = 0;
    more.hidden = true;
    for (const item of items) item.hidden = false;
    const available = root.clientWidth;
    if (available === 0) return;
    const widths = items.map((item) => item.getBoundingClientRect().width);
    more.hidden = false;
    const ellipsis = more.getBoundingClientRect().width;
    folded = foldCount(widths, available, ellipsis);
    more.hidden = folded === 0;
    items.forEach((item, index) => {
      item.hidden = index < folded;
    });
  }

  function draw(): void {
    clearTimeout(waiting);
    waiting = undefined;
    const source = editor();
    levels = source === undefined ? [] : source.getSelectionPath();
    const key = signature(levels);
    if (key === drawn) return;
    drawn = key;
    const hadFocus = root.contains(document.activeElement);
    items.length = 0;
    buttons.length = 0;
    levels.forEach((level, index) => {
      const item = document.createElement('span');
      item.className = 'path-level';
      if (index > 0) {
        const separator = document.createElement('span');
        separator.className = 'path-separator';
        separator.setAttribute('aria-hidden', 'true');
        separator.textContent = '›';
        item.append(separator);
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'crumb';
      button.dataset['kind'] = level.kind;
      button.dataset['level'] = String(index);
      button.textContent = level.label;
      if (level.chosen) button.setAttribute('aria-current', 'true');
      button.addEventListener('click', () => {
        choose(index);
      });
      item.append(button);
      items.push(item);
      buttons.push(button);
    });
    closeMenu();
    root.replaceChildren(more, ...items);
    fold();
    rove(chosenButton());
    if (hadFocus) chosenButton()?.focus();
  }

  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!menu.hidden) {
        closeMenu();
        moreButton.focus();
        return;
      }
      editor()?.focus();
      return;
    }
    if (!menu.hidden && menu.contains(event.target as Node)) {
      const entries = [...menu.querySelectorAll<HTMLButtonElement>('button')];
      const at = entries.indexOf(event.target as HTMLButtonElement);
      const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
      if (step !== 0) {
        event.preventDefault();
        entries[(at + step + entries.length) % entries.length]?.focus();
      }
      return;
    }
    const order = reachable();
    const at = order.indexOf(event.target as HTMLButtonElement);
    if (at < 0) return;
    const next =
      event.key === 'ArrowLeft'
        ? order[Math.max(0, at - 1)]
        : event.key === 'ArrowRight'
          ? order[Math.min(order.length - 1, at + 1)]
          : event.key === 'Home'
            ? order[0]
            : event.key === 'End'
              ? order.at(-1)
              : undefined;
    if (next === undefined) return;
    event.preventDefault();
    rove(next);
    next.focus();
  });

  /** The level of a button of the bar or of its menu, by its index in the path. */
  const levelOf = (target: EventTarget | null): PathLevel | undefined => {
    const index = target instanceof HTMLElement ? target.dataset['level'] : undefined;
    return index === undefined ? undefined : levels[Number(index)];
  };

  root.addEventListener('focusin', (event) => {
    const level = levelOf(event.target);
    if (level !== undefined) editor()?.previewPathLevel(level);
  });

  root.addEventListener('focusout', (event) => {
    if (!root.contains(event.relatedTarget as Node | null)) {
      closeMenu();
      rove(chosenButton());
      editor()?.previewPathLevel(undefined);
    }
  });

  if (typeof ResizeObserver !== 'undefined') {
    let width = 0;
    new ResizeObserver(() => {
      if (root.clientWidth === width) return;
      width = root.clientWidth;
      fold();
      rove(chosenButton());
    }).observe(root);
  }

  return {
    refresh: draw,
    schedule() {
      clearTimeout(waiting);
      waiting = setTimeout(draw, DRAW_DELAY_MS);
    },
    focus() {
      draw();
      const target = chosenButton();
      rove(target);
      target?.focus();
    },
  };
}
