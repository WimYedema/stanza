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

export interface RecordTypeView {
  readonly name: string;
  readonly label: string;
  readonly key?: string;
  readonly fields: readonly {
    readonly name: string;
    readonly label: string;
    readonly kind: string;
    readonly required: boolean;
  }[];
  /** The sets of the type. */
  readonly sets: readonly string[];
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
  | { readonly type: 'edit-refused'; readonly message: string };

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
