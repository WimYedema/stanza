/**
 * Records and data in the messages of the document editor: record types, sets of data and records
 * in sections (ADRs 0108 to 0113, 0118, 0127).
 */
import {
  MAX_NAME_LENGTH,
  NODE_ID,
  isPositive,
  isRecord,
  isString,
  isStringList,
} from './checks.js';

/** The types Add field offers (`FIELD_GUESSES` of core, ADR 0127). */
export const FIELD_GUESSES = ['text', 'number', 'date', 'month', 'yes-no', 'list'] as const;
export type FieldGuess = (typeof FIELD_GUESSES)[number];

/** A type of a single value of a field (`ValueType` of core, ADR 0108). */
export type ValueTypeView =
  | { readonly kind: 'text' | 'rich-text' | 'yes-no' }
  | { readonly kind: 'number'; readonly unit?: string; readonly decimals?: number }
  | { readonly kind: 'choice'; readonly values: readonly string[] }
  | { readonly kind: 'date'; readonly month: boolean }
  | { readonly kind: 'reference'; readonly to: string };

export interface RecordFieldView {
  readonly name: string;
  readonly label: string;
  readonly type: ValueTypeView | { readonly kind: 'list'; readonly of: ValueTypeView };
  readonly required: boolean;
  /** The cell style of a value of a choice (ADR 0181). */
  readonly styles?: Readonly<Record<string, string>>;
  readonly sequence?: string;
  readonly builtIn?: boolean;
}

/** A record type (`RecordType` of core). */
export interface RecordTypeView {
  readonly name: string;
  readonly label: string;
  readonly fields: readonly RecordFieldView[];
  readonly key?: string;
  /** The field that references to its records show (ADR 0178). */
  readonly shows?: string;
}

/** Where a record is: its file, the block of its table, or its line in a data file. */
export interface RecordSourceView {
  readonly path: string;
  readonly nodeId?: string;
  /** The key of a record of a table, which names its row (ADR 0121). */
  readonly row?: string;
  readonly line?: number;
}

/** A set of the project's data that the views of a document draw from (ADR 0111). */
export interface DataSetView {
  readonly name: string;
  readonly catalogued: boolean;
  /** Set when typed tables name the set, by their annotation or their type (ADR 0151). */
  readonly tables?: true;
  /** Set on the project's list of terms, the set that `terms` names (ADR 0158). */
  readonly terms?: true;
  readonly hasErrors: boolean;
  /** Set when Stanza does not write the records: they are in this file of another tool, or in Git. */
  readonly foreign?: { readonly file?: string };
  readonly type: RecordTypeView;
  readonly records: readonly {
    readonly key?: string;
    readonly values: Readonly<Record<string, string | readonly string[]>>;
    readonly source?: RecordSourceView;
  }[];
}

/**
 * The records in the sections of the documents of a type (ADR 0118), as the editor needs them: the
 * rule of the type, its headings that are no records, and the keys of the set they are in.
 */
export interface RecordsView {
  readonly documentType: string;
  readonly recordType: string;
  readonly level: number;
  readonly body?: string;
  readonly group?: { readonly level: number; readonly field: string };
  /** The pattern of a heading that holds the key, `'{number}: {title}'` (ADR 0126). */
  readonly heading?: string;
  /** The headings at the level of the records that are sections of the type, not records. */
  readonly named: readonly string[];
  /** The keys of the records of the set, as the project was last read, for the next number. */
  readonly keys: readonly string[];
}

/** Where a record is, as the webview names it: a path inside the project, a block, a line. */
export function parseRecordSource(value: Record<string, unknown>): RecordSourceView | undefined {
  const { path, nodeId, line } = value;
  if (
    typeof path !== 'string' ||
    path.length === 0 ||
    path.length > MAX_NAME_LENGTH * 10 ||
    /^(?:[\\/]|[A-Za-z]:)/.test(path) ||
    path.split(/[\\/]/).includes('..')
  ) {
    return undefined;
  }
  if (nodeId !== undefined && (typeof nodeId !== 'string' || !NODE_ID.test(nodeId))) {
    return undefined;
  }
  if (line !== undefined && (typeof line !== 'number' || !Number.isInteger(line) || line < 1)) {
    return undefined;
  }
  return {
    path,
    ...(nodeId !== undefined ? { nodeId } : {}),
    ...(line !== undefined ? { line } : {}),
  };
}

const isValueType = (value: unknown): boolean => {
  if (!isRecord(value)) return false;
  switch (value['kind']) {
    case 'text':
    case 'rich-text':
    case 'yes-no':
      return true;
    case 'number':
      return optional(value['unit'], 'string') && optional(value['decimals'], 'number');
    case 'choice':
      return isStringList(value['values']);
    case 'date':
      return typeof value['month'] === 'boolean';
    case 'reference':
      return typeof value['to'] === 'string';
    default:
      return false;
  }
};

