import { defaultLabel, MAX_DECIMALS } from '@stanza/core';
import {
  RECORD_FIELD_KINDS,
  type CellStyleView,
  type FieldDraft,
  type FieldEffectView,
  type FieldSourceView,
  type FieldView,
  type RecordFieldType,
  type RecordTypeView,
  type SourcePlace,
  type ValueType,
} from '../../shared/data-protocol.js';
import { el, option } from '../shared/dom.js';
import { button, link } from './sets-view.js';

/**
 * The inspector of a field of a record type (ADR 0114): its name, label, type and whether it is
 * required, then what only its type has; where it is used; and, for a change that is not kept yet,
 * what it does to the records and views of the project, with Keep and Cancel. The change is a
 * draft until it is kept, so a field is never half changed.
 */

export interface FieldActions {
  /** A new draft of the field, or `null` to remove it. */
  readonly change: (draft: FieldDraft | null) => void;
  readonly keep: () => void;
  readonly cancel: () => void;
  readonly open: (source: SourcePlace) => void;
  readonly selectSet: (name: string) => void;
}

/** The field as it is, as a draft. */
export function draftOf(field: FieldView): FieldDraft {
  return {
    name: field.name,
    label: field.label,
    type: field.type,
    required: field.required,
    ...(field.styles !== undefined ? { styles: field.styles } : {}),
    ...(field.sequence !== undefined ? { sequence: field.sequence } : {}),
  };
}

/** True when the draft says the same as the field. */
export function sameDraft(field: FieldView, draft: FieldDraft | null): boolean {
  return draft !== null && JSON.stringify(draftOf(field)) === JSON.stringify(draft);
}

/**
 * Whether a draft changes the cell styles of the values and nothing else. That is a look: every
 * record fits as before, so there is nothing to show before it is kept (ADR 0114, B-544).
 */
export function onlyStylesDiffer(field: FieldView, draft: FieldDraft | null): boolean {
  if (draft === null || sameDraft(field, draft)) return false;
  const plain = (each: FieldDraft): string => JSON.stringify({ ...each, styles: undefined });
  return plain(draftOf(field)) === plain(draft);
}

/** The kinds of the list of types: the built-in ones, then a reference to each record type. */
const REFERENCE = 'reference:';

function kindValue(type: RecordFieldType | ValueType): string {
  return type.kind === 'reference' ? `${REFERENCE}${type.to}` : type.kind;
}

function typeSelect(
  current: RecordFieldType | ValueType,
  types: readonly string[],
  withList: boolean,
  label: string,
  choose: (value: string) => void,
): HTMLSelectElement {
  const select = el('select');
  select.setAttribute('aria-label', label);
  select.dataset['control'] = label;
  for (const kind of RECORD_FIELD_KINDS) {
    if (kind === 'reference' || (kind === 'list' && !withList)) continue;
    select.append(option(kind, kind));
  }
  for (const type of types) select.append(option(`${REFERENCE}${type}`, `reference to ${type}`));
  select.value = kindValue(current);
  select.addEventListener('change', () => {
    choose(select.value);
  });
  return select;
}

/** A value type of the kind chosen, keeping what the one before had that still applies. */
function valueTypeOf(value: string, before: ValueType): ValueType {
  if (value.startsWith(REFERENCE)) return { kind: 'reference', to: value.slice(REFERENCE.length) };
  switch (value) {
    case 'choice':
      return { kind: 'choice', values: before.kind === 'choice' ? before.values : [] };
    case 'date':
      return { kind: 'date', month: before.kind === 'date' && before.month };
    case 'number':
      return before.kind === 'number' ? before : { kind: 'number' };
    case 'rich-text':
    case 'yes-no':
      return { kind: value };
    default:
      return { kind: 'text' };
  }
}

function fieldTypeOf(value: string, before: RecordFieldType): RecordFieldType {
  const single = before.kind === 'list' ? before.of : before;
  // A list of numbers has no unit (ADR 0188).
  if (value === 'list') {
    return { kind: 'list', of: single.kind === 'number' ? { kind: 'number' } : single };
  }
  return valueTypeOf(value, single);
}

