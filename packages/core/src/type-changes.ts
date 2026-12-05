import {
  checkRecordSet,
  checkReferences,
  type CheckedRecord,
  type CheckedSet,
  type DataRecord,
  type RecordSet,
} from './data-sets.js';
import type { Diagnostic } from './diagnostic.js';
import {
  checkDocumentSections,
  documentRecordType,
  type DocumentType,
  type TypedDocument,
} from './document-types.js';
import type { NodeId } from './ids.js';
import type { RecordType } from './record-types.js';
import { isEmptyValue, type RawValue } from './record-values.js';
import { checkView, filterRecords, sortRecords, type ViewDefinition } from './views.js';

/**
 * What a change of a type does (ADR 0114), before it is kept: the records and documents that would
 * no longer fit or would come to fit, and the views it changes. The project's checks are run on
 * the data as it is, once with the type as it is and once with the type as proposed, and the two
 * are compared. A record or a document fits when its checks find nothing, warnings included.
 * Nothing is read or written here.
 */

/** A record whose problems a change alters. */
export interface RecordEffect {
  /** One-based place in its set. */
  readonly place: number;
  /** Its key, with the type as it is; undefined when it has none. */
  readonly key: string | undefined;
  /** Where it is written: its line in a file, or the ID of its table's row. */
  readonly line?: number;
  readonly nodeId?: NodeId;
  /** The problems it would have that it does not have now. */
  readonly added: readonly Diagnostic[];
  /** The problems it has now that it would no longer have. */
  readonly removed: readonly Diagnostic[];
}

/** The records of one set that a change makes break or fit. */
export interface SetEffect {
  readonly set: string;
  /** The records that fit now and would no longer fit. */
  readonly breaks: readonly RecordEffect[];
  /** The records that do not fit now and would come to fit. */
  readonly fits: readonly RecordEffect[];
}

/** A view of a set of the project, where it is defined (ADR 0111). */
export interface PlacedView {
  /** The path of the document that holds the view. */
  readonly document: string;
  /** The ID of the view's block. */
  readonly nodeId?: NodeId;
  readonly view: ViewDefinition;
}

/** A view whose problems or rows a change alters. */
export interface ViewEffect {
  readonly document: string;
  readonly nodeId?: NodeId;
  /** The set the view shows. */
  readonly data: string;
  /** The problems the view would have that it does not have now, such as a filter on a value that is gone. */
  readonly added: readonly Diagnostic[];
  readonly removed: readonly Diagnostic[];
  /** How many rows the view shows now and would show. */
  readonly rows: { readonly before: number; readonly after: number };
  /** True when the view would show other records, or the same in another order. */
  readonly rowsChange: boolean;
}

export interface RecordTypeChangeEffect {
  /** The sets with records that break or fit, in the order given. */
  readonly sets: readonly SetEffect[];
  /** The views that change, in the order given. */
  readonly views: readonly ViewEffect[];
}

// ---------------------------------------------------------------------------------------------

/** Two diagnostics are the same problem when they have the same code at the same place. */
const problemKey = (diagnostic: Diagnostic): string =>
  [diagnostic.code, diagnostic.path ?? '', diagnostic.nodeId ?? '', diagnostic.line ?? ''].join(
    '\u0000',
  );

function difference(
  before: readonly Diagnostic[],
  after: readonly Diagnostic[],
): { readonly added: Diagnostic[]; readonly removed: Diagnostic[] } {
  const was = new Set(before.map(problemKey));
  const is = new Set(after.map(problemKey));
  return {
    added: after.filter((diagnostic) => !was.has(problemKey(diagnostic))),
    removed: before.filter((diagnostic) => !is.has(problemKey(diagnostic))),
  };
}

interface Checked {
  readonly sets: readonly CheckedSet[];
  /** The problems of each set, by set name and then by the place of the record. */
  readonly problems: ReadonlyMap<string, ReadonlyMap<number, readonly Diagnostic[]>>;
  /** The sets with errors of their own, as a view sees them. */
  readonly invalid: ReadonlySet<string>;
}

/** The place of the record a diagnostic of a set is about: the number after the set's name. */
function placeOf(set: string, diagnostic: Diagnostic): number | undefined {
  const path = diagnostic.path;
  if (path?.startsWith(`${set}.`) !== true) return undefined;
  const place = Number(path.slice(set.length + 1).split('.')[0]);
  return Number.isInteger(place) && place > 0 ? place : undefined;
}

