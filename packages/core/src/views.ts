import { valueCellStyle } from './cell-styles.js';
import type { ColumnAlign } from './document.js';
import { afterNumbers, labelWithUnit, unitAfter, type NumberType } from './number-columns.js';
import type { StyleName } from './style-name.js';
import type { CheckedRecord, CheckedSet } from './data-sets.js';
import type { Diagnostic } from './diagnostic.js';
import {
  KEY_FIELD_NAME,
  recordField,
  type RecordField,
  type RecordFieldType,
  type RecordType,
  type ValueType,
} from './record-types.js';
import { readFieldValue, type FieldValue } from './record-values.js';
import {
  DEFAULT_VALUE_FORMATS,
  formatValue,
  type ReferenceText,
  type ValueFormats,
} from './value-formats.js';

const TEXT: RecordFieldType = { kind: 'text' };

/** The kind of the `keimeno-view` block (ADR 0111). */
export const VIEW_STANZA_KIND = 'view';

export type ViewLayout = 'grid' | 'key-value';

export interface ViewSort {
  readonly field: string;
  /** True for `-field`: the other way round. */
  readonly descending: boolean;
}

export interface ViewFilter {
  readonly field: string;
  /** The values of which any matches, as written; numbers are read as their text. */
  readonly values: readonly (string | boolean)[];
}

/** How a view draws its groups: a row above each, or one merged cell beside its rows. */
export type ViewGroupForm = 'rows' | 'cells';

/** The field a view groups its rows by (ADR 0184). */
export interface ViewGroup {
  readonly field: string;
  /** True for `-field`: the groups the other way round. */
  readonly descending: boolean;
  readonly as: ViewGroupForm;
}

/** A view, as its block defines it (ADR 0111). */
export interface ViewDefinition {
  /** The name of a set of the catalogue. */
  readonly data: string;
  readonly layout: ViewLayout;
  /** The fields to show, in order; all the fields of the record type when left out. */
  readonly fields?: readonly string[];
  readonly filter: readonly ViewFilter[];
  /** The field its rows are grouped by, in a grid (ADR 0184). */
  readonly group?: ViewGroup;
  readonly sort: readonly ViewSort[];
  /** For a key-value view: the key of the one record to show. */
  readonly key?: string;
  /** False when its rows are not written into the file (ADR 0150): drawn only. */
  readonly written?: false;
}

const VIEW_KEYS = [
  'data',
  'layout',
  'fields',
  'filter',
  'group',
  'sort',
  'key',
  'written',
] as const;

const kind = (value: unknown): string =>
  value === null
    ? 'nothing'
    : Array.isArray(value)
      ? 'a list'
      : typeof value === 'object'
        ? 'a mapping'
        : `${typeof value} ${JSON.stringify(value)}`;

/** A field name with `-` before it for the other way round, as `sort` and `group` write it. */
const ordered = (name: string): ViewSort =>
  name.startsWith('-')
    ? { field: name.slice(1).trim(), descending: true }
    : { field: name, descending: false };

/** Reads `group`: the name of a field, or a mapping of `by` and `as` (ADR 0184). */
function readGroup(
  value: unknown,
  invalid: (message: string, path?: string) => void,
): ViewGroup | undefined {
  if (value === undefined) return undefined;
  const isMapping = typeof value === 'object' && value !== null && !Array.isArray(value);
  const map = (isMapping ? value : { by: value }) as Readonly<Record<string, unknown>>;
  for (const key of Object.keys(map)) {
    if (key !== 'by' && key !== 'as') {
      invalid(`Unknown property "${key}"; a group has by and as.`, `group.${key}`);
    }
  }
  const by = typeof map['by'] === 'string' ? ordered(map['by'].trim()) : undefined;
  if (by === undefined || by.field === '') {
    invalid(
      `"group" names the field to group by, as in group: status; found ${kind(map['by'])}.`,
      'group',
    );
    return undefined;
  }
  let as: ViewGroupForm = 'rows';
  if (map['as'] === 'rows' || map['as'] === 'cells') as = map['as'];
  else if (map['as'] !== undefined) {
    invalid(`"as" is rows or cells; found ${kind(map['as'])}.`, 'group.as');
  }
  return { ...by, as };
}

/**
 * Reads the body of a `keimeno-view` block, as `format` parsed it from YAML. A property that is
 * wrong is an `invalid-view` error and is left out; without `data` there is no view.
 */
