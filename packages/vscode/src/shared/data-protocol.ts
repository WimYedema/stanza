/**
 * The messages between the extension host and the webview of the data editor (ADR 0114). The host
 * reads the project and sends what the editor shows as plain data; the webview sends back what
 * the person asked for. Every message from the webview is checked here before the host acts on it.
 */

export type DataViewId = 'sets' | 'record-types' | 'document-types';

export const DATA_VIEWS: readonly DataViewId[] = ['sets', 'record-types', 'document-types'];

/** Where a record or a problem is written: a document at a block, or a line of a data file. */
export interface SourcePlace {
  readonly path: string;
  readonly nodeId?: string;
  readonly line?: number;
}

/** What the checks of the project make of a problem (ADR 0110). */
export type ProblemState = 'shown' | 'accepted' | 'suppressed';

export interface ProblemView {
  readonly severity: 'error' | 'warning' | 'info';
  readonly code: string;
  readonly message: string;
  readonly state: ProblemState;
  /** The place of the record it is about, counted from 1. */
  readonly place?: number;
  /** Where it is written. */
  readonly source?: SourcePlace;
  /** A value that is not allowed in a choice, which can be added to the type (ADR 0114). */
  readonly notAllowed?: { readonly field: string; readonly value: string };
}

export interface RecordRowView {
  readonly place: number;
  readonly key?: string;
  /** The values that fit their field, as text; a list is joined with ", ". */
  readonly values: Readonly<Record<string, string>>;
  readonly source?: SourcePlace;
  /** The count of its problems that are shown. */
  readonly problems: number;
}

/** Where a set is: in documents (a table), a data file, or the documents of a type. */
export type SetGroup = 'tables' | 'files' | 'documents';

export interface FieldColumn {
  readonly name: string;
  readonly label: string;
}

export interface ViewUse {
  readonly document: string;
  readonly nodeId?: string;
  readonly layout: string;
}

export interface Referral {
  /** The set whose records refer to this one. */
  readonly set: string;
  readonly field: string;
  /** How many of its records refer to one of this set. */
  readonly records: number;
}

export interface DataSetView {
  readonly name: string;
  readonly group: SetGroup;
  readonly catalogued: boolean;
  /** The source as the catalogue writes it, or the table or the type of the documents. */
  readonly source: string;
  readonly type: string;
  /** Where the type is named: the catalogue, the table's annotation, or the document type. */
  readonly typeFrom: 'catalogue' | 'annotation' | 'document-type';
  readonly key?: string;
  /** For a data file: owned by Stanza, or read only (ADR 0112). */
  readonly access?: 'owned' | 'read-only';
  readonly fields: readonly FieldColumn[];
  readonly records: readonly RecordRowView[];
  readonly problems: readonly ProblemView[];
  readonly views: readonly ViewUse[];
  readonly referredBy: readonly Referral[];
}

/** The type of a single value of a field, as `core` has it (ADR 0108). */
export type ValueType =
  | { readonly kind: 'text' }
  | { readonly kind: 'rich-text' }
  | { readonly kind: 'number' }
  | { readonly kind: 'choice'; readonly values: readonly string[] }
  | { readonly kind: 'date'; readonly month: boolean }
  | { readonly kind: 'yes-no' }
  | { readonly kind: 'reference'; readonly to: string };

/** The type of a field: a single value, or a list of values of one type. */
export type RecordFieldType = ValueType | { readonly kind: 'list'; readonly of: ValueType };

/** The kinds of field in the order an editor offers them, as `core` has it. */
export const RECORD_FIELD_KINDS: readonly RecordFieldType['kind'][] = [
  'text',
  'rich-text',
  'number',
  'choice',
  'date',
  'yes-no',
  'reference',
  'list',
];

/** How many records have a value of a choice; `allowed` is false for one the type does not list. */
export interface ValueCountView {
  readonly value: string;
  readonly count: number;
  readonly allowed: boolean;
}

export interface FieldView {
  readonly name: string;
  readonly label: string;
  readonly type: RecordFieldType;
  readonly required: boolean;
  readonly sequence?: string;
  /** How many records of the type's sets have a value in it. */
  readonly filled: number;
  /** For a choice: each value with how many records have it. */
  readonly counts?: readonly ValueCountView[];
  /** The views of the type's sets that filter or sort on it. */
  readonly views: readonly ViewUse[];
}

/** A form or a view in a document. */
export interface BlockUse {
  readonly document: string;
  readonly nodeId?: string;
}