const isRecordField = (value: unknown): boolean =>
  isRecord(value) &&
  typeof value['name'] === 'string' &&
  typeof value['label'] === 'string' &&
  typeof value['required'] === 'boolean' &&
  (value['styles'] === undefined ||
    (isRecord(value['styles']) &&
      Object.values(value['styles']).every((style) => typeof style === 'string'))) &&
  isRecord(value['type']) &&
  (value['type']['kind'] === 'list'
    ? isValueType(value['type']['of'])
    : isValueType(value['type']));

/** A set of data as the host sends it: checked in shape, since the webview draws from it. */
/** A record type as the host sends it, for views and forms (ADRs 0111, 0113). */
const isRecordTypeView = (type: unknown): boolean =>
  isRecord(type) &&
  typeof type['name'] === 'string' &&
  typeof type['label'] === 'string' &&
  (type['key'] === undefined || typeof type['key'] === 'string') &&
  (type['shows'] === undefined || typeof type['shows'] === 'string') &&
  Array.isArray(type['fields']) &&
  type['fields'].every(isRecordField);

/** The record types of the project, or undefined when the value is not a list of them. */
export const parseRecordTypes = (value: unknown): RecordTypeView[] | undefined =>
  Array.isArray(value) && value.every(isRecordTypeView) ? (value as RecordTypeView[]) : undefined;

const isLevel = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 6;

function isRecordsView(value: unknown): value is RecordsView {
  if (!isRecord(value)) return false;
  const { documentType, recordType, level, body, group, named, keys } = value;
  return (
    typeof documentType === 'string' &&
    typeof recordType === 'string' &&
    isLevel(level) &&
    (body === undefined || typeof body === 'string') &&
    (group === undefined ||
      (isRecord(group) && isLevel(group['level']) && typeof group['field'] === 'string')) &&
    isStringList(named) &&
    isStringList(keys)
  );
}

/** The document types with records in their sections, or undefined when the value is not that. */
export const parseRecords = (value: unknown): RecordsView[] | undefined =>
  Array.isArray(value) && value.every(isRecordsView) ? value : undefined;

export function isDataSetView(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const { name, catalogued, tables, terms, hasErrors, foreign, type, records } = value;
  return (
    typeof name === 'string' &&
    typeof catalogued === 'boolean' &&
    (tables === undefined || tables === true) &&
    (terms === undefined || terms === true) &&
    typeof hasErrors === 'boolean' &&
    (foreign === undefined || (isRecord(foreign) && optional(foreign['file'], 'string'))) &&
    isRecordTypeView(type) &&
    Array.isArray(records) &&
    records.every(
      (record: unknown) =>
        isRecord(record) &&
        (record['key'] === undefined || typeof record['key'] === 'string') &&
        isRecord(record['values']) &&
        Object.values(record['values']).every(
          (field) => typeof field === 'string' || isStringList(field),
        ),
    )
  );
}

/** A value of a field, or the values of a list. */
export type RecordValueView = string | readonly string[];

/** A value of a record changed in an unlocked view (ADR 0191). */
export interface RecordValueChange {
  /** What the answer names it by. */
  readonly request: number;
  readonly set: string;
  /** The record as the view showed it: its key, its place in the set, and how many there were. */
  readonly record: { readonly key?: string; readonly place: number; readonly of: number };
  readonly field: string;
  readonly value: RecordValueView;
  /** The value that the view showed: when the record has another one by now, nothing is written. */
  readonly seen: RecordValueView;
  /** Set to undo a change, which gives back what was there also when that does not fit its field. */
  readonly undo?: true;
}

/** What came of such a change. */
export type RecordValueOutcome =
  | {
      readonly outcome: 'changed';
      /** The file of the record, and whether that is the document in front. */
      readonly path: string;
      readonly own: boolean;
      /** Whether the file is saved: not when it had other changes, nor the document in front. */
      readonly saved: boolean;
      /** The value as it was written before. */
      readonly was: RecordValueView;
    }
  /** Nothing was written; `stale` when the record had another value than the view showed. */
  | { readonly outcome: 'refused'; readonly message: string; readonly stale?: true };

/** A place that shows a set of data: a view, or a reference that shows a property of a record. */
export interface DataPlaceView {
  readonly kind: 'view' | 'reference';
  readonly path: string;
  readonly nodeId?: string;
  /** The caption of the view, or the heading above it. */
  readonly name?: string;
}

const isValue = (value: unknown): value is RecordValueView =>
  isString(value) || isStringList(value);

const isText = (value: unknown): value is string =>
  isString(value) && value.length > 0 && value.length <= MAX_NAME_LENGTH * 10;