export function readView(body: unknown): {
  readonly view: ViewDefinition | undefined;
  readonly diagnostics: readonly Diagnostic[];
} {
  const diagnostics: Diagnostic[] = [];
  const invalid = (message: string, path?: string): void => {
    diagnostics.push({
      severity: 'error',
      code: 'invalid-view',
      message,
      ...(path !== undefined ? { path } : {}),
    });
  };
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    invalid(`A view is a mapping with at least "data", the set it shows; found ${kind(body)}.`);
    return { view: undefined, diagnostics };
  }
  const map = body as Readonly<Record<string, unknown>>;
  for (const key of Object.keys(map)) {
    if (!(VIEW_KEYS as readonly string[]).includes(key)) {
      invalid(`Unknown property "${key}"; a view has ${VIEW_KEYS.join(', ')}.`, key);
    }
  }

  const names = (key: 'fields' | 'sort'): string[] | undefined => {
    const value = map[key];
    if (value === undefined) return undefined;
    if (
      !Array.isArray(value) ||
      value.length === 0 ||
      !value.every((item) => typeof item === 'string' && item.trim() !== '')
    ) {
      invalid(
        `"${key}" is a list of field names, as in ${key}: [a, b]; found ${kind(value)}.`,
        key,
      );
      return undefined;
    }
    return value.map((item: string) => item.trim());
  };

  let data: string | undefined;
  if (typeof map.data === 'string' && map.data.trim() !== '') data = map.data.trim();
  else
    invalid(
      `"data" names the set of the catalogue the view shows; found ${kind(map.data)}.`,
      'data',
    );

  let layout: ViewLayout = 'grid';
  if (map.layout === 'grid' || map.layout === 'key-value') layout = map.layout;
  else if (map.layout !== undefined) {
    invalid(`"layout" is grid or key-value; found ${kind(map.layout)}.`, 'layout');
  }

  const fields = names('fields');
  if (fields !== undefined) {
    const seen = new Set<string>();
    for (const [index, field] of fields.entries()) {
      if (seen.has(field))
        invalid(`"${field}" is in fields more than once.`, `fields[${String(index)}]`);
      seen.add(field);
    }
  }

  const sort: ViewSort[] = (names('sort') ?? []).map(ordered);

  let group = readGroup(map['group'], invalid);
  if (group !== undefined && layout === 'key-value') {
    invalid('A key-value view shows one record, so it has no groups; leave out "group".', 'group');
    group = undefined;
  }

  const filter: ViewFilter[] = [];
  if (map.filter !== undefined) {
    if (typeof map.filter !== 'object' || map.filter === null || Array.isArray(map.filter)) {
      invalid(
        `"filter" is a mapping of fields to values, as in filter: { status: open }; found ${kind(map.filter)}.`,
        'filter',
      );
    } else {
      for (const [field, value] of Object.entries(map.filter as Record<string, unknown>)) {
        const items = Array.isArray(value) ? (value as unknown[]) : [value];
        const scalar = (item: unknown): item is string | number | boolean =>
          typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean';
        if (items.length === 0 || !items.every(scalar)) {
          invalid(
            `The filter on "${field}" is a value or a list of values; found ${kind(value)}.`,
            `filter.${field}`,
          );
          continue;
        }
        filter.push({
          field,
          values: items.map((item) => (typeof item === 'number' ? String(item) : item)),
        });
      }
    }
  }

  let key: string | undefined;
  if (map.key !== undefined) {
    if (typeof map.key === 'string' || typeof map.key === 'number') {
      key = String(map.key).trim();
      if (layout !== 'key-value') {
        invalid('"key" names the one record of a key-value view; give layout: key-value.', 'key');
        key = undefined;
      }
    } else {
      invalid(`"key" is the key of one record; found ${kind(map.key)}.`, 'key');
    }
  }

  // Whether the rows are written into the file (ADR 0150); true is the default and is not kept.
  let written: false | undefined;
  if (map.written === false) written = false;
  else if (map.written !== undefined && map.written !== true) {
    invalid(`"written" is true or false; found ${kind(map.written)}.`, 'written');
  }

  if (data === undefined) return { view: undefined, diagnostics };
  return {
    view: {
      data,
      layout,
      ...(fields !== undefined ? { fields } : {}),
      filter,
      ...(group !== undefined ? { group } : {}),
      sort,
      ...(key !== undefined ? { key } : {}),
      ...(written !== undefined ? { written } : {}),
    },
    diagnostics,
  };
}

// ---------------------------------------------------------------------------------------------
// Checks against the catalogue

export interface ViewContext {
  /** The sets of the catalogue, read and checked, by name. */
  readonly sets: ReadonlyMap<string, CheckedSet>;
  /** The names of the sets that have errors of their own (ADR 0108). */
  readonly invalidSets?: ReadonlySet<string>;
}