export interface RecordTypeView {
  readonly name: string;
  readonly label: string;
  readonly key?: string;
  readonly fields: readonly FieldView[];
  /** How many records its sets have. */
  readonly records: number;
  /** The sets of the type. */
  readonly sets: readonly string[];
  /** The fields of other types that refer to it. */
  readonly referredBy: readonly { readonly type: string; readonly field: string }[];
  readonly forms: readonly BlockUse[];
  /** The views of its sets. */
  readonly views: readonly (ViewUse & { readonly data: string })[];
  /** The document types whose metadata it is. */
  readonly documentTypes: readonly string[];
}

/** A field as the inspector proposes it (ADR 0114). */
export interface FieldDraft {
  readonly name: string;
  readonly label: string;
  readonly type: RecordFieldType;
  readonly required: boolean;
  readonly sequence?: string;
}

/** A record that a change would make break, with the problems it would have. */
export interface EffectRecordView {
  readonly place: number;
  readonly key?: string;
  readonly source?: SourcePlace;
  readonly problems: readonly string[];
}

/** What a change of a field does, before it is kept (ADR 0114). */
export interface FieldEffectView {
  readonly sets: readonly {
    readonly set: string;
    readonly breaks: readonly EffectRecordView[];
    /** How many records would come to fit. */
    readonly fits: number;
  }[];
  readonly views: readonly {
    readonly document: string;
    readonly nodeId?: string;
    readonly data: string;
    readonly problems: readonly string[];
    readonly rows: { readonly before: number; readonly after: number };
  }[];
  /** Why the change cannot be kept: it would make `stanza.yaml` invalid. */
  readonly refused?: string;
}

export interface DocumentTypeView {
  readonly name: string;
  readonly record?: string;
  readonly fileName?: string;
  readonly sections: readonly {
    readonly heading: string;
    readonly level: number;
    readonly required: boolean;
  }[];
}

export interface DataModel {
  readonly sets: readonly DataSetView[];
  readonly recordTypes: readonly RecordTypeView[];
  readonly documentTypes: readonly DocumentTypeView[];
  readonly documentTypeNames: readonly string[];
  /** `metadata-fields`, the fields of every document, as a record type. */
  readonly everyDocument?: RecordTypeView;
  /** The problems of the catalogue that are shown, and those the baseline accepts. */
  readonly problemCount: { readonly shown: number; readonly accepted: number };
}

/** What the editor opens at: a view, with a set or a record type selected. */
export interface DataSelection {
  readonly view: DataViewId;
  readonly set?: string;
  readonly recordType?: string;
}

export type DataHostMessage =
  | { readonly type: 'model'; readonly model: DataModel }
  | {
      readonly type: 'refused';
      readonly title: string;
      readonly reasons: readonly { readonly message: string }[];
    }
  | { readonly type: 'select'; readonly selection: DataSelection }
  | { readonly type: 'origin'; readonly document?: string }
  | { readonly type: 'changes'; readonly count: number }
  | { readonly type: 'edit-refused'; readonly message: string }
  | { readonly type: 'field-effect'; readonly request: number; readonly effect: FieldEffectView };

/** A new entry of the catalogue (ADR 0108): a file or a table with a type, or documents. */
export interface NewSet {
  readonly name: string;
  readonly source?: string;
  readonly documents?: string;
  readonly type?: string;
}

export type DataWebviewMessage =
  | { readonly type: 'ready' }
  | { readonly type: 'open-as-text' }
  | { readonly type: 'diff' }
  | { readonly type: 'back-to-document' }
  | { readonly type: 'open-source'; readonly source: SourcePlace }
  | { readonly type: 'add-set'; readonly set: NewSet }
  | {
      readonly type: 'add-choice-value';
      readonly recordType: string;
      readonly field: string;
      readonly value: string;
    }
  /** What changing a field to the draft does; without a draft, removing it. */
  | {
      readonly type: 'preview-field';
      readonly request: number;
      readonly recordType: string;
      readonly field: string;
      readonly draft?: FieldDraft;
    }
  /** Keeps a change of a field; without a draft, removes it. */
  | {
      readonly type: 'change-field';
      readonly recordType: string;
      readonly field: string;
      readonly draft?: FieldDraft;
    }
  | { readonly type: 'add-field'; readonly recordType: string; readonly name: string }
  | {
      readonly type: 'move-field';
      readonly recordType: string;
      readonly field: string;
      readonly to: number;
    };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

export function parseSourcePlace(value: unknown): SourcePlace | undefined {
  if (!isObject(value)) return undefined;
  const path = text(value['path']);
  if (path === undefined) return undefined;
  const nodeId = text(value['nodeId']);
  const line = value['line'];
  return {
    path,
    ...(nodeId !== undefined ? { nodeId } : {}),
    ...(typeof line === 'number' && Number.isInteger(line) && line > 0 ? { line } : {}),
  };
}