function input(label: string, value: string, placeholder: string, set: (text: string) => void) {
  const made = el('input');
  made.value = value;
  made.placeholder = placeholder;
  made.dataset['control'] = label;
  made.addEventListener('change', () => {
    set(made.value);
  });
  const wrap = el('label', undefined, label);
  wrap.append(made);
  return wrap;
}

function checkbox(label: string, checked: boolean, set: (value: boolean) => void): HTMLElement {
  const box = el('input');
  box.type = 'checkbox';
  box.checked = checked;
  box.dataset['control'] = label;
  box.addEventListener('change', () => {
    set(box.checked);
  });
  const wrap = el('label', 'check');
  wrap.append(box, label);
  return wrap;
}

/** Draws a value as its cell looks in the documents (ADR 0181). */
function drawnIn(element: HTMLElement, style: CellStyleView | undefined): void {
  element.style.backgroundColor = style?.background ?? '';
  // Without a color of its own the text would have the theme's, which need not show on the cell's.
  element.style.color = style?.color ?? (style?.background === undefined ? '' : '#000000');
  element.style.fontWeight = style?.bold === true ? 'bold' : '';
  element.style.fontStyle = style?.italic === true ? 'italic' : '';
}

/** The cell style of a value: none, or one of the stylesheet, or a name the stylesheet lacks. */
function cellStyleSelect(
  value: string,
  current: string | undefined,
  styles: readonly CellStyleView[],
  set: (style: string | undefined) => void,
): HTMLSelectElement {
  const select = el('select', 'cell-style');
  const label = `Cell style of ${value}`;
  select.setAttribute('aria-label', label);
  select.title = label;
  select.dataset['control'] = label;
  select.append(option('', '(no cell style)'));
  for (const style of styles) select.append(option(style.name, style.label));
  if (current !== undefined && !styles.some((style) => style.name === current)) {
    select.append(option(current, `${current} (not in the stylesheet)`));
  }
  select.value = current ?? '';
  select.addEventListener('change', () => {
    set(select.value === '' ? undefined : select.value);
  });
  return select;
}

/** What the values of a single choice need for their cell styles; a list of choices has none. */
interface ValueStyles {
  readonly all: readonly CellStyleView[];
  readonly current: Readonly<Record<string, string>>;
  readonly set: (value: string, style: string | undefined) => void;
}

/**
 * The values of a choice in their order, each with its records and its cell style, moved, removed
 * and added.
 */
function choiceValues(
  values: readonly string[],
  field: FieldView,
  set: (values: readonly string[]) => void,
  looks: ValueStyles | undefined,
): HTMLElement[] {
  const counts = new Map((field.counts ?? []).map((each) => [each.value, each.count]));
  const list = el('ul', 'choice-values');
  values.forEach((value, index) => {
    const item = el('li');
    const count = counts.get(value) ?? 0;
    const text = el('span', 'value', value);
    const style = looks === undefined ? undefined : styleOf(looks.current, value);
    if (looks !== undefined) {
      drawnIn(
        text,
        looks.all.find((each) => each.name === style),
      );
    }
    item.append(
      text,
      el('span', 'muted', `${String(count)} ${count === 1 ? 'record' : 'records'}`),
    );
    const moved = (to: number) => () => {
      const next = [...values];
      next.splice(index, 1);
      next.splice(to, 0, value);
      set(next);
    };
    const up = button('↑', `Move ${value} up`, moved(index - 1));
    up.disabled = index === 0;
    const down = button('↓', `Move ${value} down`, moved(index + 1));
    down.disabled = index === values.length - 1;
    item.append(
      up,
      down,
      button('×', `Remove ${value}`, () => {
        set(values.filter((each) => each !== value));
      }),
    );
    // A stylesheet without cell styles has nothing to choose, and says so once, under the list.
    if (looks !== undefined && (looks.all.length > 0 || style !== undefined)) {
      item.append(
        cellStyleSelect(value, style, looks.all, (next) => {
          looks.set(value, next);
        }),
      );
    }
    list.append(item);
  });
  const parts: HTMLElement[] = [el('h2', undefined, 'Values'), list];
  if (looks?.all.length === 0 && values.length > 0) {
    parts.push(
      el(
        'p',
        'muted',
        'A value can have a cell style, which colors its cell. The stylesheet has none yet: add one in the style editor, under Cell styles.',
      ),
    );
  }
  // Values the records have that the type does not list, which can be added.
  const unlisted = (field.counts ?? []).filter(
    (each) => !each.allowed && !values.includes(each.value),
  );
  if (unlisted.length > 0) {
    const others = el('ul', 'choice-values unlisted');
    for (const each of unlisted) {
      const item = el('li');
      item.append(
        el('span', 'value', each.value),
        el(
          'span',
          'muted',
          `not listed, ${String(each.count)} ${each.count === 1 ? 'record' : 'records'}`,
        ),
        button('Allow', `Add ${each.value} to the values`, () => {
          set([...values, each.value]);
        }),
      );
      others.append(item);
    }
    parts.push(others);
  }
  const form = el('form', 'add-value');
  const text = el('input');
  text.placeholder = 'New value';
  text.setAttribute('aria-label', 'New value');
  text.dataset['control'] = 'New value';
  const add = el('button', undefined, 'Add');
  add.type = 'submit';
  form.append(text, add);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = text.value.trim();
    if (value !== '' && !values.includes(value)) set([...values, value]);
  });
  parts.push(form);
  return parts;
}

