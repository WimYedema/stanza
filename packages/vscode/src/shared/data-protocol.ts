/**
 * The messages between the extension host and the webview of the data editor (ADR 0114). The host
 * reads the project and sends what the editor shows as plain data; the webview sends back what
 * the person asked for. Every message from the webview is checked here before the host acts on it.
 */

import {
  parseProjectChange,
  parseProjectSetting,
  type ProjectChange,
  type ProjectSettingId,
  type ProjectView,
} from './project-settings.js';

export type DataViewId = 'sets' | 'record-types' | 'document-types' | 'project';

export const DATA_VIEWS: readonly DataViewId[] = [
  'sets',
  'record-types',
  'document-types',
  'project',
];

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

/** A value of a field as the inspector edits it: text, or the items of a list. */
export type FieldValue = string | readonly string[];

/**
 * A record of an owned data file as the page shows it, for an edit of it. The file may have changed
 * since, so its key names it (B-467); the place and the count serve a record whose key is missing
 * or not its own.
 */
export interface ShownRecord {
  /** Its key, when it has one. */
  readonly key?: string;
  /** Its place in the set, counted from 1. */
  readonly place: number;
  /** How many records the set had. */
  readonly of: number;
}

/** A record that refers to another by its key. */
export interface RecordReferral {
  readonly set: string;
  readonly place: number;
  readonly key?: string;
  readonly field: string;
  readonly source?: SourcePlace;
}

export interface RecordRowView {
  readonly place: number;
  readonly key?: string;
  /** The values that fit their field, as text; a list is joined with ", ". */
  readonly values: Readonly<Record<string, string>>;
  /** The items of each value that is a list, to sort and filter by. */
  readonly lists?: Readonly<Record<string, readonly string[]>>;
  /**
   * For a record of an owned data file (ADR 0112), the values as they are written, fitting or not,
   * for the inspector to edit: yes and no as `yes` and `no`, a list as its items.
   */
  readonly written?: Readonly<Record<string, FieldValue>>;
  /** For a record of an owned data file: the records of the project that refer to its key. */
  readonly referredBy?: readonly RecordReferral[];
  readonly source?: SourcePlace;
  /**
   * What the record stays in when it moves (ADR 0185): its data file, its table, or its group in
   * its document; undefined in a set whose order cannot be changed.
   */
  readonly room?: string;
  /** The count of its problems that are shown. */
  readonly problems: number;
}

/** Where a set is: in documents (a table), a data file, or the documents of a type. */
export type SetGroup = 'tables' | 'files' | 'documents';

export interface FieldColumn {
  readonly name: string;
  readonly label: string;
  readonly type: RecordFieldType;
}