const isFilterType = (type: RecordFieldType): type is ValueType =>
  type.kind === 'choice' || type.kind === 'yes-no';

/** Whether a view can group by a field of this type: one value, which is no rich text (ADR 0184). */
export const isGroupType = (type: RecordFieldType): boolean =>
  type.kind !== 'list' && type.kind !== 'rich-text';

/** The names of the fields a view shows as columns: not the one it groups by, which is the group. */
function shownFields(view: ViewDefinition, type: RecordType): readonly string[] {
  const names =
    view.fields ?? type.fields.filter((field) => field.builtIn !== true).map((f) => f.name);
  return names.filter((name) => name !== view.group?.field);
}

/** A field a view can name: a field of the type, or `key`, the key of Stanza's own. */
function hasField(type: RecordType, name: string): boolean {
  return name === KEY_FIELD_NAME || recordField(type, name) !== undefined;
}

/**
 * Checks a view against the catalogue (ADR 0111): the set it names, the fields it shows, filters
 * and sorts by, and the values of its filter. A set with errors gives a warning, since the view
 * may then be wrong. Whether a key-value view finds one record is `drawView`'s to say.
 */
export function checkView(view: ViewDefinition, context: ViewContext): readonly Diagnostic[] {
  const set = context.sets.get(view.data);
  if (set === undefined) {
    const known = [...context.sets.keys()].sort();
    return [
      {
        severity: 'error',
        code: 'unknown-set',
        message: `"${view.data}" is no set of the catalogue${known.length > 0 ? `; the sets are ${known.join(', ')}` : ''}.`,
        path: 'data',
      },
    ];
  }
  const diagnostics: Diagnostic[] = [];
  const { type } = set;
  const unknownField = (name: string, path: string): void => {
    diagnostics.push({
      severity: 'error',
      code: 'unknown-view-field',
      message: `"${name}" is no field of ${type.name}; its fields are ${type.fields.map((field) => field.name).join(', ')}.`,
      path,
    });
  };
  if (context.invalidSets?.has(view.data) === true) {
    diagnostics.push({
      severity: 'warning',
      code: 'view-of-invalid-set',
      message: `The set "${view.data}" has errors of its own, so this view may be wrong.`,
      path: 'data',
    });
  }
  view.fields?.forEach((name, index) => {
    if (!hasField(type, name)) unknownField(name, `fields[${String(index)}]`);
  });
  view.sort.forEach((sort, index) => {
    if (!hasField(type, sort.field)) unknownField(sort.field, `sort[${String(index)}]`);
  });
  if (view.group !== undefined) {
    const { field: name } = view.group;
    const field = recordField(type, name);
    if (field === undefined) unknownField(name, 'group');
    else if (!isGroupType(field.type)) {
      diagnostics.push({
        severity: 'error',
        code: 'group-field-type',
        message: `A view groups by a field with one value of plain text; "${name}" is ${
          field.type.kind === 'list' ? 'a list' : field.type.kind
        }.`,
        path: 'group',
      });
    } else if (shownFields(view, type).length === 0) {
      diagnostics.push({
        severity: 'error',
        code: 'invalid-view',
        message: `The view shows no field besides "${name}", which it groups by; add one to "fields".`,
        path: 'fields',
      });
    }
  }
  for (const filter of view.filter) {
    const path = `filter.${filter.field}`;
    const field = recordField(type, filter.field);
    if (field === undefined) {
      unknownField(filter.field, path);
      continue;
    }
    if (!isFilterType(field.type)) {
      diagnostics.push({
        severity: 'error',
        code: 'filter-field-type',
        message: `A view filters on a choice or yes-no field; "${filter.field}" is ${field.type.kind}.`,
        path,
      });
      continue;
    }
    for (const value of filter.values) {
      const read = readFieldValue(field.type, value);
      if (!read.ok) {
        diagnostics.push({
          severity: 'error',
          code: 'filter-field-type',
          message: `The filter on "${filter.field}": ${String(value)} is not ${
            field.type.kind === 'choice' ? `one of ${field.type.values.join(', ')}` : 'yes or no'
          }.`,
          path,
        });
      }
    }
  }
  return diagnostics;
}

// ---------------------------------------------------------------------------------------------
// Filtering and sorting

