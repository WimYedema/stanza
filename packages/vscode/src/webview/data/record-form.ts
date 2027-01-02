import { unitInHeader } from '@stanza/core';
import type {
  DataModel,
  FieldValue,
  RecordRowView,
  RecordTypeView,
} from '../../shared/data-protocol.js';
import { el } from '../shared/dom.js';
import { fieldControl, fieldProblem } from '../shared/field-control.js';

/**
 * The form of a record of a data file that Stanza owns (ADR 0112, ADR 0114): the fields of its
 * record type in their order, each edited as its type has it. It is the same kind of thing as a form
 * in a document (ADR 0113), so it works as that does: a choice is picked from a list, yes or no is
 * a check box, and an empty required field or a value that does not read as its type is marked,
 * with the reason on hover. A change is sent as soon as a field is left or picked; the host writes
 * the file in its normal form, and the change waits to be saved with keimeno.yaml, as any other.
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
    const to = field.type.kind === 'reference' ? keysOf(model, field.type.to) : [];
    const { element: input, read } = fieldControl(field, value, to);
    input.addEventListener('change', () => {
      edit(field.name, read());
    });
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
