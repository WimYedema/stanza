import type { Diagnostic } from './diagnostic.js';
import { isNodeId, type NodeId } from './ids.js';
import { isSafeRelativePath } from './paths.js';
import {
  KEY_FIELD_NAME,
  defaultLabel,
  isRecordName,
  recordField,
  type RecordField,
  type RecordType,
} from './record-types.js';
import { fractionOf } from './number-columns.js';
import { isEmptyValue, readFieldValue, type FieldValue, type RawValue } from './record-values.js';

// ---------------------------------------------------------------------------------------------
// The catalogue

/** How a CSV file of another tool is read (ADR 0108). */
export interface CsvReadOptions {
  readonly delimiter: string;
  readonly decimal: string;
}

export const DEFAULT_CSV_READ: CsvReadOptions = { delimiter: ',', decimal: '.' };

/** An entry of the catalogue, `data` in `keimeno.yaml`, as written. */
export interface DataSetEntry {
  readonly name: string;
  /**
   * A path of the project, or a document's path followed by `#` and the ID of a table. A set
   * has a source or `documents`, not both.
   */
  readonly source?: string;
  /** The documents of a document type (ADR 0109), whose records come from their front matter. */
  readonly documents?: string;
  /** The document types whose sections are records (ADR 0118), gathered in one set. */
  readonly sections?: readonly string[];
  /** The record type; a file needs one, a table takes its type from its annotation. */
  readonly type?: string;
  readonly read?: Partial<CsvReadOptions>;
  /** The key of the list of records in a JSON or YAML file that holds more (ADR 0112). */
  readonly records?: string;
  /** True when the file is given to Stanza, which may then write it in its normal form (ADR 0112). */
  readonly owned?: boolean;
}

export type DataSource =
  | { readonly kind: 'file'; readonly path: string }
  | { readonly kind: 'table'; readonly document: string; readonly id: NodeId };

/** The source of a set, or undefined when it is neither a path nor a path with a table's ID. */
export function parseDataSource(source: string): DataSource | undefined {
  const hash = source.indexOf('#');
  if (hash === -1) return isSafeRelativePath(source) ? { kind: 'file', path: source } : undefined;
  const document = source.slice(0, hash);
  const id = source.slice(hash + 1);
  if (!isSafeRelativePath(document) || !isNodeId(id)) return undefined;
  return { kind: 'table', document, id };
}

/**
 * Checks the catalogue against the record types: names, sources and types. Whether a table's ID
 * names a table needs the documents, so the project checks it.
 */
/**
 * What keeps a set from being owned (ADR 0112): only a data file is, and it is written in one
 * normal form, so it is read with no options and holds nothing but its list of records.
 */
function ownedProblems(
  entry: DataSetEntry,
  at: string,
  source: DataSource | undefined,
): readonly Diagnostic[] {
  const problem = (message: string, path = `${at}.owned`): Diagnostic => ({
    severity: 'error',
    code: 'invalid-data-set',
    message,
    path,
  });
  if (source?.kind === 'table') {
    return [problem('Only a data file is owned; Stanza writes a table of a document anyway.')];
  }
  return [
    ...(entry.read !== undefined
      ? [problem('An owned CSV file is written with "," and ".", so it takes no "read" options.')]
      : []),
    ...(entry.records !== undefined
      ? [problem('An owned file is a list of records alone, so it takes no "records".')]
      : []),
  ];
}