export interface ViewUse {
  readonly document: string;
  readonly nodeId?: string;
  /** What names the view in its document: its caption, else the heading of its section. */
  readonly name?: string;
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
  /** For an owned file whose key field has a sequence: the key a new record gets. */
  readonly nextKey?: string;
  /** The label of the field that says which group a record is in, when its sections have groups. */
  readonly groupLabel?: string;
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
  | { readonly kind: 'number'; readonly unit?: string; readonly decimals?: number }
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

/**
 * Where a field of the records of a document type gets its value (ADR 0118, ADR 0126): the heading
 * one level up, the text under the heading, the heading's text, the key before it, or the record's
 * own list of fields where another type gives it from the document and this one does not.
 */
export type FieldSourceKind = 'group' | 'body' | 'title' | 'key' | 'fields';

export interface FieldSourceView {
  readonly documentType: string;
  readonly kind: FieldSourceKind;
}

export interface FieldView {
  readonly name: string;
  readonly label: string;
  readonly type: RecordFieldType;
  readonly required: boolean;
  /** The cell style of a value of a choice (ADR 0181), by the value. */
  readonly styles?: Readonly<Record<string, string>>;
  readonly sequence?: string;
  /** How many records of the type's sets have a value in it. */
  readonly filled: number;
  /** For a choice: each value with how many records have it. */
  readonly counts?: readonly ValueCountView[];
  /** The views of the type's sets that filter or sort on it. */
  readonly views: readonly ViewUse[];
  /** Where the document types whose records are of this type take its value from. */
  readonly sources?: readonly FieldSourceView[];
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
  /** The cell style of a value of a choice (ADR 0181), by the value. */
  readonly styles?: Readonly<Record<string, string>>;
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
  /** Why the change cannot be kept: it would make `keimeno.yaml` invalid. */
  readonly refused?: string;
}

/** What a section may hold, as `core` has it (ADR 0109). */
export type SectionContentView =
  | { readonly kind: 'text' | 'table' | 'code' | 'figure' }
  | { readonly kind: 'typed-table' | 'form'; readonly recordType: string };

/** A document of a type that breaks the rule of a section, with what the checks make of it. */
export interface SectionBreakView {
  readonly path: string;
  /** Where the first problem is: the section's heading or a block in it, or the document. */
  readonly source: SourcePlace;
  readonly problems: readonly string[];
  /** Shown when one of its problems is; else accepted by the baseline, or suppressed. */
  readonly state: ProblemState;
}

export interface SectionView {
  readonly heading: string;
  readonly level: number;
  readonly required: boolean;
  /** What it may hold; anything without it. */
  readonly content?: readonly SectionContentView[];
  /** The documents of the type that break its rule. */
  readonly breaks: readonly SectionBreakView[];
}

/** The records in the sections of a document type (ADR 0118), as the editor shows them. */
export interface RecordsRuleView {
  readonly type: string;
  readonly level: number;
  readonly body?: string;
  readonly group?: { readonly level: number; readonly field: string };
  readonly heading?: string;
}

export interface DocumentTypeView {
  readonly name: string;
  /** The record type of its metadata. */
  readonly record?: string;
  /** The records in its sections. */
  readonly records?: RecordsRuleView;
  /** The key field of its record type, its sequence, and the key of a new document. */
  readonly key?: string;
  readonly sequence?: string;
  readonly nextKey?: string;
  readonly fileName?: string;
  /** The file of a new document, as an example of the file name. */
  readonly example: string;
  /** How many documents of the project have the type. */
  readonly documents: number;
  readonly sections: readonly SectionView[];
}

/** A section's rule as the inspector proposes it (ADR 0114). */
export interface SectionDraft {
  readonly heading: string;
  readonly level: number;
  readonly required: boolean;
  readonly content?: readonly SectionContentView[];
}

/**
 * A change of a section of a document type, shown with what it does before it is kept: its rule
 * set to a draft, the section removed, or moved to another place in the type's order.
 */
export type SectionChange =
  | { readonly kind: 'set'; readonly draft: SectionDraft }
  | { readonly kind: 'remove' }
  | { readonly kind: 'move'; readonly to: number };

/** What a change of a section's rule does to the documents of its type, before it is kept. */
export interface SectionEffectView {
  /** The documents that fit now and would no longer fit, with the problems they would have. */
  readonly breaks: readonly { readonly path: string; readonly problems: readonly string[] }[];
  /** The documents that do not fit now and would come to fit. */
  readonly fits: readonly string[];
  /** Why the change cannot be kept: it would make `keimeno.yaml` invalid. */
  readonly refused?: string;
}

/** A cell style of the stylesheet as the inspector offers and draws it (ADR 0181). */
export interface CellStyleView {
  readonly name: string;
  readonly label: string;
  /** `#RRGGBB`, as resolved from the tokens. */
  readonly background?: string;
  readonly color?: string;
  readonly bold?: boolean;
  readonly italic?: boolean;
}

export interface DataModel {
  readonly sets: readonly DataSetView[];
  readonly recordTypes: readonly RecordTypeView[];
  readonly documentTypes: readonly DocumentTypeView[];
  readonly documentTypeNames: readonly string[];
  /** The cell styles of the stylesheet, which the values of a choice can have. */
  readonly cellStyles: readonly CellStyleView[];
  /** The settings of the project (ADR 0215). */
  readonly project: ProjectView;
  /** The problems of the catalogue that are shown, and those the baseline accepts. */
  readonly problemCount: { readonly shown: number; readonly accepted: number };
}

/** What the editor opens at: a view, with a set or a record type selected. */
export interface DataSelection {
  readonly view: DataViewId;
  readonly set?: string;
  readonly recordType?: string;
  /** In the view Project, the setting whose field gets the focus. */
  readonly setting?: ProjectSettingId;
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
  | { readonly type: 'field-effect'; readonly request: number; readonly effect: FieldEffectView }
  /** A record was added to an owned file at this place, to be selected. */
  | { readonly type: 'record-added'; readonly set: string; readonly place: number }
  | {
      readonly type: 'section-effect';
      readonly request: number;
      readonly effect: SectionEffectView;
    }
  | {
      readonly type: 'project-effect';
      readonly request: number;
      readonly effect: SectionEffectView;
    }
  /** A value of a setting that was not written, and why. */
  | {
      readonly type: 'setting-refused';
      readonly setting: ProjectSettingId;
      readonly message: string;
    };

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
    }
  /** Sets a field of a record of an owned data file; an empty value removes it. */
  | {
      readonly type: 'edit-record';
      readonly set: string;
      readonly record: ShownRecord;
      readonly field: string;
      readonly value: FieldValue;
    }
  /** Adds a record with the next key at the end of an owned data file. */
  | { readonly type: 'add-record'; readonly set: string }
  /** Removes a record of an owned data file. */
  | { readonly type: 'remove-record'; readonly set: string; readonly record: ShownRecord }
  /** Moves a record to before another, or to the end of its file, table or group (ADR 0185). */
  | {
      readonly type: 'move-record';
      readonly set: string;
      readonly record: ShownRecord;
      readonly before?: ShownRecord;
    }
  /** What a change of the section at `index` does. */
  | {
      readonly type: 'preview-section';
      readonly request: number;
      readonly documentType: string;
      readonly index: number;
      readonly change: SectionChange;
    }
  /** Keeps a change of the section at `index`. */
  | {
      readonly type: 'change-section';
      readonly documentType: string;
      readonly index: number;
      readonly change: SectionChange;
    }
  /** Adds an optional section with this heading at the end of the type's sections. */
  | { readonly type: 'add-section'; readonly documentType: string; readonly heading: string }
  /** What a change of the project does to its documents (ADR 0215). */
  | { readonly type: 'preview-project'; readonly request: number; readonly change: ProjectChange }
  | { readonly type: 'change-project'; readonly change: ProjectChange }
  /** Opens the style editor of the project. */
  | { readonly type: 'edit-styles' };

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
    case 'yes-no':
      return { kind: value['kind'] };
    case 'number': {
      const unit = text(value['unit']);
      const { decimals } = value;
      return {
        kind: 'number',
        ...(unit !== undefined ? { unit } : {}),
        ...(typeof decimals === 'number' ? { decimals } : {}),
      };
    }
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

/** The cell styles of the values of a choice, those that name one. */
function parseValueStyles(value: unknown): Readonly<Record<string, string>> | undefined {
  if (!isObject(value)) return undefined;
  const styles = Object.entries(value).flatMap(([of, style]): [string, string][] => {
    const name = text(style);
    return name === undefined ? [] : [[of, name]];
  });
  return styles.length === 0 ? undefined : Object.fromEntries(styles);
}

function parseFieldDraft(value: unknown): FieldDraft | undefined {
  if (!isObject(value)) return undefined;
  const name = text(value['name']);
  const label = value['label'];
  const type = parseFieldType(value['type']);
  const sequence = text(value['sequence']);
  if (name === undefined || typeof label !== 'string' || type === undefined) return undefined;
  const styles = parseValueStyles(value['styles']);
  return {
    name,
    label,
    type,
    required: value['required'] === true,
    ...(styles !== undefined ? { styles } : {}),
    ...(sequence !== undefined ? { sequence } : {}),
  };
}

const PLAIN_CONTENT: readonly string[] = ['text', 'table', 'code', 'figure'];

function parseSectionContent(value: unknown): SectionContentView | undefined {
  if (!isObject(value)) return undefined;
  const kind = value['kind'];
  if (typeof kind === 'string' && PLAIN_CONTENT.includes(kind)) {
    return { kind: kind as 'text' | 'table' | 'code' | 'figure' };
  }
  const recordType = text(value['recordType']);
  return (kind === 'typed-table' || kind === 'form') && recordType !== undefined
    ? { kind, recordType }
    : undefined;
}

function parseSectionDraft(value: unknown): SectionDraft | undefined {
  if (!isObject(value)) return undefined;
  const heading = text(value['heading']);
  const level = value['level'];
  if (heading === undefined || typeof level !== 'number' || !Number.isInteger(level)) {
    return undefined;
  }
  if (level < 1 || level > 6) return undefined;
  const raw = value['content'];
  let content: SectionContentView[] | undefined;
  if (raw !== undefined) {
    if (!Array.isArray(raw) || raw.length === 0) return undefined;
    content = [];
    for (const item of raw) {
      const read = parseSectionContent(item);
      if (read === undefined) return undefined;
      content.push(read);
    }
  }
  return {
    heading,
    level,
    required: value['required'] === true,
    ...(content !== undefined ? { content } : {}),
  };
}

function parseSectionChange(value: unknown): SectionChange | undefined {
  if (!isObject(value)) return undefined;
  switch (value['kind']) {
    case 'set': {
      const draft = parseSectionDraft(value['draft']);
      return draft === undefined ? undefined : { kind: 'set', draft };
    }
    case 'remove':
      return { kind: 'remove' };
    case 'move': {
      const to = value['to'];
      return typeof to === 'number' && Number.isInteger(to) && to >= 0
        ? { kind: 'move', to }
        : undefined;
    }
    default:
      return undefined;
  }
}

function parseShownRecord(raw: unknown): ShownRecord | undefined {
  if (!isObject(raw)) return undefined;
  const { key, place, of } = raw;
  if (key !== undefined && typeof key !== 'string') return undefined;
  if (typeof place !== 'number' || !Number.isInteger(place) || place < 1) return undefined;
  if (typeof of !== 'number' || !Number.isInteger(of) || of < place) return undefined;
  return { ...(key !== undefined ? { key } : {}), place, of };
}

/** A message of the webview, or undefined for anything that is not one. */
export function parseDataWebviewMessage(raw: unknown): DataWebviewMessage | undefined {
  if (!isObject(raw)) return undefined;
  switch (raw['type']) {
    case 'ready':
    case 'open-as-text':
    case 'diff':
    case 'back-to-document':
    case 'edit-styles':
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
    case 'edit-record': {
      const set = text(raw['set']);
      const field = text(raw['field']);
      const record = parseShownRecord(raw['record']);
      const value = raw['value'];
      const parsed = typeof value === 'string' ? value : strings(value);
      if (set === undefined || field === undefined || parsed === undefined) return undefined;
      return record === undefined
        ? undefined
        : { type: 'edit-record', set, record, field, value: parsed };
    }
    case 'add-record': {
      const set = text(raw['set']);
      return set === undefined ? undefined : { type: 'add-record', set };
    }
    case 'remove-record': {
      const set = text(raw['set']);
      const record = parseShownRecord(raw['record']);
      return set === undefined || record === undefined
        ? undefined
        : { type: 'remove-record', set, record };
    }
    case 'move-record': {
      const set = text(raw['set']);
      const record = parseShownRecord(raw['record']);
      const before = raw['before'] === undefined ? undefined : parseShownRecord(raw['before']);
      if (set === undefined || record === undefined) return undefined;
      if (raw['before'] !== undefined && before === undefined) return undefined;
      return { type: 'move-record', set, record, ...(before !== undefined ? { before } : {}) };
    }
    case 'preview-section':
    case 'change-section': {
      const documentType = text(raw['documentType']);
      const index = raw['index'];
      const change = parseSectionChange(raw['change']);
      if (documentType === undefined || typeof index !== 'number') return undefined;
      if (!Number.isInteger(index) || index < 0 || change === undefined) return undefined;
      const fields = { documentType, index, change };
      if (raw['type'] === 'change-section') return { type: 'change-section', ...fields };
      const request = raw['request'];
      return typeof request === 'number' && Number.isInteger(request)
        ? { type: 'preview-section', request, ...fields }
        : undefined;
    }
    case 'add-section': {
      const documentType = text(raw['documentType']);
      const heading = text(raw['heading']);
      return documentType === undefined || heading === undefined
        ? undefined
        : { type: 'add-section', documentType, heading };
    }
    case 'preview-project':
    case 'change-project': {
      const change = parseProjectChange(raw['change']);
      const { type, request } = raw;
      if (change === undefined) return undefined;
      if (type === 'change-project') return { type, change };
      return typeof request === 'number' && Number.isInteger(request)
        ? { type: 'preview-project', request, change }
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
  if (value['view'] === 'project') {
    const setting = parseProjectSetting(value['setting']);
    return { view: 'project', ...(setting !== undefined ? { setting } : {}) };
  }
  return undefined;
}