/** The records of a set that the filter of a view keeps, in the order of the set. */
export function filterRecords(view: ViewDefinition, set: CheckedSet): readonly CheckedRecord[] {
  // A filter on a field or value the view's check reports is passed over here.
  const filters = view.filter.flatMap((filter) => {
    const field = recordField(set.type, filter.field);
    if (field === undefined || !isFilterType(field.type)) return [];
    const type = field.type;
    const values = filter.values.flatMap((value) => {
      const read = readFieldValue(type, value);
      return read.ok && typeof read.value === 'string' ? [read.value] : [];
    });
    return [{ field: filter.field, values: new Set(values) }];
  });
  return set.records.filter((record) =>
    filters.every((filter) => {
      const value = record.values.get(filter.field);
      return typeof value === 'string' && filter.values.has(value);
    }),
  );
}

/** Case folding that is the same on every machine: upper then lower case, so `ß` meets `ss`. */
const fold = (text: string): string => text.toUpperCase().toLowerCase();

/** Compares two texts by their Unicode code points. */
export function compareCodePoints(a: string, b: string): number {
  const x = Array.from(a);
  const y = Array.from(b);
  for (let i = 0; i < Math.min(x.length, y.length); i += 1) {
    const difference = (x[i]?.codePointAt(0) ?? 0) - (y[i]?.codePointAt(0) ?? 0);
    if (difference !== 0) return difference;
  }
  return x.length - y.length;
}

function compareSingle(type: ValueType, a: string, b: string): number {
  switch (type.kind) {
    case 'choice':
      return type.values.indexOf(a) - type.values.indexOf(b);
    case 'number':
      return Math.sign(Number(a) - Number(b));
    case 'date':
      return compareCodePoints(a, b);
    case 'yes-no':
      return (a === 'yes' ? 1 : 0) - (b === 'yes' ? 1 : 0);
    case 'text':
    case 'rich-text':
    case 'reference':
      return compareCodePoints(fold(a), fold(b));
  }
}

function compareValues(type: RecordFieldType, a: FieldValue, b: FieldValue): number {
  const single = type.kind === 'list' ? type.of : type;
  const x = typeof a === 'string' ? [a] : a;
  const y = typeof b === 'string' ? [b] : b;
  for (let i = 0; i < Math.min(x.length, y.length); i += 1) {
    const difference = compareSingle(single, x[i] ?? '', y[i] ?? '');
    if (difference !== 0) return difference;
  }
  return x.length - y.length;
}

const isEmpty = (value: FieldValue | undefined): value is undefined =>
  value === undefined || value.length === 0;

/**
 * Sorts records by the sort of a view (ADR 0111): a choice by the order of its values, a number by
 * its value, a date by time, yes after no, text by its code points after case folding. A record
 * without a value comes last either way round, and records that compare equal keep their order.
 */
export function sortRecords(
  view: ViewDefinition,
  type: RecordType,
  records: readonly CheckedRecord[],
): readonly CheckedRecord[] {
  const keys = view.sort.flatMap((sort) => {
    if (sort.field === KEY_FIELD_NAME && recordField(type, sort.field) === undefined) {
      return [
        {
          descending: sort.descending,
          type: TEXT,
          value: (record: CheckedRecord): FieldValue | undefined => record.key,
        },
      ];
    }
    const field = recordField(type, sort.field);
    if (field === undefined) return [];
    return [
      {
        descending: sort.descending,
        type: field.type,
        value: (record: CheckedRecord): FieldValue | undefined => record.values.get(field.name),
      },
    ];
  });
  return records
    .map((record, index) => ({ record, index }))
    .sort((a, b) => {
      for (const key of keys) {
        const x = key.value(a.record);
        const y = key.value(b.record);
        if (isEmpty(x) || isEmpty(y)) {
          if (isEmpty(x) !== isEmpty(y)) return isEmpty(x) ? 1 : -1;
          continue;
        }
        const difference = compareValues(key.type, x, y);
        if (difference !== 0) return key.descending ? -difference : difference;
      }
      return a.index - b.index;
    })
    .map(({ record }) => record);
}

// ---------------------------------------------------------------------------------------------
// The table a view draws

export interface ViewCell {
  /** The value as the view writes it; rich text is its Markdown. */
  readonly text: string;
  /**
   * The text as it is drawn, when that differs: a number with the padding that puts the decimal
   * marks of its column in line (ADR 0188). Written views have the text.
   */
  readonly drawn?: string;
  /** True for a value of a `rich-text` field, whose text is Markdown. */
  readonly rich: boolean;
  /** The cell style of a value of a choice that has one (ADR 0181). */
  readonly style?: StyleName;
  /**
   * The text in parts, where some part names a record: a reference, or the key of the row's own
   * record. Joined, the parts are the text. Written views link those parts (ADR 0120).
   */
  readonly parts?: readonly ViewCellPart[];
}

