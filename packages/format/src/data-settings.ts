import {
  defaultLabel,
  isRecordName,
  METADATA_RECORD_TYPE,
  type CsvReadOptions,
  type Diagnostic,
  type DataSetEntry,
  type RecordField,
  type RecordFieldType,
  type RecordType,
  type ValueType,
} from '@stanza/core';
import {
  asMap,
  checkKeys,
  describe,
  isNonEmptyStringList,
  join,
  readBoolean,
  readString,
  type Data,
  type Mutable,
  type Report,
  readYamlRoot,
} from './yaml-decode.js';

/**
 * Reading `record-types` and `data` in `keimeno.yaml` (ADR 0108). What is written wrongly is
 * reported here and left out; what is written well but means nothing, such as a reference to no
 * record type, is for `validateProjectSettings` in `core`.
 */

const VALUE_KINDS: readonly string[] = [
  'text',
  'rich-text',
  'number',
  'choice',
  'date',
  'yes-no',
  'reference',
];

/** The options each kind of value takes, besides `label`, `type` and `required`. */
const OPTIONS: Readonly<Partial<Record<string, readonly string[]>>> = {
  text: ['sequence'],
  'rich-text': [],
  number: ['unit', 'decimals'],
  choice: ['values', 'styles'],
  date: ['month'],
  'yes-no': [],
  reference: ['to'],
  list: ['of', 'values', 'month', 'to'],
};

function readValues(map: Data, path: string, report: Report): readonly string[] | undefined {
  const raw = map['values'];
  if (raw === undefined) {
    report('missing-property', 'A choice needs its "values".', path);
    return undefined;
  }
  if (
    !Array.isArray(raw) ||
    !raw.every((value) => typeof value === 'string' || typeof value === 'number')
  ) {
    report(
      'invalid-type',
      `Expected a list of values, found ${describe(raw)}.`,
      join(path, 'values'),
    );
    return undefined;
  }
  return raw.map(String);
}

/** The cell style of each value of a choice (ADR 0181): `styles`, from a value to a style. */
function readValueStyles(
  map: Data,
  path: string,
  report: Report,
): Readonly<Record<string, string>> | undefined {
  if (map['styles'] === undefined) return undefined;
  const at = join(path, 'styles');
  const styles = asMap(map['styles'], at, report);
  if (styles === undefined) return undefined;
  const read = Object.keys(styles).flatMap((value): [string, string][] => {
    const name = readString(styles, value, at, report);
    return name === undefined ? [] : [[value, name]];
  });
  return read.length === 0 ? undefined : Object.fromEntries(read);
}

/** A number field with its unit and its decimals (ADR 0188). */
function readNumberType(map: Data, path: string, report: Report): RecordFieldType {
  const unit = readString(map, 'unit', path, report)?.trim();
  const decimals = map['decimals'];
  if (decimals !== undefined && typeof decimals !== 'number') {
    report(
      'invalid-type',
      `Expected a number of decimals, found ${describe(decimals)}.`,
      join(path, 'decimals'),
    );
  }
  return {
    kind: 'number',
    ...(unit !== undefined ? { unit } : {}),
    ...(typeof decimals === 'number' ? { decimals } : {}),
  };
}

/** A value type from its kind and the options in `map`, or undefined when it cannot be read. */
function readValueType(
  kind: string,
  map: Data,
  path: string,
  report: Report,
): ValueType | undefined {
  switch (kind) {
    case 'text':
    case 'rich-text':
    case 'number':
    case 'yes-no':
      return { kind };
    case 'choice': {
      const values = readValues(map, path, report);
      return values === undefined ? undefined : { kind, values };
    }
    case 'date':
      return { kind, month: readBoolean(map, 'month', path, report) ?? false };
    case 'reference': {
      const to = readString(map, 'to', path, report);
      if (map['to'] === undefined) report('missing-property', 'A reference needs "to".', path);
      return to === undefined ? undefined : { kind, to };
    }
    default:
      report(
        'invalid-value',
        `"${kind}" is no type of a value; expected one of ${VALUE_KINDS.join(', ')}.`,
        path,
      );
      return undefined;
  }
}

/**
 * The type of a list: `of: text`, with the options of its values beside it on the field
 * (`of: choice, values: [...]`), or `of: { type: choice, values: [...] }`.
 */
