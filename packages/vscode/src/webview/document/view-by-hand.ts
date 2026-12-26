import { recordField, viewColumns, type ViewDefinition } from '@stanza/core';
import { COLUMN_MENU_CLASS, VIEW_SAVE_CLASS, type ViewByHand } from '@stanza/editor';
import { readViewBlock, writeViewBlock } from '@stanza/format';
import type { DataSetView } from '../../shared/protocol.js';
import { nextSort, type FilterPanel } from '../shared/column-heads.js';
import { el } from '../shared/dom.js';
import { chosenValues, filterValues, withFilter } from './view-form.js';

/**
 * Sorting and filtering a view on the page by hand (ADR 0195): the headings of its columns sort
 * it, the button of a choice or a checkbox filters it, and a line under the table says that only
 * the page shows it so, with Save to document and Reset.
 */
export interface ViewByHandHost {
  /** The catalogued sets of the project, by name. */
  readonly sets: () => ReadonlyMap<string, DataSetView>;
  readonly panel: FilterPanel;
  /** Says how a view is shown now, to a screen reader alone. */
  readonly heard: (text: string) => void;
  /** Gives the focus back to the editor. */
  readonly back: () => void;
}

/** How a view is sorted and filtered, in words: "Sorted by Status, then Title (descending)." */
function arrangementText(view: ViewDefinition, set: DataSetView): string {
  const label = (name: string): string => recordField(set.type, name)?.label ?? name;
  const sorted = view.sort.map(
    ({ field, descending }) => `${label(field)}${descending ? ' (descending)' : ''}`,
  );
  const filtered = view.filter.map(
    (each) => `${label(each.field)}: ${chosenValues(each).join(', ')}`,
  );
  return [
    sorted.length > 0 ? `Sorted by ${sorted.join(', then ')}.` : 'Not sorted.',
    ...(filtered.length > 0 ? [`Filtered by ${filtered.join('; ')}.`] : []),
  ].join(' ');
}

/** What differs from the document, in words. */
function hereOnly(sorted: boolean, filtered: boolean): string {
  if (sorted && filtered) {
    return 'Sorted and filtered here only; the document keeps its own order and rows.';
  }
  return sorted
    ? 'Sorted here only; the document keeps its own order.'
    : 'Filtered here only; the document keeps its own rows.';
}

/** Puts the controls in the headings of a view, and gives the line under it when it needs one. */
export function viewByHand(on: ViewByHand, host: ViewByHandHost): HTMLElement | undefined {
  if (on.drawn.layout !== 'grid' || on.drawn.header.length === 0) return undefined;
  const { view } = readViewBlock(on.shown);
  const saved = readViewBlock(on.saved).view;
  const set = view === undefined ? undefined : host.sets().get(view.data);
  if (view === undefined || saved === undefined || set === undefined) return undefined;
  const byHand = on.shown !== on.saved;

  const show = (next: Partial<ViewDefinition>): void => {
    const changed = { ...view, ...next };
    const text = writeViewBlock(changed);
    // Back at what the document has, whatever way its YAML is written.
    on.show(text === writeViewBlock(saved) ? on.saved : text);
    host.heard(arrangementText(changed, set));
  };

  const fields = viewColumns(view, set.type);
  const cells = [...on.table.querySelectorAll('th')];
  // The first column of merged cells is the group, which has no controls (ADR 0184).
  const heads = cells.slice(cells.length - fields.length);
  for (const [index, cell] of heads.entries()) {
    const name = fields[index];
    if (name === undefined) continue;
    const label = cell.textContent;
    const heading = cell.querySelector('p') ?? cell;
    heading.classList.add('stanza-view-sort');
    heading.setAttribute('role', 'button');
    heading.title = `Sort by ${label}, on the page only. Shift and a click adds it to the sorting.`;
    // Before the editor takes the click as one in its text.
    heading.addEventListener('mousedown', (event) => {
      if (event.button === 0) event.preventDefault();
    });
    heading.addEventListener('click', (event) => {
      show({ sort: nextSort(view.sort, name, event.shiftKey) });
    });
    const at = view.sort.findIndex((each) => each.field === name);
    const sort = view.sort[at];
    if (byHand && sort !== undefined) {
      if (at === 0) cell.setAttribute('aria-sort', sort.descending ? 'descending' : 'ascending');
      const mark = el('span', 'stanza-view-mark', sort.descending ? '↓' : '↑');
      if (view.sort.length > 1) mark.append(` ${String(at + 1)}`);
      heading.append(mark);
    }

    const field = recordField(set.type, name);
    const values = field === undefined ? undefined : filterValues(field);
    if (field === undefined || values === undefined) continue;
    const now = view.filter.find((each) => each.field === name);
    const chosen = now === undefined ? [] : chosenValues(now);
    const filter = el('button', COLUMN_MENU_CLASS, '▾');
    filter.type = 'button';
    filter.title = `Filter ${label}${chosen.length > 0 ? `: ${chosen.join(', ')}` : ''}`;
    filter.setAttribute('aria-label', filter.title);
    filter.setAttribute('aria-haspopup', 'dialog');
    filter.classList.toggle('on', byHand && chosen.length > 0);
    filter.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
    filter.addEventListener('click', () => {
      // The view is drawn again at each change, so the panel goes on from what it wrote last.
      let current = view;
      host.panel.open({
        anchor: filter,
        label,
        options: values.map((value) => {
          const count = set.records.filter((record) => record.values[name] === value).length;
          return { value, text: `${value} (${String(count)})` };
        }),
        now: chosen.length > 0 ? { values: chosen } : undefined,
        change: (choice) => {
          const kept = choice !== undefined && 'values' in choice ? choice.values : [];
          current = { ...current, filter: withFilter(current, name, kept) };
          show(current);
        },
        back: host.back,
      });
    });
    cell.append(filter);
  }
  if (!byHand) return undefined;

  const line = el('div', 'stanza-view-by-hand');
  line.contentEditable = 'false';
  const same = (key: 'sort' | 'filter'): boolean =>
    writeViewBlock({ ...saved, [key]: view[key] }) === writeViewBlock(saved);
  const button = (text: string, title: string, run: () => void): HTMLButtonElement => {
    const made = el('button', undefined, text);
    made.type = 'button';
    made.title = title;
    made.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
    made.addEventListener('click', run);
    return made;
  };
  const save = button(
    'Save to document',
    'Write this order and filter to the document, for everyone who reads it',
    () => {
      on.save();
      host.back();
      host.heard('Saved to the document.');
    },
  );
  save.classList.add(VIEW_SAVE_CLASS);
  save.disabled = !on.editable;
  line.append(
    el('span', undefined, hereOnly(!same('sort'), !same('filter'))),
    save,
    button('Reset', 'Show the order and the rows that the document has', () => {
      on.show(on.saved);
      host.back();
      host.heard('Shown as the document has it.');
    }),
  );
  return line;
}