export function validateCatalogue(
  entries: readonly DataSetEntry[],
  types: readonly RecordType[],
  documentTypes: readonly {
    readonly name: string;
    readonly record?: string;
    readonly records?: { readonly type: string };
  }[] = [],
): readonly Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const typeNames = new Set(types.map((type) => type.name));
  for (const entry of entries) {
    const at = `data.${entry.name}`;
    if (!isRecordName(entry.name)) {
      diagnostics.push({
        severity: 'error',
        code: 'invalid-data-set',
        message: `The set "${entry.name}" must have a kebab-case name.`,
        path: at,
      });
    }
    if (entry.sections !== undefined) {
      const other = (['source', 'documents', 'type', 'read', 'records', 'owned'] as const).filter(
        (key) => entry[key] !== undefined,
      );
      if (other.length > 0) {
        diagnostics.push({
          severity: 'error',
          code: 'invalid-data-set',
          message: `A set of sections takes its records and their type from the documents; leave out ${other.join(', ')}.`,
          path: at,
        });
      }
      const recordTypes = new Set<string>();
      for (const name of entry.sections) {
        const documentType = documentTypes.find((type) => type.name === name);
        if (documentType === undefined) {
          diagnostics.push({
            severity: 'error',
            code: 'unknown-document-type',
            message: `"${name}" is no document type.`,
            path: `${at}.sections`,
          });
        } else if (documentType.records === undefined) {
          diagnostics.push({
            severity: 'error',
            code: 'invalid-data-set',
            message: `The document type ${name} has no records in its sections.`,
            path: `${at}.sections`,
          });
        } else recordTypes.add(documentType.records.type);
      }
      if (recordTypes.size > 1) {
        diagnostics.push({
          severity: 'error',
          code: 'invalid-data-set',
          message: `The records of one set are of one record type; these document types have ${[...recordTypes].join(', ')}.`,
          path: `${at}.sections`,
        });
      }
      continue;
    }
    if (entry.documents !== undefined) {
      const documentType = documentTypes.find((type) => type.name === entry.documents);
      const other = (['source', 'sections', 'type', 'read', 'records', 'owned'] as const).filter(
        (key) => entry[key] !== undefined,
      );
      if (other.length > 0) {
        diagnostics.push({
          severity: 'error',
          code: 'invalid-data-set',
          message: `A set of documents takes its records and their type from the documents; leave out ${other.join(', ')}.`,
          path: at,
        });
      }
      if (documentType === undefined) {
        diagnostics.push({
          severity: 'error',
          code: 'unknown-document-type',
          message: `"${entry.documents}" is no document type.`,
          path: `${at}.documents`,
        });
      } else if (documentType.record === undefined) {
        diagnostics.push({
          severity: 'error',
          code: 'invalid-data-set',
          message: `The document type ${documentType.name} has no record type, so its documents have no records.`,
          path: `${at}.documents`,
        });
      }
      continue;
    }
    if (entry.source === undefined) {
      diagnostics.push({
        severity: 'error',
        code: 'invalid-data-set',
        message: `The set "${entry.name}" needs a "source", or "documents" with a document type.`,
        path: at,
      });
      continue;
    }
    const source = parseDataSource(entry.source);
    if (source === undefined) {
      diagnostics.push({
        severity: 'error',
        code: 'invalid-source',
        message: `"${entry.source}" is not a path of the project, nor a path followed by # and the ID of a table.`,
        path: `${at}.source`,
      });
    }
    if (entry.type !== undefined && !typeNames.has(entry.type)) {
      diagnostics.push({
        severity: 'error',
        code: 'unknown-record-type',
        message: `"${entry.type}" is no record type.`,
        path: `${at}.type`,
      });
    } else if (entry.type === undefined && source?.kind === 'file') {
      diagnostics.push({
        severity: 'error',
        code: 'unknown-record-type',
        message: `The set "${entry.name}" is a data file, so it must name its record type.`,
        path: at,
      });
    }
    const extension = source?.kind === 'file' ? /\.([a-z]+)$/i.exec(source.path)?.[1] : undefined;
    const format = extension?.toLowerCase();
    if (source?.kind === 'file' && !['csv', 'json', 'yaml', 'yml'].includes(format ?? '')) {
      diagnostics.push({
        severity: 'error',
        code: 'invalid-source',
        message: `"${entry.source}" must end in .csv, .json, .yaml or .yml, which says its format.`,
        path: `${at}.source`,
      });
    }
    if (entry.read !== undefined && format !== 'csv') {
      diagnostics.push({
        severity: 'error',
        code: 'invalid-data-set',
        message: `Only a CSV file is read with "read" options.`,
        path: `${at}.read`,
      });
    }
    if (entry.records !== undefined && !['json', 'yaml', 'yml'].includes(format ?? '')) {
      diagnostics.push({
        severity: 'error',
        code: 'invalid-data-set',
        message: `Only a JSON or YAML file names its list of records with "records".`,
        path: `${at}.records`,
      });
    }
    if (entry.owned === true) diagnostics.push(...ownedProblems(entry, at, source));
  }
  return diagnostics;
}

