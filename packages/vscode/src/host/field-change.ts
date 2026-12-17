import {
  defaultLabel,
  guessedFieldType,
  type FieldGuess,
  recordTypeChangeEffect,
  type PlacedView,
  type RecordField,
  type RecordSet,
  type RecordType,
  type ValueType,
} from '@stanza/core';
import {
  editProjectData,
  editProjectDataSteps,
  SETUP_FIELDS,
  type DataEdit,
  type DataStep,
  type DataValue,
  type RecordSetup,
} from '@stanza/format';
import type { LoadedProject } from '@stanza/project';
import type { FieldDraft, FieldEffectView, SourcePlace } from '../shared/data-protocol.js';
import { recordSource } from './data-model.js';

/**
 * A change of a field of a record type in the data editor (ADR 0114): the field as the inspector
 * proposes it, written as `stanza.yaml` declares a field, and what the change does to the records
 * and views of the project before it is kept.
 */

/** What a type of a single value adds to a declaration besides its `type`. */
function valueOptions(type: ValueType): Record<string, DataValue> {
  switch (type.kind) {
    case 'choice':
      return { values: [...type.values] };
    case 'date':
      return type.month ? { month: true } : {};
    case 'reference':
      return { to: type.to };
    default:
      return {};
  }
}

/**
 * The declaration of a field, as `stanza.yaml` writes it: the label only when it is not the one the
 * name gives, the options of a list's values beside `of`, and `required` only when it is so.
 */
export function fieldDeclaration(draft: FieldDraft): Record<string, DataValue> {
  const label = draft.label.trim();
  const type: Record<string, DataValue> =
    draft.type.kind === 'list'
      ? { type: 'list', of: draft.type.of.kind, ...valueOptions(draft.type.of) }
      : { type: draft.type.kind, ...valueOptions(draft.type) };
  return {
    ...(label !== '' && label !== defaultLabel(draft.name) ? { label } : {}),
    ...type,
    ...(draft.required ? { required: true } : {}),
    ...(draft.sequence !== undefined && draft.type.kind === 'text'
      ? { sequence: draft.sequence }
      : {}),
  };
}

export function recordFieldOf(draft: FieldDraft): RecordField {
  const label = draft.label.trim();
  return {
    name: draft.name,
    label: label === '' ? defaultLabel(draft.name) : label,
    type: draft.type,
    required: draft.required,
    ...(draft.sequence !== undefined && draft.type.kind === 'text'
      ? { sequence: draft.sequence }
      : {}),
  };
}

/** The type with the field changed to the draft, or removed without one. */
export function changedType(
  type: RecordType,
  field: string,
  draft: FieldDraft | undefined,
): RecordType {
  const fields =
    draft === undefined
      ? type.fields.filter((each) => each.name !== field)
      : type.fields.map((each) => (each.name === field ? recordFieldOf(draft) : each));
  const key = type.key === field ? draft?.name : type.key;
  return {
    name: type.name,
    label: type.label,
    fields,
    ...(key !== undefined ? { key } : {}),
  };
}

/**
 * The edits of `stanza.yaml` that make the change, as one: a new name first, with the type's `key`
 * when the field is its key, then the declaration; or the field removed.
 */
export function fieldSteps(
  type: RecordType,
  field: string,
  draft: FieldDraft | undefined,
): DataStep[] {
  const part = { part: 'field', recordType: type.name, field } as const;
  if (draft === undefined) return [{ part, change: { kind: 'remove' } }];
  const steps: DataStep[] = [];
  if (draft.name !== field) {
    steps.push({ part, change: { kind: 'rename', name: draft.name } });
    if (type.key === field) {
      steps.push({
        part: { part: 'record-type', recordType: type.name },
        change: { kind: 'set-property', property: 'key', value: draft.name },
      });
    }
  }
  steps.push({
    part: { ...part, field: draft.name },
    change: { kind: 'set', value: fieldDeclaration(draft) },
  });
  return steps;
}

/**
 * What the change does: per set, the records that would no longer fit, with where they are and
 * the problems they would have, and how many would come to fit; the views it changes; and why it
 * cannot be kept, when it would make `stanza.yaml` invalid.
 */