/** A part of the text of a cell, and the record it names, if any. */
export interface ViewCellPart {
  readonly text: string;
  readonly record?: { readonly type: string; readonly key: string };
}

export interface ViewRow {
  readonly cells: readonly ViewCell[];
  /** The record of the row, in a grid; a key-value view has its record on the table. */
  readonly record?: CheckedRecord;
}

/** A group of the rows of a view: its value, and how many rows it has (ADR 0184). */
export interface ViewTableGroup {
  /** The value as a cell of its own, as in the merged cell and in the rows written in the file. */
  readonly cell: ViewCell;
  /** The text of the row above the group: the value, after the label of a yes-no field. */
  readonly heading: string;
  readonly rows: number;
}

/** The table a view draws (ADR 0111). */
export interface ViewTable {
  readonly layout: ViewLayout;
  /**
   * A grid's header row: the labels of its fields. A key-value table has none: the labels are its
   * first column, a header column.
   */
  readonly header: readonly string[];
  /**
   * The alignment of each column of a grid, when some have one: right for a number field. As the
   * header, it does not have the field the rows are grouped by.
   */
  readonly align?: readonly ColumnAlign[];
  readonly rows: readonly ViewRow[];
  /**
   * The groups of a grid that has them, in the order of its rows (ADR 0184). The rows and the
   * header do not have the field they are grouped by: whoever draws the table adds it.
   */
  readonly group?: {
    readonly label: string;
    readonly as: ViewGroupForm;
    readonly groups: readonly ViewTableGroup[];
  };
  /** The one record of a key-value view, when it found one. */
  readonly record?: CheckedRecord;
}

export interface DrawOptions {
  /** The stylesheet's `values`. */
  readonly formats?: ValueFormats;
  /** The text of a reference; its key when this gives none. */
  readonly reference?: ReferenceText;
  /** The records of a table that is unlocked, whose rows stay where they are (ADR 0191). */
  readonly held?: readonly ShownRecordName[];
}

interface Column {
  readonly label: string;
  readonly cell: (record: CheckedRecord) => ViewCell;
  /** The type of a column of numbers in a grid. */
  readonly number?: { readonly field: string; readonly type: NumberType };
}

/** Whether a value stands in a column, whose header can have its unit, or alone. */
type ValuePlace = 'column' | 'alone';

/**
 * The fields of the columns of a view, in order: those it shows and its type has, without the one
 * it groups by. The header row of `drawView` has a label for each.
 */
export const viewColumns = (view: ViewDefinition, type: RecordType): readonly string[] =>
  shownFields(view, type).filter((name) => hasField(type, name));

function columns(view: ViewDefinition, type: RecordType, options: DrawOptions): Column[] {
  const place = view.layout === 'grid' ? 'column' : 'alone';
  return viewColumns(view, type).flatMap((name) => columnsOf(name, type, options, place));
}

/** The column of a field, or none for a field the type does not have. */
function columnsOf(
  name: string,
  type: RecordType,
  options: DrawOptions,
  place: ValuePlace,
): Column[] {
  const formats = options.formats ?? DEFAULT_VALUE_FORMATS;
  const field: RecordField | undefined = recordField(type, name);
  // The key of the row's own record names it.
  const own = (record: CheckedRecord, text: string): ViewCell =>
    record.key === undefined || text === ''
      ? { text, rich: false }
      : { text, rich: false, parts: [{ text, record: { type: type.name, key: record.key } }] };
  if (field === undefined) {
    if (name !== KEY_FIELD_NAME) return [];
    return [{ label: 'Key', cell: (record) => own(record, record.key ?? '') }];
  }
  const rich =
    field.type.kind === 'rich-text' ||
    (field.type.kind === 'list' && field.type.of.kind === 'rich-text');
  const { type: fieldType } = field;
  // In a column the header has the unit, unless the stylesheet puts it after each value.
  const inHeader = place === 'column' && formats.unit === 'header';
  const shownType =
    inHeader && fieldType.kind === 'number' ? withoutUnitType(fieldType) : fieldType;
  const to =
    fieldType.kind === 'reference'
      ? fieldType.to
      : fieldType.kind === 'list' && fieldType.of.kind === 'reference'
        ? fieldType.of.to
        : undefined;
  return [
    {
      label: inHeader ? labelWithUnit(field.label, fieldType) : field.label,
      ...(place === 'column' && fieldType.kind === 'number'
        ? { number: { field: field.name, type: fieldType } }
        : {}),
      cell: (record) => {
        const value = record.values.get(field.name);
        if (isEmpty(value)) return { text: '', rich };
        const text = formatValue(shownType, value, formats, options.reference);
        if (field.name === type.key) return own(record, text);
        const style = typeof value === 'string' ? valueCellStyle(field, value) : undefined;
        if (to === undefined) return { text, rich, ...(style !== undefined ? { style } : {}) };
        // A reference, or a list of them: each value names a record of the type it refers to.
        const keys = typeof value === 'string' ? [value] : value;
        const parts = keys.flatMap((key, index): ViewCellPart[] => [
          ...(index > 0 ? [{ text: ', ' }] : []),
          { text: options.reference?.(to, key) ?? key, record: { type: to, key } },
        ]);
        return { text, rich, parts };
      },
    },
  ];
}