function readListType(map: Data, path: string, report: Report): RecordFieldType | undefined {
  const of = map['of'];
  const at = join(path, 'of');
  if (of === undefined) {
    report('missing-property', 'A list needs "of", the type of its values.', path);
    return undefined;
  }
  if (typeof of === 'string') {
    const value = readValueType(of, map, at, report);
    return value === undefined ? undefined : { kind: 'list', of: value };
  }
  const inner = asMap(of, at, report);
  if (inner === undefined) return undefined;
  const kind = readString(inner, 'type', at, report);
  if (kind === undefined) {
    if (inner['type'] === undefined) report('missing-property', 'Expected a "type".', at);
    return undefined;
  }
  checkKeys(inner, ['type', ...(kind === 'number' ? [] : (OPTIONS[kind] ?? []))], at, report);
  const value = readValueType(kind, inner, join(at, 'type'), report);
  return value === undefined ? undefined : { kind: 'list', of: value };
}

function readField(name: string, map: Data, path: string, report: Report): RecordField | undefined {
  const kind = readString(map, 'type', path, report);
  if (kind === undefined) {
    if (map['type'] === undefined) report('missing-property', 'A field needs a "type".', path);
    return undefined;
  }
  const options = OPTIONS[kind] ?? [];
  checkKeys(map, ['label', 'type', 'required', ...options], path, report);
  const type =
    kind === 'list'
      ? readListType(map, path, report)
      : kind === 'number'
        ? readNumberType(map, path, report)
        : readValueType(kind, map, join(path, 'type'), report);
  const label = readString(map, 'label', path, report);
  const required = readBoolean(map, 'required', path, report);
  const sequence = kind === 'text' ? readString(map, 'sequence', path, report) : undefined;
  const styles = kind === 'choice' ? readValueStyles(map, path, report) : undefined;
  if (type === undefined) return undefined;
  return {
    name,
    label: label ?? defaultLabel(name),
    type,
    required: required ?? false,
    ...(styles !== undefined ? { styles } : {}),
    ...(sequence !== undefined ? { sequence } : {}),
  };
}

function readRecordType(name: string, map: Data, path: string, report: Report): RecordType {
  checkKeys(map, ['label', 'key', 'shows', 'fields'], path, report);
  const label = readString(map, 'label', path, report);
  const key = readString(map, 'key', path, report);
  const shows = readString(map, 'shows', path, report);
  const fields: RecordField[] = [];
  if (map['fields'] === undefined) {
    report('missing-property', 'A record type needs its "fields".', path);
  } else {
    const fieldsAt = join(path, 'fields');
    const fieldMap = asMap(map['fields'], fieldsAt, report);
    for (const [fieldName, value] of Object.entries(fieldMap ?? {})) {
      const at = join(fieldsAt, fieldName);
      const declaration = asMap(value, at, report);
      if (declaration === undefined) continue;
      const field = readField(fieldName, declaration, at, report);
      if (field !== undefined) fields.push(field);
    }
  }
  return {
    name,
    label: label ?? defaultLabel(name),
    fields,
    ...(key !== undefined ? { key } : {}),
    ...(shows !== undefined ? { shows } : {}),
  };
}

/** `record-types`: each type by its name, in the order of the file. */
export function readRecordTypes(data: Data, report: Report): readonly RecordType[] | undefined {
  const raw = data['record-types'];
  if (raw === undefined) return undefined;
  const map = asMap(raw, 'record-types', report);
  if (map === undefined) return undefined;
  const types: RecordType[] = [];
  for (const [name, value] of Object.entries(map)) {
    const path = join('record-types', name);
    const declaration = asMap(value, path, report);
    if (declaration !== undefined) types.push(readRecordType(name, declaration, path, report));
  }
  return types;
}