export function fieldEffect(
  text: string,
  project: LoadedProject,
  sets: readonly RecordSet[],
  views: readonly PlacedView[],
  type: RecordType,
  field: string,
  draft: FieldDraft | undefined,
): FieldEffectView {
  const edit = editProjectDataSteps(text, fieldSteps(type, field, draft));
  const effect = recordTypeChangeEffect(type, changedType(type, field, draft), sets, views);
  return {
    sets: effect.sets.map((each) => {
      const loaded = project.data.find((set) => set.name === each.set);
      return {
        set: each.set,
        breaks: each.breaks.map((record) => {
          const source: SourcePlace | undefined =
            loaded === undefined ? undefined : recordSource(loaded, record.place);
          return {
            place: record.place,
            ...(record.key !== undefined ? { key: record.key } : {}),
            ...(source !== undefined ? { source } : {}),
            problems: record.added.map((problem) => problem.message),
          };
        }),
        fits: each.fits.length,
      };
    }),
    views: effect.views.map((view) => ({
      document: view.document,
      ...(view.nodeId !== undefined ? { nodeId: view.nodeId } : {}),
      data: view.data,
      problems: view.added.map((problem) => problem.message),
      rows: view.rows,
    })),
    ...(edit.ok ? {} : { refused: edit.message }),
  };
}

/** What Add field asks for: a field made from a line of a record, at its place in the type. */
export interface FieldFromLine {
  readonly recordType: string;
  readonly name: string;
  readonly guess: FieldGuess;
  readonly at: number;
}

/** The edit of the project file that adds a field made from a line (ADR 0127). */
export function addFieldEdit(text: string, field: FieldFromLine): DataEdit {
  const value = fieldDeclaration({
    name: field.name,
    label: defaultLabel(field.name),
    type: guessedFieldType(field.guess),
    required: false,
  });
  return editProjectData(
    text,
    { part: 'field', recordType: field.recordType, field: field.name },
    { kind: 'add', value, at: field.at },
  );
}

/** What Create data set writes into `stanza.yaml` (ADR 0127). */
export interface DataSetFromDocument extends RecordSetup {
  /** The names of the fields found in the lists of the records, written as text. */
  readonly fields: readonly string[];
}

/**
 * The edit of the project file that Create data set makes (ADR 0127): the record type with its
 * key in a sequence of the prefix, its title, the fields found and its text; the document type
 * whose records it is, with the key in the heading; and the set of the documents of that type.
 */
export function createDataSetEdit(text: string, setup: DataSetFromDocument): DataEdit {
  const { key, title, body } = SETUP_FIELDS;
  const fields: Record<string, DataValue> = {
    [key]: { type: 'text', sequence: `${setup.prefix}0`, required: true },
    [title]: { type: 'text', required: true },
  };
  for (const name of setup.fields) fields[name] = { type: 'text' };
  fields[body] = { type: 'rich-text' };
  const steps: DataStep[] = [
    {
      part: { part: 'record-type', recordType: setup.name },
      change: { kind: 'add', value: { key, fields } },
    },
    {
      part: { part: 'document-type', documentType: setup.name },
      change: {
        kind: 'add',
        value: {
          records: {
            type: setup.name,
            level: setup.level,
            body,
            heading: `{${key}}: {${title}}`,
          },
        },
      },
    },
    {
      part: { part: 'data-set', set: setup.name },
      change: { kind: 'add', value: { sections: [setup.name] } },
    },
  ];
  return editProjectDataSteps(text, steps);
}

/** What a table that becomes data writes into `stanza.yaml` (ADR 0145). */
export interface TableDataSetup {
  readonly name: string;
  readonly label: string;
  readonly fields: readonly FieldDraft[];
  readonly key?: string;
  /** The document and the ID of the table, `documents/plan.stanza.md#tb00000001`. */
  readonly source: string;
}

/**
 * The edit of the project file that makes a table one of a record type that exists (ADR 0145):
 * only the set of the table.
 */
export function tableSetEdit(
  text: string,
  set: { readonly name: string; readonly source: string },
): DataEdit {
  return editProjectDataSteps(text, [
    {
      part: { part: 'data-set', set: set.name },
      change: { kind: 'add', value: { source: set.source } },
    },
  ]);
}

/**
 * The edit of the project file that makes a table data (ADR 0145): the record type, with its label
 * and its key when it has one, a field per column; and the set of the table.
 */
export function tableDataEdit(text: string, setup: TableDataSetup): DataEdit {
  const fields: Record<string, DataValue> = {};
  for (const field of setup.fields) fields[field.name] = fieldDeclaration(field);
  const type: Record<string, DataValue> = {
    label: setup.label,
    ...(setup.key !== undefined ? { key: setup.key } : {}),
    fields,
  };
  return editProjectDataSteps(text, [
    { part: { part: 'record-type', recordType: setup.name }, change: { kind: 'add', value: type } },
    {
      part: { part: 'data-set', set: setup.name },
      change: { kind: 'add', value: { source: setup.source } },
    },
  ]);
}