/** A number type without its unit, which the header of the column has. */
const withoutUnitType = ({ decimals }: NumberType): NumberType => ({
  kind: 'number',
  ...(decimals !== undefined ? { decimals } : {}),
});

/** The rows of a grid, with the decimal marks of each column of numbers in line (ADR 0188). */
function gridRows(
  shown: readonly Column[],
  records: readonly CheckedRecord[],
): readonly (ViewRow & { readonly record: CheckedRecord })[] {
  const after = shown.map(({ number }) => {
    if (number === undefined) return undefined;
    const values = records.map((record) => {
      const value = record.values.get(number.field);
      return typeof value === 'string' ? value : '';
    });
    return afterNumbers(values, number.type, { padded: true, unit: false });
  });
  return records.map((record, index) => ({
    cells: shown.map((column, at) => {
      const cell = column.cell(record);
      const padding = after[at]?.[index]?.padding ?? '';
      if (padding === '') return cell;
      // The padding goes between the number and its unit, when the unit is there.
      const unit = cell.text.endsWith(unitAfter(column.number?.type.unit))
        ? unitAfter(column.number?.type.unit)
        : '';
      const number = cell.text.slice(0, cell.text.length - unit.length);
      return { ...cell, drawn: number + padding + unit };
    }),
    record,
  }));
}

/** The alignment of the columns of a grid, for one with numbers: those are right (ADR 0154). */
const gridAlign = (shown: readonly Column[]): { readonly align?: readonly ColumnAlign[] } =>
  shown.some((column) => column.number !== undefined)
    ? { align: shown.map((column) => (column.number === undefined ? 'default' : 'right')) }
    : {};

/**
 * The records of a view in groups (ADR 0184): a group for each value, in the order that `sort`
 * gives the field, its records in the order they have; the records without a value come last.
 */
function groupRecords(
  group: ViewGroup,
  field: RecordField,
  records: readonly CheckedRecord[],
): readonly (readonly CheckedRecord[])[] {
  const groups = new Map<string, CheckedRecord[]>();
  const valueOf = (record: CheckedRecord): string => {
    const value = record.values.get(field.name);
    return typeof value === 'string' ? value : '';
  };
  for (const record of records) {
    const value = valueOf(record);
    const own = groups.get(value);
    if (own === undefined) groups.set(value, [record]);
    else own.push(record);
  }
  return [...groups]
    .sort(([a], [b]) => {
      if (a === '' || b === '') return a === '' ? 1 : -1;
      // Two texts that differ only in case are two groups, always in the same order.
      const difference = compareValues(field.type, a, b) || compareCodePoints(a, b);
      return group.descending ? -difference : difference;
    })
    .map(([, own]) => own);
}

/** The records of a view in its groups, or undefined for a view without them. */
function groupsOf(
  view: ViewDefinition,
  type: RecordType,
  records: readonly CheckedRecord[],
): { readonly field: RecordField; readonly groups: ReturnType<typeof groupRecords> } | undefined {
  const { group } = view;
  const field = group === undefined ? undefined : recordField(type, group.field);
  // A group that the view's check reports is passed over here.
  if (group === undefined || field === undefined || !isGroupType(field.type)) return undefined;
  return { field, groups: groupRecords(group, field, records) };
}

/** The records a view draws, in its order: filtered, sorted, and group by group (ADR 0184). */
export function viewRecords(view: ViewDefinition, set: CheckedSet): readonly CheckedRecord[] {
  const records = sortRecords(view, set.type, filterRecords(view, set));
  return groupsOf(view, set.type, records)?.groups.flat() ?? records;
}

/**
 * A record as a table showed it, to find it again in data that was read later: by its key, or by
 * its place in the set, counted from 1, when it has none or shares it.
 */