// ---------------------------------------------------------------------------------------------
// Records and their checks

/** A record as it was read, with its values by field name, before it is checked. */
export interface DataRecord {
  /** Values by the name of their field; a name that is no field of the type is reported. */
  readonly values: ReadonlyMap<string, RawValue>;
  /** The key of Stanza's own, from a column or property `key`, if any. */
  readonly key?: string;
  /** Where the record is: its line in the file, or the ID of its table's row. */
  readonly line?: number;
  readonly nodeId?: NodeId;
  /** The index of its row in its table, counted from 0, for a record of a table (ADR 0121). */
  readonly row?: number;
  /**
   * The fields left empty to be filled in by hand (ADR 0172), whose required check passes: the
   * empty cells of a column to fill in.
   */
  readonly byHand?: ReadonlySet<string>;
}

/** A set of the catalogue, read, with its record type. */
export interface RecordSet {
  readonly name: string;
  readonly type: RecordType;
  readonly records: readonly DataRecord[];
  /**
   * True when Stanza writes the set's source, a table in a document or an owned file, so a record
   * without a key field gets a key of Stanza's own. False for a file of another tool, whose records
   * are then known by place (ADR 0108).
   */
  readonly writesKeys: boolean;
}

export interface CheckedRecord {
  /** One-based place in the set. */
  readonly place: number;
  /** The key, or undefined when the record has none it needs. */
  readonly key: string | undefined;
  /** True when the key is the record's place, since its file has no key for it. */
  readonly byPlace: boolean;
  /** The values that fit their field, in canonical form. */
  readonly values: ReadonlyMap<string, FieldValue>;
  readonly record: DataRecord;
}

export interface CheckedSet {
  readonly name: string;
  readonly type: RecordType;
  readonly records: readonly CheckedRecord[];
}

function at(set: string, record: DataRecord, place: number, field?: string): Partial<Diagnostic> {
  return {
    path: field === undefined ? `${set}.${String(place)}` : `${set}.${String(place)}.${field}`,
    ...(record.line !== undefined ? { line: record.line } : {}),
    ...(record.nodeId !== undefined ? { nodeId: record.nodeId } : {}),
  };
}

function fieldName(field: RecordField): string {
  return field.label === defaultLabel(field.name) ? field.label : `${field.label} (${field.name})`;
}

/**
 * Checks each record of a set against its type, and the keys of the set (ADR 0108): unknown and
 * missing fields, values that do not fit, missing and duplicate keys. A set with errors still
 * gives its records, with the values that fit.
 */