/** A change of a value, or undefined when the value is not one. */
export function parseRecordValueChange(value: unknown): RecordValueChange | undefined {
  if (!isRecord(value) || !isRecord(value['record'])) return undefined;
  const { request, set, field, value: next, seen, undo } = value;
  const { key, place, of } = value['record'];
  if (!isPositive(request) || !isText(set) || !isText(field)) return undefined;
  if (key !== undefined && !isString(key)) return undefined;
  if (!isPositive(place) || !isPositive(of) || of < place) return undefined;
  if (!isValue(next) || !isValue(seen) || (undo !== undefined && undo !== true)) return undefined;
  return {
    request,
    set,
    record: { ...(key !== undefined ? { key } : {}), place, of },
    field,
    value: next,
    seen,
    ...(undo === true ? { undo } : {}),
  };
}

export function parseRecordValueOutcome(value: unknown): RecordValueOutcome | undefined {
  if (!isRecord(value)) return undefined;
  const { outcome, path, own, saved, was, message, stale } = value;
  if (outcome === 'refused') {
    return isString(message) && (stale === undefined || stale === true)
      ? { outcome, message, ...(stale === true ? { stale } : {}) }
      : undefined;
  }
  return outcome === 'changed' &&
    isString(path) &&
    typeof own === 'boolean' &&
    typeof saved === 'boolean' &&
    isValue(was)
    ? { outcome, path, own, saved, was }
    : undefined;
}

export const isDataPlaceView = (value: unknown): value is DataPlaceView =>
  isRecord(value) &&
  (value['kind'] === 'view' || value['kind'] === 'reference') &&
  isString(value['path']) &&
  optional(value['nodeId'], 'string') &&
  optional(value['name'], 'string');

/** What becomes what (ADR 0179): a table of data, or the sections under a heading. */
export interface RecordFormRequest {
  readonly into: 'sections' | 'table';
  /** The table, or the heading above the sections. */
  readonly id: string;
  /** The fields of the headings and of the text; the ones to start with when both are left out. */
  readonly title?: string;
  readonly body?: string;
}

interface NamedField {
  readonly name: string;
  readonly label: string;
}

/** What the form of a request shows: what it asks, and what would change or what is in the way. */
export interface RecordFormView extends RecordFormRequest {
  /** The columns that can be the headings and the text, and whether the text can be left out. */
  readonly titles?: readonly NamedField[];
  readonly bodies?: readonly NamedField[];
  readonly bodyOptional?: boolean;
  /** What is in the way; the rest is left out then. */
  readonly refused?: string;
  readonly records?: number;
  /** The references to the records in this document, and in the others. */
  readonly references?: number;
  readonly others?: readonly { readonly path: string; readonly count: number }[];
  /** The label of the record type. */
  readonly label?: string;
  readonly set?: string;
  /** The set they leave, since it has others too. */
  readonly leaves?: string;
  /** The heading above the sections, whether it is new, and how many blocks come before it. */
  readonly heading?: string;
  readonly added?: boolean;
  readonly moved?: number;
  /** The field that gets paragraphs in the type. */
  readonly richer?: string;
}

const optional = (value: unknown, kind: 'string' | 'number' | 'boolean'): boolean =>
  value === undefined || typeof value === kind;

/** A request, or undefined when the value is not one. */
export function parseRecordFormRequest(value: unknown): RecordFormRequest | undefined {
  if (!isRecord(value)) return undefined;
  const { into, id, title, body } = value;
  if (into !== 'sections' && into !== 'table') return undefined;
  if (typeof id !== 'string' || !NODE_ID.test(id)) return undefined;
  const isField = (field: unknown): field is string | undefined =>
    field === undefined || (typeof field === 'string' && field.length <= MAX_NAME_LENGTH);
  if (!isField(title) || !isField(body)) return undefined;
  return {
    into,
    id,
    ...(title !== undefined ? { title } : {}),
    ...(body !== undefined ? { body } : {}),
  };
}

const isNamed = (value: unknown): boolean =>
  isRecord(value) && typeof value['name'] === 'string' && typeof value['label'] === 'string';

/** What a form shows, or undefined when the value is not that. */
export function parseRecordFormView(value: unknown): RecordFormView | undefined {
  if (!isRecord(value) || parseRecordFormRequest(value) === undefined) return undefined;
  const { titles, bodies, others } = value;
  const lists = [titles, bodies].every(
    (list) => list === undefined || (Array.isArray(list) && list.every(isNamed)),
  );
  const counted =
    others === undefined ||
    (Array.isArray(others) &&
      others.every(
        (each: unknown) =>
          isRecord(each) && typeof each['path'] === 'string' && typeof each['count'] === 'number',
      ));
  const texts = ['refused', 'label', 'set', 'leaves', 'heading', 'richer'].every((name) =>
    optional(value[name], 'string'),
  );
  const numbers = ['records', 'references', 'moved'].every((name) =>
    optional(value[name], 'number'),
  );
  const flags = ['bodyOptional', 'added'].every((name) => optional(value[name], 'boolean'));
  return lists && counted && texts && numbers && flags
    ? (value as unknown as RecordFormView)
    : undefined;
}