/** The cell style of a value, when it has one. */
const styleOf = (styles: Readonly<Record<string, string>>, value: string): string | undefined =>
  Object.hasOwn(styles, value) ? styles[value] : undefined;

/** The draft with the cell styles of its values, in their order; a value that went takes its style. */
function withStyles(draft: FieldDraft, styles: Readonly<Record<string, string>>): FieldDraft {
  const values = draft.type.kind === 'choice' ? draft.type.values : [];
  const kept = values.flatMap((value): [string, string][] => {
    const style = styleOf(styles, value);
    return style === undefined ? [] : [[value, style]];
  });
  const { name, label, type, required, sequence } = draft;
  return {
    name,
    label,
    type,
    required,
    ...(kept.length > 0 ? { styles: Object.fromEntries(kept) } : {}),
    ...(sequence !== undefined ? { sequence } : {}),
  };
}

/** What only the field's type has: values of a choice, what a list holds, a month, a sequence. */
function typeDetails(
  draft: FieldDraft,
  field: FieldView,
  type: RecordTypeView,
  types: readonly string[],
  cellStyles: readonly CellStyleView[],
  change: (draft: FieldDraft) => void,
): HTMLElement[] {
  const parts: HTMLElement[] = [];
  const single = draft.type.kind === 'list' ? draft.type.of : draft.type;
  const withSingle = (value: ValueType): RecordFieldType =>
    draft.type.kind === 'list' ? { kind: 'list', of: value } : value;
  if (draft.type.kind === 'list') {
    const of = el('label', undefined, 'A list of');
    of.append(
      typeSelect(single, types, false, 'A list of', (value) => {
        change({ ...draft, type: { kind: 'list', of: valueTypeOf(value, single) } });
      }),
    );
    parts.push(of);
  }
  if (single.kind === 'date') {
    parts.push(
      checkbox('A month, not a day', single.month, (month) => {
        change({ ...draft, type: withSingle({ kind: 'date', month }) });
      }),
    );
  }
  if (draft.type.kind === 'number') {
    const { unit, decimals } = draft.type;
    const setNumber = (next: { readonly unit?: string; readonly decimals?: number }): void => {
      change({ ...draft, type: { kind: 'number', ...next } });
    };
    parts.push(
      input('Unit', unit ?? '', 'none, or such as kg', (text) => {
        const next = text.trim();
        setNumber({
          ...(next !== '' ? { unit: next } : {}),
          ...(decimals !== undefined ? { decimals } : {}),
        });
      }),
      input('Decimals', decimals === undefined ? '' : String(decimals), 'as written', (text) => {
        const next = text.trim();
        setNumber({
          ...(unit !== undefined ? { unit } : {}),
          // What is no number of decimals stays out, and the box shows it as it was.
          ...(/^\d+$/.test(next)
            ? { decimals: Math.min(Number(next), MAX_DECIMALS) }
            : next !== '' && decimals !== undefined
              ? { decimals }
              : {}),
        });
      }),
    );
  }
  if (draft.type.kind === 'text' && type.key === field.name) {
    parts.push(
      input('Sequence', draft.sequence ?? '', 'R-000', (text) => {
        const { name, label, type: kind, required } = draft;
        const sequence = text.trim();
        change({ name, label, type: kind, required, ...(sequence !== '' ? { sequence } : {}) });
      }),
    );
  }
  if (single.kind === 'choice') {
    parts.push(
      ...choiceValues(
        single.values,
        field,
        (values) => {
          const next = { ...draft, type: withSingle({ kind: 'choice', values }) };
          change(withStyles(next, draft.styles ?? {}));
        },
        // A cell with several values has no style (ADR 0181).
        draft.type.kind === 'list'
          ? undefined
          : {
              all: cellStyles,
              current: draft.styles ?? {},
              set: (value, style) => {
                const others = Object.entries(draft.styles ?? {}).filter(([of]) => of !== value);
                const own: [string, string][] = style === undefined ? [] : [[value, style]];
                change(withStyles(draft, Object.fromEntries([...others, ...own])));
              },
            },
      ),
    );
  }
  return parts;
}