function readCsvOptions(
  map: Data,
  path: string,
  report: Report,
): Partial<CsvReadOptions> | undefined {
  checkKeys(map, ['delimiter', 'decimal'], path, report);
  const result: Mutable<Partial<CsvReadOptions>> = {};
  const delimiter = readString(map, 'delimiter', path, report);
  if (delimiter !== undefined) {
    if (/^[^"\r\n]$/u.test(delimiter)) result.delimiter = delimiter;
    else {
      report(
        'invalid-value',
        'The delimiter must be one character, not a quote or a line break.',
        join(path, 'delimiter'),
      );
    }
  }
  const decimal = readString(map, 'decimal', path, report);
  if (decimal !== undefined) {
    if (decimal === '.' || decimal === ',') result.decimal = decimal;
    else report('invalid-value', 'The decimal mark must be "." or ",".', join(path, 'decimal'));
  }
  if (result.delimiter !== undefined && result.delimiter === result.decimal) {
    report('invalid-value', 'The delimiter and the decimal mark must differ.', path);
  }
  return result;
}

/** A record type read from a file of its own, with the problems of the file. */
export interface RecordTypeFileResult {
  readonly type: RecordType | undefined;
  readonly diagnostics: readonly Diagnostic[];
}

/**
 * A record type in a file of its own, `types/<name>.yaml` (ADR 0151): what an entry of
 * `record-types` holds, at the top of the file, with the file's name as the type's name. The paths
 * of its problems start in the file.
 */
export function parseRecordTypeFile(name: string, source: string): RecordTypeFileResult {
  const diagnostics: Diagnostic[] = [];
  if (!isRecordName(name) || name === METADATA_RECORD_TYPE) {
    diagnostics.push({
      severity: 'error',
      code: 'invalid-record-type',
      message: `"${name}" is no name of a record type: the name of the file is the name of its type, in lowercase words with hyphens.`,
    });
    return { type: undefined, diagnostics };
  }
  const root = readYamlRoot(source, diagnostics);
  if (root === undefined) return { type: undefined, diagnostics };
  const report: Report = (code, message, path) => {
    diagnostics.push({ severity: 'error', code, message, ...(path === '' ? {} : { path }) });
  };
  return { type: readRecordType(name, root, '', report), diagnostics };
}

/** `data`, the catalogue: each set by its name, in the order of the file. */
/** `sections` of a set (ADR 0118): one document type, or a list of them. */
function readSections(value: unknown, path: string, report: Report): readonly string[] | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'string' && value !== '') return [value];
  if (isNonEmptyStringList(value)) return value;
  report(
    'invalid-type',
    `Expected a document type or a list of them, found ${describe(value)}.`,
    path,
  );
  return undefined;
}

export function readCatalogue(data: Data, report: Report): readonly DataSetEntry[] | undefined {
  const raw = data['data'];
  if (raw === undefined) return undefined;
  const map = asMap(raw, 'data', report);
  if (map === undefined) return undefined;
  const entries: DataSetEntry[] = [];
  for (const [name, value] of Object.entries(map)) {
    const path = join('data', name);
    const entry = asMap(value, path, report);
    if (entry === undefined) continue;
    checkKeys(
      entry,
      ['source', 'documents', 'sections', 'type', 'read', 'records', 'owned'],
      path,
      report,
    );
    const sections = readSections(entry['sections'], join(path, 'sections'), report);
    const owned = readBoolean(entry, 'owned', path, report);
    const records = readString(entry, 'records', path, report);
    const source = readString(entry, 'source', path, report);
    const documents = readString(entry, 'documents', path, report);
    if (
      entry['source'] === undefined &&
      entry['documents'] === undefined &&
      entry['sections'] === undefined
    ) {
      report(
        'missing-property',
        'A set needs its "source", "documents" with a document type, or "sections" with document types.',
        path,
      );
    }
    const type = readString(entry, 'type', path, report);
    const readMap =
      entry['read'] === undefined ? undefined : asMap(entry['read'], join(path, 'read'), report);
    const read =
      readMap === undefined ? undefined : readCsvOptions(readMap, join(path, 'read'), report);
    if (source === undefined && documents === undefined && sections === undefined) continue;
    entries.push({
      name,
      ...(source !== undefined ? { source } : {}),
      ...(documents !== undefined ? { documents } : {}),
      ...(sections !== undefined ? { sections } : {}),
      ...(type !== undefined ? { type } : {}),
      ...(read !== undefined ? { read } : {}),
      ...(records !== undefined ? { records } : {}),
      ...(owned !== undefined ? { owned } : {}),
    });
  }
  return entries;
}