function parseNewSet(value: unknown): NewSet | undefined {
  if (!isObject(value)) return undefined;
  const name = text(value['name']);
  if (name === undefined) return undefined;
  const source = text(value['source']);
  const documents = text(value['documents']);
  const type = text(value['type']);
  if ((source === undefined) === (documents === undefined)) return undefined;
  return {
    name,
    ...(source !== undefined ? { source } : {}),
    ...(documents !== undefined ? { documents } : {}),
    ...(type !== undefined ? { type } : {}),
  };
}

const strings = (value: unknown): readonly string[] | undefined =>
  Array.isArray(value) && value.every((each) => typeof each === 'string') ? value : undefined;

function parseValueType(value: unknown): ValueType | undefined {
  if (!isObject(value)) return undefined;
  switch (value['kind']) {
    case 'text':
    case 'rich-text':
    case 'number':
    case 'yes-no':
      return { kind: value['kind'] };
    case 'choice': {
      const values = strings(value['values']);
      return values === undefined ? undefined : { kind: 'choice', values };
    }
    case 'date':
      return { kind: 'date', month: value['month'] === true };
    case 'reference': {
      const to = text(value['to']);
      return to === undefined ? undefined : { kind: 'reference', to };
    }
    default:
      return undefined;
  }
}

/** The type of a field, or undefined for anything that is not one. */
export function parseFieldType(value: unknown): RecordFieldType | undefined {
  if (!isObject(value) || !RECORD_FIELD_KINDS.includes(value['kind'] as never)) return undefined;
  if (value['kind'] !== 'list') return parseValueType(value);
  const of = parseValueType(value['of']);
  return of === undefined ? undefined : { kind: 'list', of };
}

function parseFieldDraft(value: unknown): FieldDraft | undefined {
  if (!isObject(value)) return undefined;
  const name = text(value['name']);
  const label = value['label'];
  const type = parseFieldType(value['type']);
  const sequence = text(value['sequence']);
  if (name === undefined || typeof label !== 'string' || type === undefined) return undefined;
  return {
    name,
    label,
    type,
    required: value['required'] === true,
    ...(sequence !== undefined ? { sequence } : {}),
  };
}

/** A message of the webview, or undefined for anything that is not one. */
export function parseDataWebviewMessage(raw: unknown): DataWebviewMessage | undefined {
  if (!isObject(raw)) return undefined;
  switch (raw['type']) {
    case 'ready':
    case 'open-as-text':
    case 'diff':
    case 'back-to-document':
      return { type: raw['type'] };
    case 'open-source': {
      const source = parseSourcePlace(raw['source']);
      return source === undefined ? undefined : { type: 'open-source', source };
    }
    case 'add-set': {
      const set = parseNewSet(raw['set']);
      return set === undefined ? undefined : { type: 'add-set', set };
    }
    case 'add-choice-value': {
      const recordType = text(raw['recordType']);
      const field = text(raw['field']);
      const value = text(raw['value']);
      if (recordType === undefined || field === undefined || value === undefined) return undefined;
      return { type: 'add-choice-value', recordType, field, value };
    }
    case 'preview-field':
    case 'change-field': {
      const recordType = text(raw['recordType']);
      const field = text(raw['field']);
      const draft = raw['draft'] === undefined ? undefined : parseFieldDraft(raw['draft']);
      if (recordType === undefined || field === undefined) return undefined;
      if (raw['draft'] !== undefined && draft === undefined) return undefined;
      const fields = { recordType, field, ...(draft !== undefined ? { draft } : {}) };
      if (raw['type'] === 'change-field') return { type: 'change-field', ...fields };
      const request = raw['request'];
      return typeof request === 'number' && Number.isInteger(request)
        ? { type: 'preview-field', request, ...fields }
        : undefined;
    }
    case 'add-field': {
      const recordType = text(raw['recordType']);
      const name = text(raw['name']);
      return recordType === undefined || name === undefined
        ? undefined
        : { type: 'add-field', recordType, name };
    }
    case 'move-field': {
      const recordType = text(raw['recordType']);
      const field = text(raw['field']);
      const to = raw['to'];
      if (recordType === undefined || field === undefined) return undefined;
      return typeof to === 'number' && Number.isInteger(to) && to >= 0
        ? { type: 'move-field', recordType, field, to }
        : undefined;
    }
    default:
      return undefined;
  }
}

/** A selection from the argument of the command, or undefined for anything else. */
export function parseDataSelection(value: unknown): DataSelection | undefined {
  if (!isObject(value)) return undefined;
  const set = text(value['set']);
  const recordType = text(value['recordType']);
  if (set !== undefined) return { view: 'sets', set };
  if (recordType !== undefined) return { view: 'record-types', recordType };
  return undefined;
}