export interface ShownRecordName {
  readonly key?: string;
  readonly place: number;
}

/**
 * The records of a table whose rows stay where they are (ADR 0191): those it showed that are still
 * there, in the order they had, whatever the filter and the sort of the view say of their values
 * now, and after them the ones that the view has gained since.
 */
export function heldRecords(
  view: ViewDefinition,
  set: CheckedSet,
  held: readonly ShownRecordName[],
): readonly CheckedRecord[] {
  const byKey = new Map<string, CheckedRecord | 'more'>();
  for (const record of set.records) {
    if (record.key === undefined) continue;
    byKey.set(record.key, byKey.has(record.key) ? 'more' : record);
  }
  const found = new Set<CheckedRecord>();
  for (const { key, place } of held) {
    const named = key === undefined ? 'more' : byKey.get(key);
    const at = set.records[place - 1];
    const record = named !== 'more' ? named : at?.key === key ? at : undefined;
    if (record !== undefined) found.add(record);
  }
  if (view.layout === 'grid') for (const record of viewRecords(view, set)) found.add(record);
  return [...found];
}

/** A grid with groups: its rows group by group, and the groups beside them. */
function groupedGrid(
  as: ViewGroupForm,
  { field, groups }: NonNullable<ReturnType<typeof groupsOf>>,
  shown: readonly Column[],
  type: RecordType,
  options: DrawOptions,
): ViewTable {
  const none = (options.formats ?? DEFAULT_VALUE_FORMATS).none;
  const [column] = columnsOf(field.name, type, options, 'alone');
  return {
    layout: 'grid',
    header: shown.map((each) => each.label),
    ...gridAlign(shown),
    rows: gridRows(shown, groups.flat()),
    group: {
      label: field.label,
      as,
      groups: groups.map((own): ViewTableGroup => {
        const value = own[0] === undefined ? undefined : column?.cell(own[0]);
        const cell = value === undefined || value.text === '' ? { text: none, rich: false } : value;
        return {
          cell,
          // "yes" alone does not say what is so.
          heading: field.type.kind === 'yes-no' ? `${field.label}: ${cell.text}` : cell.text,
          rows: own.length,
        };
      }),
    },
  };
}

/**
 * The table of a view, from the records of its set (ADR 0111): a grid has a header row with the
 * labels of the fields and a row per record, filtered and sorted; a key-value table has a row per
 * field, label and value, for the one record the key names or the filter leaves. A key-value view
 * that finds no record or more than one is a `key-value-records` error, and draws its labels.
 */
export function drawView(
  view: ViewDefinition,
  set: CheckedSet,
  options: DrawOptions = {},
): { readonly table: ViewTable; readonly diagnostics: readonly Diagnostic[] } {
  const shown = columns(view, set.type, options);
  const { held } = options;
  const records =
    held === undefined
      ? sortRecords(view, set.type, filterRecords(view, set))
      : heldRecords(view, set, held);
  if (view.layout === 'grid') {
    const grouped = groupsOf(view, set.type, records);
    if (view.group !== undefined && grouped !== undefined && shown.length > 0) {
      const table = groupedGrid(view.group.as, grouped, shown, set.type, options);
      return { table, diagnostics: [] };
    }
    return {
      table: {
        layout: 'grid',
        header: shown.map((column) => column.label),
        ...gridAlign(shown),
        rows: gridRows(shown, records),
      },
      diagnostics: [],
    };
  }

  const found =
    view.key === undefined || held !== undefined
      ? records
      : records.filter((record) => record.key === view.key);
  const record = found.length === 1 ? found[0] : undefined;
  const diagnostics: Diagnostic[] = [];
  if (record === undefined) {
    const which =
      view.key !== undefined
        ? `no record has the key "${view.key}"`
        : found.length === 0
          ? 'the filter leaves no record'
          : `the filter leaves ${String(found.length)} records; give a key or a narrower filter`;
    diagnostics.push({
      severity: 'error',
      code: 'key-value-records',
      message: `A key-value view shows one record of "${set.name}", but ${which}.`,
      path: view.key !== undefined ? 'key' : 'filter',
    });
  }
  return {
    table: {
      layout: 'key-value',
      header: [],
      rows: shown.map((column) => ({
        cells: [
          { text: column.label, rich: false },
          record === undefined ? { text: '', rich: false } : column.cell(record),
        ],
      })),
      ...(record !== undefined ? { record } : {}),
    },
    diagnostics,
  };
}

/**
 * The text of references to the records of these sets: the field that their type `shows` (ADR
 * 0178), else the record's `title` when its type has one (as the built-in field of a set of
 * documents), otherwise its key.
 */
