import { isEmptyValue, readFieldValue, unitInHeader, withoutUnit } from '@stanza/core';
import type {
  DataModel,
  FieldValue,
  FieldView,
  RecordRowView,
  RecordTypeView,
} from '../../shared/data-protocol.js';
import { el, option } from '../shared/dom.js';

/**
 * The form of a record of a data file that Stanza owns (ADR 0112, ADR 0114): the fields of its
 * record type in their order, each edited as its type has it. It is the same kind of thing as a form
 * in a document (ADR 0113), so it works as that does: a choice is picked from a list, yes or no is
 * a check box, and an empty required field or a value that does not read as its type is marked,
 * with the reason on hover. A change is sent as soon as a field is left or picked; the host writes
 * the file in its normal form, and the change waits to be saved with stanza.yaml, as any other.
 */

/** Sets a field of the record; an empty value removes it. */
export type EditValue = (field: string, value: FieldValue) => void;

/** The keys of the records of a type, which a reference to it can name, in the order of its sets. */
export function keysOf(model: DataModel, type: string): readonly string[] {
  const keys = model.sets
    .filter((set) => set.type === type)
    .flatMap((set) => set.records.flatMap((record) => record.key ?? []));
  return [...new Set(keys)];
}

const textOf = (value: FieldValue | undefined): string =>
  value === undefined ? '' : typeof value === 'string' ? value : value.join(', ');

const itemsOf = (value: FieldValue | undefined): readonly string[] =>
  value === undefined ? [] : typeof value === 'string' ? (value === '' ? [] : [value]) : value;

/** A list of choices, with an empty one first and a value that is not among them kept. */
function picker(
  name: string,
  current: string,
  choices: readonly string[],
  set: (value: string) => void,
): HTMLSelectElement {
  const select = el('select');
  select.dataset['control'] = name;
  select.append(option('', '—'));
  for (const choice of choices) select.append(option(choice, choice));
  if (current !== '' && !choices.includes(current)) {
    select.append(option(current, `${current} (not allowed)`));
  }
  select.value = current;
  select.addEventListener('change', () => {
    set(select.value);
  });
  return select;
}

function textInput(
  name: string,
  current: string,
  placeholder: string,
  set: (value: string) => void,
): HTMLInputElement {
  const input = el('input');
  input.dataset['control'] = name;
  input.value = current;
  input.placeholder = placeholder;
  input.addEventListener('change', () => {
    set(input.value);
  });
  return input;
}

/** The control of a field, as its type has it. */
function control(
  model: DataModel,
  field: FieldView,
  value: FieldValue | undefined,
  edit: EditValue,
): HTMLElement {
  const set = (next: FieldValue): void => {
    edit(field.name, next);
  };
  const { type } = field;
  if (type.kind === 'list') {
    if (type.of.kind === 'choice') {
      // The values of a list of choices are checked, in the order of the type.
      const { values } = type.of;
      const held = itemsOf(value);
      const box = el('div', 'content-choices');
      const others = held.filter((item) => !values.includes(item));
      for (const choice of [...values, ...others]) {
        const input = el('input');
        input.type = 'checkbox';
        input.checked = held.includes(choice);
        input.dataset['control'] = `${field.name}:${choice}`;
        input.addEventListener('change', () => {
          set(input.checked ? [...held, choice] : held.filter((item) => item !== choice));
        });
        const label = el('label', 'check');
        label.append(input, others.includes(choice) ? `${choice} (not allowed)` : choice);
        box.append(label);
      }
      return box;
    }
    return textInput(field.name, textOf(value), 'Items, separated by commas', (text) => {
      set(
        text
          .split(',')
          .map((item) => item.trim())
          .filter((item) => item !== ''),
      );
    });
  }
  const current = textOf(value);
  switch (type.kind) {
    case 'choice':
      return picker(field.name, current, type.values, set);
    case 'yes-no': {
      const box = el('input');
      box.type = 'checkbox';
      box.dataset['control'] = field.name;
      box.checked = current === 'yes' || current === 'true';
      box.addEventListener('change', () => {
        set(box.checked ? 'yes' : 'no');
      });
      return box;
    }
    case 'reference':
      return picker(field.name, current, keysOf(model, type.to), set);
    case 'date':
      return textInput(field.name, current, type.month ? 'YYYY-MM' : 'YYYY-MM-DD', set);
    case 'number': {
      // A value typed with its unit is kept without it (ADR 0188).
      const input = textInput(field.name, current, '0', (text) => {
        set(withoutUnit(text, type) ?? text);
      });
      input.inputMode = 'decimal';
      return input;
    }
    case 'rich-text': {
      const area = el('textarea');
      area.dataset['control'] = field.name;
      area.rows = 3;
      area.value = current;
      area.addEventListener('change', () => {
        set(area.value);
      });
      return area;
    }
    case 'text':
      return textInput(field.name, current, field.sequence ?? '', set);
  }
}

/**
 * What is wrong with the value of a field, as a form in a document says it: an empty required
 * field, or a value that does not read as its type; undefined when it fits.
 */
export function fieldProblem(
  field: FieldView,
  value: FieldValue | undefined,
): { readonly kind: 'required' | 'invalid'; readonly message: string } | undefined {
  if (value === undefined || isEmptyValue(value)) {
    return field.required
      ? { kind: 'required', message: `${field.label} is required.` }
      : undefined;
  }
  const read = readFieldValue(field.type, value);
  return read.ok
    ? undefined
    : { kind: 'invalid', message: `${field.label} ${read.problem.message}` };
}

/** The fields of the record, in the order of its type, each with its control. */
export function recordForm(
  model: DataModel,
  type: RecordTypeView,
  record: RecordRowView,
  edit: EditValue,
): HTMLElement {
  const form = el('div', 'field-form record-form');
  for (const field of type.fields) {
    const value = record.written?.[field.name];
    const problem = fieldProblem(field, value);
    const label = el('label', problem === undefined ? undefined : `form-${problem.kind}`);
    const term = el('span', undefined, field.label);
    if (unitInHeader(field.type) !== '') {
      term.append(el('span', 'muted', unitInHeader(field.type)));
    }
    if (field.required) term.append(el('span', 'muted', ' (required)'));
    if (field.name === type.key) term.append(el('span', 'muted', ' (key)'));
    const input = control(model, field, value, edit);
    if (problem !== undefined) {
      label.title = problem.message;
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-description', problem.message);
    }
    label.append(term, input);
    form.append(label);
  }
  return form;
}
