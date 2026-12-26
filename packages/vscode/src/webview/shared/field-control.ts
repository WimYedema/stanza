import { isEmptyValue, readFieldValue, withoutUnit } from '@stanza/core';
import type { RecordFieldView, RecordValueView } from '../../shared/protocol.js';
import { el, option } from './dom.js';

/**
 * The control that edits a value of a record as the type of its field has it, the same in the form
 * of the data editor (ADR 0114) and in an unlocked view (ADR 0191): a list for a choice or a
 * reference, a check box for yes or no, and a line of text for the others; and what is wrong with a
 * value, in words.
 */
export interface FieldControl {
  readonly element: HTMLElement;
  /** The value as the control has it now. */
  readonly read: () => RecordValueView;
}

const textOf = (value: RecordValueView | undefined): string =>
  value === undefined ? '' : typeof value === 'string' ? value : value.join(', ');

const itemsOf = (value: RecordValueView | undefined): readonly string[] =>
  value === undefined ? [] : typeof value === 'string' ? (value === '' ? [] : [value]) : value;

/** A list of choices, with an empty one first and a value that is not among them kept. */
function picker(name: string, current: string, choices: readonly string[]): FieldControl {
  const select = el('select');
  select.dataset['control'] = name;
  select.append(option('', '—'));
  for (const choice of choices) select.append(option(choice, choice));
  if (current !== '' && !choices.includes(current)) {
    select.append(option(current, `${current} (not allowed)`));
  }
  select.value = current;
  return { element: select, read: () => select.value };
}

function textInput(
  name: string,
  current: string,
  placeholder: string,
  read: (text: string) => RecordValueView = (text) => text,
): FieldControl & { readonly element: HTMLInputElement } {
  const input = el('input');
  input.dataset['control'] = name;
  input.value = current;
  input.placeholder = placeholder;
  return { element: input, read: () => read(input.value) };
}

/** The values of a list of choices, checked in the order of the type. */
function checks(name: string, held: readonly string[], values: readonly string[]): FieldControl {
  const box = el('div', 'content-choices');
  const others = held.filter((item) => !values.includes(item));
  const inputs = [...values, ...others].map((choice) => {
    const input = el('input');
    input.type = 'checkbox';
    input.checked = held.includes(choice);
    input.dataset['control'] = `${name}:${choice}`;
    const label = el('label', 'check');
    label.append(input, others.includes(choice) ? `${choice} (not allowed)` : choice);
    box.append(label);
    return { choice, input };
  });
  return {
    element: box,
    read: () => {
      const on = inputs.filter(({ input }) => input.checked).map(({ choice }) => choice);
      return [
        ...held.filter((item) => on.includes(item)),
        ...on.filter((item) => !held.includes(item)),
      ];
    },
  };
}

/** The control of a field with its value; `keys` are those a reference can name. */
export function fieldControl(
  { name, type, sequence }: Pick<RecordFieldView, 'name' | 'type' | 'sequence'>,
  value: RecordValueView | undefined,
  keys: readonly string[],
): FieldControl {
  if (type.kind === 'list') {
    if (type.of.kind === 'choice') return checks(name, itemsOf(value), type.of.values);
    return textInput(name, textOf(value), 'Items, separated by commas', (text) =>
      text
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item !== ''),
    );
  }
  const current = textOf(value);
  switch (type.kind) {
    case 'choice':
      return picker(name, current, type.values);
    case 'yes-no': {
      const box = el('input');
      box.type = 'checkbox';
      box.dataset['control'] = name;
      box.checked = current === 'yes' || current === 'true';
      return { element: box, read: () => (box.checked ? 'yes' : 'no') };
    }
    case 'reference':
      return picker(name, current, keys);
    case 'date':
      return textInput(name, current, type.month ? 'YYYY-MM' : 'YYYY-MM-DD');
    case 'number': {
      // A value typed with its unit is kept without it (ADR 0188).
      const made = textInput(name, current, '0', (text) => withoutUnit(text, type) ?? text);
      made.element.inputMode = 'decimal';
      return made;
    }
    case 'rich-text': {
      const area = el('textarea');
      area.dataset['control'] = name;
      area.rows = 3;
      area.value = current;
      return { element: area, read: () => area.value };
    }
    case 'text':
      return textInput(name, current, sequence ?? '');
  }
}

/**
 * What is wrong with the value of a field, as a form in a document says it: an empty required
 * field, or a value that does not read as its type; undefined when it fits.
 */
export function fieldProblem(
  field: Pick<RecordFieldView, 'label' | 'type' | 'required'>,
  value: RecordValueView | undefined,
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