export function referenceTexts(sets: Iterable<CheckedSet>): ReferenceText {
  const titles = new Map<string, Map<string, string>>();
  for (const set of sets) {
    let byKey = titles.get(set.type.name);
    if (byKey === undefined) titles.set(set.type.name, (byKey = new Map<string, string>()));
    for (const record of set.records) {
      const title = record.values.get(set.type.shows ?? 'title');
      if (record.key !== undefined && typeof title === 'string' && title !== '') {
        byKey.set(record.key, title);
      }
    }
  }
  return (type, key) => titles.get(type)?.get(key);
}

// ---------------------------------------------------------------------------------------------
// Sets as plain data, for a host that sends them to an editor

/** Where a record is: its document, at a block when it has one, or its line in a data file. */
export interface RecordSource {
  /** The path of the file, relative to the project. */
  readonly path: string;
  /** The block it is in: the table of a record of a table. */
  readonly nodeId?: string;
  /** The key of a record of a table of a record type, which names its row (ADR 0121). */
  readonly row?: string;
  /** The line of a record of a data file, counted from 1. */
  readonly line?: number;
}

/** A record of a set in plain data: its key, its values in canonical form, and where it is. */
export interface PlainRecord {
  readonly key?: string;
  readonly values: Readonly<Record<string, FieldValue>>;
  readonly source?: RecordSource;
}

/** A set of data, read and checked, as plain data that can be sent as JSON. */
export interface PlainDataSet {
  readonly name: string;
  /** True when the set has a name a view can show it by: in the catalogue or in its tables. */
  readonly catalogued: boolean;
  /**
   * True when the set is typed tables that the catalogue does not name, named by their annotation
   * or their type (ADR 0151), so that another table joins it by its annotation alone.
   */
  readonly tables?: true;
  /** True for the set that `terms` names, the project's list of terms (ADR 0158). */
  readonly terms?: true;
  /** True when its records have errors of their own (ADR 0108). */
  readonly hasErrors: boolean;
  /** Set when Stanza does not write the records: they are in this file of another tool, or in Git. */
  readonly foreign?: { readonly file?: string };
  readonly type: RecordType;
  readonly records: readonly PlainRecord[];
}

/** A set and its records as plain data. */
export function plainDataSet(
  set: CheckedSet,
  options: {
    readonly catalogued: boolean;
    readonly tables?: true;
    readonly terms?: true;
    readonly hasErrors: boolean;
    readonly foreign?: { readonly file?: string };
    readonly source: (record: CheckedRecord) => RecordSource | undefined;
  },
): PlainDataSet {
  return {
    name: set.name,
    catalogued: options.catalogued,
    ...(options.tables === true ? { tables: true } : {}),
    ...(options.terms === true ? { terms: true } : {}),
    hasErrors: options.hasErrors,
    ...(options.foreign !== undefined ? { foreign: options.foreign } : {}),
    type: set.type,
    records: set.records.map((record) => {
      const source = options.source(record);
      return {
        ...(record.key !== undefined ? { key: record.key } : {}),
        values: Object.fromEntries(record.values),
        ...(source !== undefined ? { source } : {}),
      };
    }),
  };
}

/** What a view is drawn from, from sets as plain data, with where each record is. */
export interface PlainViewData extends ViewContext {
  readonly reference: ReferenceText;
  /** Where a record that a view drew is. */
  readonly sourceOf: (record: CheckedRecord) => RecordSource | undefined;
}

export function viewDataFromPlain(sets: readonly PlainDataSet[]): PlainViewData {
  const sources = new Map<CheckedRecord, RecordSource>();
  const checked = sets.map((plain): { plain: PlainDataSet; set: CheckedSet } => {
    const records = plain.records.map((record, index): CheckedRecord => {
      const values = new Map(Object.entries(record.values));
      const made: CheckedRecord = {
        place: index + 1,
        key: record.key,
        byPlace: false,
        values,
        record: { values },
      };
      if (record.source !== undefined) sources.set(made, record.source);
      return made;
    });
    return { plain, set: { name: plain.name, type: plain.type, records } };
  });
  const catalogued = checked.filter(({ plain }) => plain.catalogued);
  return {
    sets: new Map(catalogued.map(({ plain, set }) => [plain.name, set])),
    invalidSets: new Set(
      catalogued.filter(({ plain }) => plain.hasErrors).map((c) => c.plain.name),
    ),
    reference: referenceTexts(checked.map(({ set }) => set)),
    sourceOf: (record) => sources.get(record),
  };
}