/** The checks of the project's data: each set, then the references between them. */
function checkAll(sets: readonly RecordSet[]): Checked {
  const results = sets.map((set) => checkRecordSet(set));
  const checked = results.map((result) => result.set);
  const problems = new Map<string, Map<number, Diagnostic[]>>();
  const invalid = new Set<string>();
  results.forEach((result, index) => {
    const set = checked[index];
    if (set === undefined) return;
    const found = [...result.diagnostics, ...checkReferences(checked, set)];
    if (found.some((diagnostic) => diagnostic.severity === 'error')) invalid.add(set.name);
    const byPlace = new Map<number, Diagnostic[]>();
    for (const diagnostic of found) {
      const place = placeOf(set.name, diagnostic);
      if (place === undefined) continue;
      byPlace.set(place, [...(byPlace.get(place) ?? []), diagnostic]);
    }
    problems.set(set.name, byPlace);
  });
  return { sets: checked, problems, invalid };
}

/** The type a set would have: the proposed one, with the built-in fields of a set of documents. */
function proposedType(set: RecordSet, before: RecordType, after: RecordType): RecordType {
  if (set.type.name !== before.name) return set.type;
  return set.type.fields.some((field) => field.builtIn === true)
    ? documentRecordType(after)
    : after;
}

function recordEffect(
  record: CheckedRecord,
  data: DataRecord,
  added: readonly Diagnostic[],
  removed: readonly Diagnostic[],
): RecordEffect {
  return {
    place: record.place,
    key: record.key,
    ...(data.line !== undefined ? { line: data.line } : {}),
    ...(data.nodeId !== undefined ? { nodeId: data.nodeId } : {}),
    added,
    removed,
  };
}

/** The places of the records a view shows, in its order. */
function shown(view: ViewDefinition, set: CheckedSet): readonly number[] {
  return sortRecords(view, set.type, filterRecords(view, set)).map((record) => record.place);
}

function viewEffect(placed: PlacedView, before: Checked, after: Checked): ViewEffect | undefined {
  const context = (checked: Checked) => ({
    sets: new Map(checked.sets.map((set) => [set.name, set])),
    invalidSets: checked.invalid,
  });
  const was = context(before);
  const is = context(after);
  const { added, removed } = difference(checkView(placed.view, was), checkView(placed.view, is));
  const setBefore = was.sets.get(placed.view.data);
  const setAfter = is.sets.get(placed.view.data);
  const rowsBefore = setBefore === undefined ? [] : shown(placed.view, setBefore);
  const rowsAfter = setAfter === undefined ? [] : shown(placed.view, setAfter);
  const rowsChange =
    rowsBefore.length !== rowsAfter.length ||
    rowsBefore.some((place, index) => rowsAfter[index] !== place);
  if (added.length === 0 && removed.length === 0 && !rowsChange) return undefined;
  return {
    document: placed.document,
    ...(placed.nodeId !== undefined ? { nodeId: placed.nodeId } : {}),
    data: placed.view.data,
    added,
    removed,
    rows: { before: rowsBefore.length, after: rowsAfter.length },
    rowsChange,
  };
}

/**
 * What changing the record type `before` into `after` does to the data of the project: the
 * records of each set that would no longer fit or would come to fit, and the views whose problems
 * or rows would change. `sets` are all the sets of the project, as read, so that references
 * between them are checked too; those of the type `before` take the type `after`, and a set of
 * documents keeps its built-in fields. `views` are the views of the project's documents.
 */