export function checkRecordSet(set: RecordSet): {
  readonly set: CheckedSet;
  readonly diagnostics: readonly Diagnostic[];
} {
  const { type } = set;
  const diagnostics: Diagnostic[] = [];
  const records: CheckedRecord[] = [];
  const report = (
    severity: Diagnostic['severity'],
    code: string,
    message: string,
    where: Partial<Diagnostic>,
  ): void => {
    diagnostics.push({ severity, code, message, ...where });
  };

  set.records.forEach((record, index) => {
    const place = index + 1;
    const label = `Record ${String(place)} of "${set.name}"`;
    const values = new Map<string, FieldValue>();
    for (const name of record.values.keys()) {
      if (name !== KEY_FIELD_NAME && recordField(type, name) === undefined) {
        report(
          'warning',
          'unknown-field',
          `${label}: "${name}" is no field of ${type.name}.`,
          at(set.name, record, place, name),
        );
      }
    }
    for (const field of type.fields) {
      const raw = record.values.get(field.name);
      if (isEmptyValue(raw)) {
        if (field.required && field.name !== type.key && record.byHand?.has(field.name) !== true) {
          report(
            'error',
            'missing-field',
            `${label}: ${fieldName(field)} is required.`,
            at(set.name, record, place, field.name),
          );
        }
        continue;
      }
      const read = readFieldValue(field.type, raw as RawValue);
      if (read.ok) {
        values.set(field.name, read.value);
        const { type: of } = field;
        const digits = typeof read.value === 'string' ? fractionOf(read.value)?.length : undefined;
        if (of.kind === 'number' && of.decimals !== undefined && (digits ?? 0) > of.decimals) {
          report(
            'warning',
            'too-many-decimals',
            `${label}: ${fieldName(field)} "${String(read.value)}" has more than ${String(of.decimals)} decimals. It is shown whole, not rounded.`,
            at(set.name, record, place, field.name),
          );
        }
      } else {
        report(
          'error',
          read.problem.code,
          `${label}: ${fieldName(field)} ${read.problem.message}`,
          at(set.name, record, place, field.name),
        );
      }
    }

    let key: string | undefined;
    let byPlace = false;
    if (type.key !== undefined) {
      const value = values.get(type.key);
      key = typeof value === 'string' ? value : undefined;
      if (isEmptyValue(record.values.get(type.key))) {
        report(
          'error',
          'missing-key',
          `${label} has no ${type.key}, which is its key.`,
          at(set.name, record, place, type.key),
        );
      }
    } else if (record.key !== undefined && record.key.trim() !== '') {
      key = record.key.trim();
    } else if (set.writesKeys) {
      report(
        'error',
        'missing-key',
        `${label} has no key; format gives it one.`,
        at(set.name, record, place),
      );
    } else {
      key = String(place);
      byPlace = true;
    }
    records.push({ place, key, byPlace, values, record });
  });

  const first = new Map<string, CheckedRecord>();
  for (const checked of records) {
    if (checked.key === undefined || checked.byPlace) continue;
    const earlier = first.get(checked.key);
    if (earlier === undefined) {
      first.set(checked.key, checked);
      continue;
    }
    report(
      'error',
      'duplicate-key',
      `Record ${String(checked.place)} of "${set.name}" has the key "${checked.key}" of record ${String(earlier.place)}.`,
      at(set.name, checked.record, checked.place, type.key),
    );
  }

  return { set: { name: set.name, type, records }, diagnostics };
}

/**
 * Checks the references of the records of all sets (ADR 0108): a key must name a record of the
 * referred type in some set. A record of a file without keys is known by its place, which a
 * reference gives as its one-based number; that is a warning, since sorting the file changes it.
 */
export function checkReferences(
  sets: readonly CheckedSet[],
  /** Only the references of the records of this set, which must be one of `sets`. */
  only?: CheckedSet,
): readonly Diagnostic[] {
  const keyed = new Map<string, Set<string>>();
  const placed = new Map<string, Set<string>>();
  for (const set of sets) {
    for (const record of set.records) {
      if (record.key === undefined) continue;
      const index = record.byPlace ? placed : keyed;
      let keys = index.get(set.type.name);
      if (keys === undefined) index.set(set.type.name, (keys = new Set()));
      keys.add(record.key);
    }
  }

  const diagnostics: Diagnostic[] = [];
  for (const set of only === undefined ? sets : [only]) {
    for (const field of set.type.fields) {
      const value = field.type.kind === 'list' ? field.type.of : field.type;
      if (value.kind !== 'reference') continue;
      for (const record of set.records) {
        const found = record.values.get(field.name);
        if (found === undefined) continue;
        for (const key of typeof found === 'string' ? [found] : found) {
          const label = `Record ${String(record.place)} of "${set.name}"`;
          if (keyed.get(value.to)?.has(key) === true) continue;
          const where = at(set.name, record.record, record.place, field.name);
          if (placed.get(value.to)?.has(key) === true) {
            diagnostics.push({
              severity: 'warning',
              code: 'reference-by-place',
              message: `${label}: ${fieldName(field)} refers to ${value.to} ${key} by its place in a file, which changes when the file is sorted; give ${value.to} a key field.`,
              ...where,
            });
          } else {
            diagnostics.push({
              severity: 'error',
              code: 'unknown-reference',
              message: `${label}: ${fieldName(field)} "${key}" names no record of ${value.to}.`,
              ...where,
            });
          }
        }
      }
    }
  }
  return diagnostics;
}
