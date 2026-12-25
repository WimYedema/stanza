import { sortRecords, type CheckedRecord, type RecordType } from '@stanza/core';
import type { DataSetView, FieldColumn, RecordRowView } from '../../shared/data-protocol.js';
import type { ColumnSort, FilterChoice } from '../shared/column-heads.js';

/**
 * How the records of a set are sorted and filtered by hand in the data editor (B-465): only what
 * is shown changes, never a file. A sort gives the order that a view gives (ADR 0111).
 */
export interface Arrangement {
  readonly sort: readonly ColumnSort[];
  /** The filter of each field that has one, by its name; a record must pass them all. */
  readonly filters: ReadonlyMap<string, NonNullable<FilterChoice>>;
}

export const AS_WRITTEN: Arrangement = { sort: [], filters: new Map() };

/** The arrangement without the fields that the set does not have, as after a change of its type. */
export function arrangementOf(set: DataSetView, now: Arrangement = AS_WRITTEN): Arrangement {
  const has = (name: string): boolean => set.fields.some((field) => field.name === name);
  return {
    sort: now.sort.filter((each) => has(each.field)),
    filters: new Map([...now.filters].filter(([name]) => has(name))),
  };
}

/** The values of a record in a field, one by one: none when it has none. */
const valuesOf = (record: RecordRowView, field: string): readonly string[] => {
  const text = record.values[field] ?? '';
  return record.lists?.[field] ?? (text === '' ? [] : [text]);
};

function passes(record: RecordRowView, field: string, filter: NonNullable<FilterChoice>): boolean {
  if ('contains' in filter) {
    return (record.values[field] ?? '').toLowerCase().includes(filter.contains.toLowerCase());
  }
  const values = valuesOf(record, field);
  // The empty value stands for a record without one.
  return values.length === 0
    ? filter.values.includes('')
    : values.some((value) => filter.values.includes(value));
}

/** The records of a set that the filters leave, in the order of the sort. */
export function arranged(set: DataSetView, { sort, filters }: Arrangement): RecordRowView[] {
  const left = set.records.filter((record) =>
    [...filters].every(([field, filter]) => passes(record, field, filter)),
  );
  if (sort.length === 0) return left;
  const type: RecordType = {
    name: set.type,
    label: set.type,
    fields: set.fields.map((field) => ({ ...field, required: false })),
  };
  const rows = new Map<CheckedRecord, RecordRowView>();
  for (const record of left) {
    const values = new Map(
      set.fields.map(({ name }) => [name, record.lists?.[name] ?? record.values[name] ?? '']),
    );
    const { place, key } = record;
    rows.set({ place, key, byPlace: false, values, record: { values } }, record);
  }
  const view = { data: set.name, layout: 'grid', filter: [], sort } as const;
  return sortRecords(view, type, [...rows.keys()]).flatMap((each) => rows.get(each) ?? []);
}

/**
 * The values that the filter of a field offers, each with how many records have it: those of a
 * choice in their order, or yes and no, then "No value" when a record has none. Undefined for a
 * field of other values, whose filter is a text to search for.
 */
export function filterOptions(
  set: DataSetView,
  { name, type }: FieldColumn,
): readonly { readonly value: string; readonly text: string }[] | undefined {
  const single = type.kind === 'list' ? type.of : type;
  if (single.kind !== 'choice' && single.kind !== 'yes-no') return undefined;
  const values = single.kind === 'choice' ? single.values : ['yes', 'no'];
  const counts = new Map<string, number>();
  for (const record of set.records) {
    const own = valuesOf(record, name);
    for (const value of new Set(own.length === 0 ? [''] : own)) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  const option = (value: string, text = value) => ({
    value,
    text: `${text} (${String(counts.get(value) ?? 0)})`,
  });
  return [
    ...values.map((value) => option(value)),
    ...(counts.has('') ? [option('', 'No value')] : []),
  ];
}

/** What a filter keeps, in words. */
export const filterText = (filter: NonNullable<FilterChoice>): string =>
  'contains' in filter
    ? `contains "${filter.contains}"`
    : filter.values.map((value) => (value === '' ? 'No value' : value)).join(', ');