function sourceOf(document: string, nodeId: string | undefined): SourcePlace {
  return { path: document, ...(nodeId !== undefined ? { nodeId } : {}) };
}

/** What the change does: the records that would no longer fit, those that would, the views. */
export function effectSection(
  effect: FieldEffectView | undefined,
  actions: FieldActions,
): HTMLElement[] {
  const parts: HTMLElement[] = [el('h2', undefined, 'What this change does')];
  if (effect === undefined) {
    parts.push(el('p', 'muted', 'Working out what it does…'));
    return parts;
  }
  if (effect.refused !== undefined) parts.push(el('p', 'error', effect.refused));
  const list = el('ul', 'effect');
  for (const set of effect.sets) {
    if (set.breaks.length > 0) {
      const item = el('li');
      const count = set.breaks.length;
      item.append(
        el('b', undefined, `${String(count)} ${count === 1 ? 'record' : 'records'} of `),
        link(set.set, `Show the set ${set.set}`, () => {
          actions.selectSet(set.set);
        }),
        el('b', undefined, ' would no longer fit'),
      );
      const records = el('ul', 'records-broken');
      for (const record of set.breaks) {
        const line = el('li');
        const name = record.key ?? `Record ${String(record.place)}`;
        const source = record.source;
        line.append(
          source === undefined
            ? el('span', undefined, name)
            : link(name, 'Open the record where it is written', () => {
                actions.open(source);
              }),
          el('span', 'muted', `: ${record.problems.join(' ')}`),
        );
        records.append(line);
      }
      item.append(records);
      list.append(item);
    }
    if (set.fits > 0) {
      list.append(
        el(
          'li',
          undefined,
          `${String(set.fits)} ${set.fits === 1 ? 'record' : 'records'} of ${set.set} would come to fit`,
        ),
      );
    }
  }
  for (const view of effect.views) {
    const item = el('li');
    item.append(
      el('span', undefined, `The view of ${view.data} in `),
      link(view.document, `Open the view in ${view.document}`, () => {
        actions.open(sourceOf(view.document, view.nodeId));
      }),
      el(
        'span',
        'muted',
        [
          view.rows.before === view.rows.after
            ? `the same ${String(view.rows.after)} rows, changed`
            : `${String(view.rows.before)} rows, then ${String(view.rows.after)}`,
          ...view.problems,
        ].join('; '),
      ),
    );
    list.append(item);
  }
  if (list.childElementCount === 0) {
    parts.push(el('p', 'muted', 'No record or view changes.'));
  } else {
    parts.push(
      list,
      el(
        'p',
        'muted',
        'Records that no longer fit show as problems once it is kept, until they are changed or the baseline accepts them.',
      ),
    );
  }
  return parts;
}

