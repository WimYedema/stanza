import { el } from './dom.js';

/**
 * Sorting and filtering by hand from the headings of a table (B-465): the sort that a click on a
 * heading gives, the two buttons of a heading, and the panel in which a filter is chosen.
 */

/** A field that rows are sorted by, as a view writes it (ADR 0111). */
export interface ColumnSort {
  readonly field: string;
  /** True for the other way round. */
  readonly descending: boolean;
}

/**
 * The sort after a click on the heading of a field: ascending, then descending, then not at all.
 * With `add`, for Shift and a click, the other fields stay and the field comes after them.
 */
export function nextSort(
  sort: readonly ColumnSort[],
  field: string,
  add: boolean,
): readonly ColumnSort[] {
  const now = sort.find((each) => each.field === field);
  if (!add) {
    if (now === undefined || sort.length > 1) return [{ field, descending: false }];
    return now.descending ? [] : [{ field, descending: true }];
  }
  if (now === undefined) return [...sort, { field, descending: false }];
  if (now.descending) return sort.filter((each) => each !== now);
  return sort.map((each) => (each === now ? { field, descending: true } : each));
}

/** What the heading of a column offers, and what is on now. */
export interface ColumnHead {
  readonly field: string;
  readonly label: string;
  readonly sort: readonly ColumnSort[];
  /** Sorts by the field; `add` for Shift and a click. */
  readonly sortBy: (add: boolean) => void;
  /** What the filter keeps, in words, when the column has one on. */
  readonly filtered?: string;
  /** Opens the filter of the column at its button. */
  readonly openFilter: (anchor: HTMLElement) => void;
}

/**
 * Fills the heading cell of a column: its label, which sorts, and the button of its filter. Each
 * has a `data-control`, so that the focus can go back to it when the table is drawn again.
 */
export function fillHead(cell: HTMLElement, head: ColumnHead): void {
  const { field, label, sort } = head;
  const at = sort.findIndex((each) => each.field === field);
  const now = sort[at];
  const way = now?.descending === true ? 'descending' : 'ascending';
  const place = sort.length > 1 ? ` ${String(at + 1)}` : '';

  const sorting = el('button', 'head-sort', label);
  sorting.type = 'button';
  sorting.dataset['control'] = `sort:${field}`;
  sorting.title = `Sort by ${label}. Shift and a click adds it to the sorting.`;
  if (now !== undefined) {
    const mark = el('span', 'head-mark', `${now.descending ? '↓' : '↑'}${place}`);
    mark.setAttribute('aria-hidden', 'true');
    sorting.append(mark);
    // `aria-sort` may be on one heading only, so the others say it in their name.
    if (at === 0) cell.setAttribute('aria-sort', way);
    if (sort.length > 1) sorting.setAttribute('aria-label', `${label}, sorted ${way}${place}`);
  }
  sorting.addEventListener('click', (event) => {
    head.sortBy(event.shiftKey);
  });

  const filter = el('button', 'head-filter', '▾');
  filter.type = 'button';
  filter.dataset['control'] = `filter:${field}`;
  filter.title =
    head.filtered === undefined ? `Filter ${label}` : `Filter ${label}: ${head.filtered}`;
  filter.setAttribute('aria-label', filter.title);
  filter.setAttribute('aria-haspopup', 'dialog');
  filter.classList.toggle('on', head.filtered !== undefined);
  filter.addEventListener('click', () => {
    head.openFilter(filter);
  });
  const line = el('span', 'head-line');
  line.append(sorting, filter);
  cell.append(line);
}

/** What a filter keeps: rows with one of these values, or rows whose text has this in it. */
export type FilterChoice =
  { readonly values: readonly string[] } | { readonly contains: string } | undefined;

export interface FilterRequest {
  readonly anchor: HTMLElement;
  /** The label of the column. */
  readonly label: string;
  /** The values to choose from, with their words; a text to search for when left out. */
  readonly options?: readonly { readonly value: string; readonly text: string }[];
  readonly now: FilterChoice;
  /** Called at each change, so that the table shows it while the panel is open. */
  readonly change: (choice: FilterChoice) => void;
  /** Called when the panel closes by a key or its button, to give the focus back to the heading. */
  readonly back: () => void;
}

export interface FilterPanel {
  readonly open: (request: FilterRequest) => void;
  readonly close: () => void;
}

/** The panel of a filter, one for the page: over the table, at the heading that opened it. */
export function createFilterPanel(): FilterPanel {
  const panel = el('div', 'filter-panel');
  panel.setAttribute('role', 'dialog');
  panel.hidden = true;
  let request: FilterRequest | undefined;

  const close = (): void => {
    panel.hidden = true;
    panel.replaceChildren();
    request = undefined;
  };
  const leave = (): void => {
    const back = request?.back;
    close();
    back?.();
  };

  function controls(of: FilterRequest): HTMLElement[] {
    if (of.options === undefined) {
      const input = el('input');
      input.type = 'search';
      input.value = of.now !== undefined && 'contains' in of.now ? of.now.contains : '';
      input.addEventListener('input', () => {
        const contains = input.value.trim();
        of.change(contains === '' ? undefined : { contains });
      });
      const label = el('label', 'filter-text');
      label.append(el('span', undefined, 'Contains'), input);
      return [label];
    }
    const chosen = new Set(of.now !== undefined && 'values' in of.now ? of.now.values : []);
    return of.options.map(({ value, text }) => {
      const box = el('input');
      box.type = 'checkbox';
      box.checked = chosen.has(value);
      box.addEventListener('change', () => {
        if (box.checked) chosen.add(value);
        else chosen.delete(value);
        const values = (of.options ?? []).map((each) => each.value).filter((v) => chosen.has(v));
        of.change(values.length === 0 ? undefined : { values });
      });
      const label = el('label', 'filter-value');
      label.append(box, el('span', undefined, text));
      return label;
    });
  }

  panel.addEventListener('keydown', (event) => {
    const done = event.key === 'Enter' && event.target instanceof HTMLInputElement;
    if (event.key !== 'Escape' && !done) return;
    event.preventDefault();
    event.stopPropagation();
    leave();
  });
  document.addEventListener('mousedown', (event) => {
    if (!panel.hidden && !panel.contains(event.target as Node | null)) close();
  });
  panel.addEventListener('focusout', (event) => {
    // Tab out of the panel closes it; a redraw or another window takes the focus to nothing.
    if (event.relatedTarget instanceof Node && !panel.contains(event.relatedTarget)) close();
  });

  return {
    close,
    open: (next) => {
      close();
      request = next;
      panel.setAttribute('aria-label', `Filter ${next.label}`);
      const clear = el('button', undefined, 'Clear filter');
      clear.type = 'button';
      clear.addEventListener('click', () => {
        next.change(undefined);
        leave();
      });
      panel.append(
        el(
          'p',
          'filter-title',
          next.options === undefined ? `Filter ${next.label}` : `Show ${next.label}`,
        ),
        ...controls(next),
        clear,
      );
      if (panel.parentElement === null) document.body.append(panel);
      panel.hidden = false;
      const box = next.anchor.getBoundingClientRect();
      const left = Math.min(box.left, window.innerWidth - panel.offsetWidth - 4);
      const top = Math.min(box.bottom + 2, window.innerHeight - panel.offsetHeight - 4);
      panel.style.left = `${String(Math.round(Math.max(4, left)))}px`;
      panel.style.top = `${String(Math.round(Math.max(4, top)))}px`;
      panel.querySelector('input')?.focus();
    },
  };
}
