import { isGroupType, type ViewDefinition, type ViewFilter, type ViewSort } from '@stanza/core';
import { readViewBlock, writeViewBlock } from '@stanza/format';
import type { DataSetView, RecordFieldView } from '../../shared/protocol.js';
import { el, option } from '../shared/dom.js';

/**
 * A view in the inspector (ADR 0111): its set, its layout, the fields it shows and their order,
 * its filter, its groups and its sort, as a form with the fields and values of the record type to choose from.
 * Each change writes the view's YAML again, in its fixed form, as one step that can be undone.
 * What the form cannot say, such as a comment in the YAML, is not kept.
 */

export interface ViewFormHost {
  /** The catalogued sets of the project, by name. */
  readonly sets: ReadonlyMap<string, DataSetView>;
  /** Writes the view's YAML again. */
  readonly change: (text: string) => void;
  /** Unlocks the view to change the data it shows, or locks it (ADR 0191). */
  readonly lock?:
    | {
        readonly unlocked: boolean;
        readonly title: string;
        /** Set while it cannot be unlocked; the title says why. */
        readonly off: boolean;
        readonly toggle: () => void;
      }
    | undefined;
}

function field(term: string, control: HTMLElement): HTMLElement {
  const label = el('label', 'inspector-field');
  label.append(el('span', 'term', term), control);
  return label;
}

function check(text: string, checked: boolean, toggle: (on: boolean) => void): HTMLElement {
  const box = el('input');
  box.type = 'checkbox';
  box.checked = checked;
  box.addEventListener('change', () => {
    toggle(box.checked);
  });
  const label = el('label', 'inspector-check');
  label.append(box, ` ${text}`);
  return label;
}

function button(text: string, title: string, run: () => void): HTMLButtonElement {
  const made = el('button', undefined, text);
  made.type = 'button';
  made.title = title;
  made.addEventListener('click', run);
  return made;
}

/** The view with no record named, for a grid or a key-value view that takes the one left. */
function withoutKey(view: ViewDefinition): ViewDefinition {
  return {
    data: view.data,
    layout: view.layout,
    ...(view.fields !== undefined ? { fields: view.fields } : {}),
    filter: view.filter,
    ...(view.group !== undefined && view.layout === 'grid' ? { group: view.group } : {}),
    sort: view.sort,
    ...(view.written !== undefined ? { written: view.written } : {}),
  };
}

/** The values a filter can choose from: those of a choice, or yes and no. */
export function filterValues(found: RecordFieldView): readonly string[] | undefined {
  if (found.type.kind === 'choice') return found.type.values;
  return found.type.kind === 'yes-no' ? ['yes', 'no'] : undefined;
}

/** The values a filter keeps; one of yes and no may be written with YAML's true and false. */
export const chosenValues = (filter: ViewFilter): readonly string[] =>
  filter.values.map((value) => (value === true ? 'yes' : value === false ? 'no' : value));

/** The filter of a view with these values for a field, in place of those it had; none is no filter. */
export function withFilter(
  view: ViewDefinition,
  field: string,
  values: readonly string[],
): readonly ViewFilter[] {
  const others = view.filter.filter((filter) => filter.field !== field);
  return values.length === 0 ? others : [...others, { field, values }];
}

/** The field a view groups its rows by, and how it shows the groups (ADR 0184). */
function groupFields(
  view: ViewDefinition,
  set: DataSetView,
  write: (text: string) => void,
): HTMLElement[] {
  const { group, ...ungrouped } = view;
  const by = el('select');
  by.append(option('', 'No groups'));
  const fields = set.type.fields.filter((each) => isGroupType(each.type));
  if (group !== undefined && !fields.some((each) => each.name === group.field)) {
    by.append(option(group.field, `${group.field} (cannot be grouped by)`));
  }
  for (const each of fields) by.append(option(each.name, each.label));
  by.value = group?.field ?? '';
  const way = el('select');
  way.append(option('up', 'ascending'), option('down', 'descending'));
  way.value = group?.descending === true ? 'down' : 'up';
  way.setAttribute('aria-label', 'Order of the groups');
  const as = el('select');
  as.append(option('rows', 'Rows'), option('cells', 'Merged cells'));
  as.value = group?.as ?? 'rows';
  const change = (): void => {
    write(
      writeViewBlock(
        by.value === ''
          ? ungrouped
          : {
              ...ungrouped,
              group: {
                field: by.value,
                descending: way.value === 'down',
                as: as.value === 'cells' ? 'cells' : 'rows',
              },
            },
      ),
    );
  };
  for (const each of [by, way, as]) each.addEventListener('change', change);
  const line = el('div', 'inspector-view-field');
  line.append(by);
  if (group === undefined) return [field('Group by', line)];
  line.append(way);
  const shown = field('Show groups as', as);
  if (group.as !== 'cells') return [field('Group by', line), shown];
  return [
    field('Group by', line),
    shown,
    el(
      'p',
      'muted',
      'Merged cells suit short groups: in a group that goes on over a page, the next page does not show its name.',
    ),
  ];
}