export function recordTypeChangeEffect(
  before: RecordType,
  after: RecordType,
  sets: readonly RecordSet[],
  views: readonly PlacedView[] = [],
): RecordTypeChangeEffect {
  const now = checkAll(sets);
  const next = checkAll(sets.map((set) => ({ ...set, type: proposedType(set, before, after) })));

  const effects: SetEffect[] = [];
  now.sets.forEach((set, index) => {
    const source = sets[index];
    if (source === undefined) return;
    const breaks: RecordEffect[] = [];
    const fits: RecordEffect[] = [];
    for (const record of set.records) {
      const was = now.problems.get(set.name)?.get(record.place) ?? [];
      const is = next.problems.get(set.name)?.get(record.place) ?? [];
      const data = source.records[record.place - 1] ?? record.record;
      const { added, removed } = difference(was, is);
      if (was.length === 0 && is.length > 0)
        breaks.push(recordEffect(record, data, added, removed));
      if (was.length > 0 && is.length === 0) fits.push(recordEffect(record, data, added, removed));
    }
    if (breaks.length > 0 || fits.length > 0) effects.push({ set: set.name, breaks, fits });
  });

  return {
    sets: effects,
    views: views.flatMap((placed) => viewEffect(placed, now, next) ?? []),
  };
}

// ---------------------------------------------------------------------------------------------
// Document types

/** A document whose checks against its type a change alters. */
export interface DocumentEffect {
  readonly path: string;
  readonly added: readonly Diagnostic[];
  readonly removed: readonly Diagnostic[];
}

export interface DocumentTypeChangeEffect {
  /** The documents that fit their type now and would no longer fit, in the order given. */
  readonly breaks: readonly DocumentEffect[];
  /** The documents that do not fit now and would come to fit. */
  readonly fits: readonly DocumentEffect[];
}

/**
 * What changing the document type `before` into `after` does to its documents, such as a change
 * of a section's rule: the documents of the type whose sections would no longer fit, and those
 * that would come to fit (ADR 0109). The values of their records are a record type's change.
 */
export function documentTypeChangeEffect(
  before: DocumentType,
  after: DocumentType,
  documents: readonly TypedDocument[],
): DocumentTypeChangeEffect {
  const breaks: DocumentEffect[] = [];
  const fits: DocumentEffect[] = [];
  for (const { path, document } of documents) {
    if (document.meta.type !== before.name) continue;
    const was = checkDocumentSections(document, before);
    const is = checkDocumentSections(document, after);
    const { added, removed } = difference(was, is);
    if (was.length === 0 && is.length > 0) breaks.push({ path, added, removed });
    if (was.length > 0 && is.length === 0) fits.push({ path, added, removed });
  }
  return { breaks, fits };
}

// ---------------------------------------------------------------------------------------------
// Counts

/** How many records have a value of a choice; `allowed` is false for one the type does not list. */
export interface ValueCount {
  readonly value: string;
  readonly count: number;
  readonly allowed: boolean;
}

export interface FieldCount {
  readonly field: string;
  /** How many records have a value in the field, whether it fits or not. */
  readonly filled: number;
  /**
   * For a choice, or a list of choices: each value of the type in its order with how many records
   * have it, then the values that the type does not list, in the order they are first found.
   */
  readonly values?: readonly ValueCount[];
}

/** The values a raw value holds, as text: one, or the items of a list. */
function valuesOf(raw: RawValue): readonly string[] {
  if (Array.isArray(raw)) {
    return (raw as readonly RawValue[]).flatMap((item) =>
      isEmptyValue(item) ? [] : valuesOf(item),
    );
  }
  return raw === null ? [] : [String(raw).trim()];
}

/**
 * The counts of the fields of a record type over the records of `sets` (ADR 0114): how many
 * records have a value in each field, and how many have each value of a choice. The records are
 * counted as they are written, so a value that does not fit counts too.
 */
export function fieldCounts(type: RecordType, sets: readonly RecordSet[]): readonly FieldCount[] {
  const records = sets.flatMap((set) => set.records);
  return type.fields.map((field) => {
    const raws = records.flatMap((record) => {
      const raw = record.values.get(field.name);
      return raw === undefined || isEmptyValue(raw) ? [] : [raw];
    });
    const value = field.type.kind === 'list' ? field.type.of : field.type;
    if (value.kind !== 'choice') return { field: field.name, filled: raws.length };
    const counts = new Map<string, number>(value.values.map((each) => [each, 0]));
    for (const raw of raws) {
      // A record that holds a value twice in a list counts once for it.
      for (const each of new Set(valuesOf(raw))) counts.set(each, (counts.get(each) ?? 0) + 1);
    }
    const allowed = new Set(value.values);
    return {
      field: field.name,
      filled: raws.length,
      values: [...counts].map(([each, count]) => ({
        value: each,
        count,
        allowed: allowed.has(each),
      })),
    };
  });
}