/**
 * The inspector of a field. `draft` is the change that is not kept yet: the field as proposed, or
 * `null` when it is to be removed; undefined when nothing is changed. `types` are the names of the
 * record types, which a reference can name.
 */
/**
 * Where the records of a document type take a field's value from, in words (ADR 0118, ADR 0126):
 * it says why the field is filled in some records and empty in others.
 */
export function sourceText(source: FieldSourceView): string {
  const where = source.documentType;
  switch (source.kind) {
    case 'group':
      return `From the heading one level up, in ${where}.`;
    case 'body':
      return `The text under the heading, in ${where}.`;
    case 'title':
      return `The text of the heading, in ${where}.`;
    case 'key':
      return `The key at the start of the heading, in ${where}.`;
    case 'fields':
      return `Only from the record's own list of fields, in ${where}; empty where it does not name it.`;
  }
}

export function fieldInspector(
  type: RecordTypeView,
  field: FieldView,
  draft: FieldDraft | null | undefined,
  effect: FieldEffectView | undefined,
  types: readonly string[],
  cellStyles: readonly CellStyleView[],
  actions: FieldActions,
): HTMLElement {
  const root = el('div', 'field-inspector');
  root.append(el('p', 'breadcrumb', `Record types › ${type.name} › ${field.name}`));
  const changed = draft !== undefined;
  const current = draft === undefined ? draftOf(field) : draft;
  if (current === null) {
    root.append(el('p', undefined, `The field ${field.name} is removed when the change is kept.`));
  } else {
    const change = (next: FieldDraft): void => {
      actions.change(next);
    };
    const form = el('div', 'field-form');
    form.append(
      input('Name', current.name, field.name, (name) => {
        change({ ...current, name: name.trim() === '' ? field.name : name.trim() });
      }),
      input('Label', current.label, defaultLabel(current.name), (label) => {
        change({ ...current, label: label.trim() === '' ? defaultLabel(current.name) : label });
      }),
    );
    const kind = el('label', undefined, 'Type');
    kind.append(
      typeSelect(current.type, types, true, 'Type', (value) => {
        change(
          withStyles({ ...current, type: fieldTypeOf(value, current.type) }, current.styles ?? {}),
        );
      }),
    );
    form.append(
      kind,
      checkbox('Required', current.required, (required) => {
        change({ ...current, required });
      }),
      ...typeDetails(current, field, type, types, cellStyles, change),
    );
    root.append(form);
  }

  root.append(el('h2', undefined, 'Used'));
  root.append(
    el(
      'p',
      undefined,
      `${String(field.filled)} of ${String(type.records)} ${type.records === 1 ? 'record has' : 'records have'} a value.`,
    ),
  );
  if (field.sources !== undefined) {
    const list = el('ul', 'field-sources');
    list.setAttribute('aria-label', 'Where the value comes from');
    for (const source of field.sources) list.append(el('li', undefined, sourceText(source)));
    root.append(list);
  }
  if (field.views.length > 0) {
    const list = el('ul');
    for (const view of field.views) {
      const item = el('li');
      item.append(
        el('span', 'muted', 'Filtered or sorted on in '),
        link(`${view.document} (${view.layout})`, `Open the view in ${view.document}`, () => {
          actions.open(sourceOf(view.document, view.nodeId));
        }),
      );
      list.append(item);
    }
    root.append(list);
  }

  if (changed) {
    root.append(...effectSection(effect, actions));
    const keep = button(
      'Keep the change',
      'Write the change to the file the type is in',
      actions.keep,
    );
    keep.disabled = effect === undefined || effect.refused !== undefined;
    const row = el('div', 'actions');
    row.append(keep, button('Cancel', 'Leave the field as it is', actions.cancel));
    root.append(row);
  } else if (field.name !== type.key) {
    const row = el('div', 'actions');
    row.append(
      button('Remove field', 'Remove the field from the type, after showing what it does', () => {
        actions.change(null);
      }),
    );
    root.append(row);
  }
  return root;
}