/** The parts of the form for a view, or a note when its YAML cannot be read. */
export function viewForm(text: string, host: ViewFormHost): HTMLElement[] {
  const read = readViewBlock(text);
  const view = read.view;
  if (view === undefined) {
    return [
      el(
        'p',
        'muted',
        `The YAML of this view cannot be read, so it is not shown as a form: ${read.diagnostics
          .map((d) => d.message)
          .join(' ')}`,
      ),
    ];
  }
  const change = (next: Partial<ViewDefinition>): void => {
    host.change(writeViewBlock({ ...view, ...next }));
  };
  const parts: HTMLElement[] = [];
  const { lock } = host;
  if (lock !== undefined) {
    const line = el('div', 'inspector-actions');
    const toggle = button(lock.unlocked ? 'Lock' : 'Unlock', lock.title, lock.toggle);
    if (lock.off) toggle.setAttribute('aria-disabled', 'true');
    line.append(toggle);
    parts.push(line);
  }

  const setSelect = el('select');
  const names = [...host.sets.keys()];
  if (!host.sets.has(view.data))
    setSelect.append(option(view.data, `${view.data} (not in the project)`));
  for (const name of names) setSelect.append(option(name, name));
  setSelect.value = view.data;
  setSelect.addEventListener('change', () => {
    // Another set has other fields: what named the old ones starts again.
    host.change(
      writeViewBlock({
        data: setSelect.value,
        layout: view.layout,
        filter: [],
        sort: [],
        ...(view.written !== undefined ? { written: view.written } : {}),
      }),
    );
  });
  parts.push(field('Table of', setSelect));

  const layout = el('select');
  layout.append(option('grid', 'Grid: a row each'), option('key-value', 'Key-value: one row'));
  layout.value = view.layout;
  layout.addEventListener('change', () => {
    const next = layout.value === 'key-value' ? 'key-value' : 'grid';
    const { group, ...rest } = withoutKey(view);
    // One record has no groups (ADR 0184).
    const kept = next === 'grid' && group !== undefined ? { group } : {};
    host.change(writeViewBlock({ ...rest, ...kept, layout: next }));
  });
  parts.push(field('Layout', layout));

  const set = host.sets.get(view.data);
  if (set === undefined) {
    parts.push(el('p', 'muted', 'Choose what the table shows to choose its columns.'));
    return parts;
  }
  const own = set.type.fields.filter((each) => each.builtIn !== true).map((each) => each.name);
  const shown = view.fields ?? own;

  // The fields shown, in their order, then the others to add.
  const fields = el('div', 'inspector-view-fields');
  for (const [index, name] of shown.entries()) {
    const found = set.type.fields.find((each) => each.name === name);
    const line = el('div', 'inspector-view-field');
    line.append(
      check(found?.label ?? name, true, () => {
        change({ fields: shown.filter((each) => each !== name) });
      }),
    );
    if (index > 0) {
      line.append(
        button('↑', `Show ${name} one column earlier`, () => {
          const order = [...shown];
          order.splice(index - 1, 2, name, order[index - 1] ?? name);
          change({ fields: order });
        }),
      );
    }
    fields.append(line);
  }
  for (const each of set.type.fields) {
    if (shown.includes(each.name)) continue;
    fields.append(
      check(`${each.label}${each.builtIn === true ? ' (of the document)' : ''}`, false, () => {
        change({ fields: [...shown, each.name] });
      }),
    );
  }
  parts.push(field('Columns', fields));

  // A filter on each choice or yes-no field: the values ticked are kept.
  const filters = el('div', 'inspector-view-filter');
  for (const each of set.type.fields) {
    const values = filterValues(each);
    if (values === undefined) continue;
    const current = view.filter.find((filter) => filter.field === each.name);
    const chosen = new Set(current === undefined ? [] : chosenValues(current));
    const group = el('fieldset', 'inspector-view-values');
    group.append(el('legend', undefined, each.label));
    for (const value of values) {
      group.append(
        check(value, chosen.has(value), (on) => {
          const next = new Set(chosen);
          if (on) next.add(value);
          else next.delete(value);
          const kept = values.filter((v) => next.has(v));
          change({ filter: withFilter(view, each.name, kept) });
        }),
      );
    }
    filters.append(group);
  }
  if (filters.childElementCount > 0) parts.push(field('Filter: show the rows with', filters));

  if (view.layout === 'grid') parts.push(...groupFields(view, set, host.change));

  // The sort: fields in order, each either way round.
  const sorts = el('div', 'inspector-view-sort');
  const setSort = (sort: ViewSort[]): void => {
    change({ sort });
  };
  for (const [index, sort] of view.sort.entries()) {
    const line = el('div', 'inspector-view-field');
    const name = el('select');
    for (const each of set.type.fields) name.append(option(each.name, each.label));
    name.value = sort.field;
    const way = el('select');
    way.append(option('up', 'ascending'), option('down', 'descending'));
    way.value = sort.descending ? 'down' : 'up';
    const replace = (): void => {
      const next = [...view.sort];
      next[index] = { field: name.value, descending: way.value === 'down' };
      setSort(next);
    };
    name.addEventListener('change', replace);
    way.addEventListener('change', replace);
    line.append(
      name,
      way,
      button('Remove', `Do not sort by ${sort.field}`, () => {
        setSort(view.sort.filter((_, at) => at !== index));
      }),
    );
    sorts.append(line);
  }
  const unsorted = set.type.fields.find((each) => !view.sort.some((s) => s.field === each.name));
  if (unsorted !== undefined) {
    sorts.append(
      button('Add sort', 'Sort by another column, after those above', () => {
        setSort([...view.sort, { field: unsorted.name, descending: false }]);
      }),
    );
  }
  parts.push(field('Sort', sorts));

  if (view.layout === 'key-value') {
    const key = el('select');
    key.append(option('', 'The one row the filter leaves'));
    for (const record of set.records) {
      if (record.key !== undefined) key.append(option(record.key, record.key));
    }
    key.value = view.key ?? '';
    key.addEventListener('change', () => {
      const rest = withoutKey(view);
      host.change(writeViewBlock(key.value === '' ? rest : { ...rest, key: key.value }));
    });
    parts.push(field('Row with ID', key));
  }
  return parts;
}
