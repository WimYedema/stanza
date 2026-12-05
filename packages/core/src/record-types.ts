import type { Diagnostic } from './diagnostic.js';
import { nodeIdFromRandomBytes } from './ids.js';
import type { FieldDeclaration } from './project.js';

/** A type a single value can have (ADR 0108). */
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

export type RecordFieldKind = RecordFieldType['kind'];

/** The kinds of field in a fixed order, as an editor offers them. */
export const RECORD_FIELD_KINDS: readonly RecordFieldKind[] = [
  'text',
  'rich-text',
  'number',
  'choice',
  'date',
  'yes-no',
  'reference',
  'list',
];

export interface RecordField {
  readonly name: string;
  /** The label of the field; the name with its first letter in capitals when left out. */
  readonly label: string;
  readonly type: RecordFieldType;
  readonly required: boolean;
  /** A sequence pattern on a `text` key field, such as `'0000'` or `'S-0'`. */
  readonly sequence?: string;
  /**
   * True for a built-in field of a document (ADR 0007), which a set of documents adds to its
   * record type (ADR 0109). It is never declared, and a view shows it only when it names it.
   */
  readonly builtIn?: boolean;
}

export interface RecordType {
  readonly name: string;
  readonly label: string;
  /** The fields in their order, which is the order of the columns of a plain view. */
  readonly fields: readonly RecordField[];
  /** The name of the field that is the key, if the type has one. */
  readonly key?: string;
}

/** The name Stanza writes its own keys under, so no field can have it. */
export const KEY_FIELD_NAME = 'key';

/** The name `metadata-fields` has when it is read as a record type. */
export const METADATA_RECORD_TYPE = 'metadata-fields';

const KEBAB_CASE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export function isRecordName(name: string): boolean {
  return KEBAB_CASE.test(name);
}

/** The label a field has when it names none: its name with the first letter in capitals. */
export function defaultLabel(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function recordField(type: RecordType, name: string): RecordField | undefined {
  return type.fields.find((field) => field.name === name);
}

/** `metadata-fields` (ADR 0007) as a record type: `string` is `text`, `list` a list of text. */
export function metadataRecordType(fields: ReadonlyMap<string, FieldDeclaration>): RecordType {
  return {
    name: METADATA_RECORD_TYPE,
    label: 'Metadata',
    fields: [...fields].map(([name, declaration]) => ({
      name,
      label: declaration.label ?? defaultLabel(name),
      type:
        declaration.type === 'string' ? { kind: 'text' } : { kind: 'list', of: { kind: 'text' } },
      required: declaration.required,
    })),
  };
}

// ---------------------------------------------------------------------------------------------
// Sequences

export interface Sequence {
  readonly prefix: string;
  /** The least number of digits. */
  readonly digits: number;
}

/** A sequence pattern: a prefix followed by at least one `0`. Undefined when it is not one. */
export function parseSequence(pattern: string): Sequence | undefined {
  const match = /^(.*?)(0+)$/s.exec(pattern);
  if (match === null) return undefined;
  const prefix = match[1] ?? '';
  if (/[\r\n]/.test(prefix)) return undefined;
  return { prefix, digits: (match[2] ?? '').length };
}

/** The number of a key in a sequence, or undefined when the key does not follow it. */
export function sequenceNumber(sequence: Sequence, key: string): number | undefined {
  if (!key.startsWith(sequence.prefix)) return undefined;
  const digits = key.slice(sequence.prefix.length);
  if (!/^\d+$/.test(digits) || digits.length < sequence.digits) return undefined;
  return Number(digits);
}

/**
 * The key of a new record: the highest number in the keys plus one, with at least the digits of
 * the pattern. Keys that do not follow the pattern are passed over; gaps are kept (ADR 0108).
 */
export function nextInSequence(sequence: Sequence, keys: Iterable<string>): string {
  let highest = 0;
  for (const key of keys) {
    const number = sequenceNumber(sequence, key);
    if (number !== undefined && number > highest) highest = number;
  }
  return sequence.prefix + String(highest + 1).padStart(sequence.digits, '0');
}

/** A key of Stanza's own for a new record, made as a block's ID is (ADRs 0001, 0024). */
export function recordKeyFromRandomBytes(bytes: Uint8Array): string {
  return nodeIdFromRandomBytes(bytes);
}

// ---------------------------------------------------------------------------------------------
// Checks of the declarations

/**
 * Checks the record types as declared: names, keys, sequences, choices and the types a reference
 * names. A bad declaration is an `invalid-record-type` error with the path of its property.
 */
export function validateRecordTypes(types: readonly RecordType[]): readonly Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const names = new Set(types.map((type) => type.name));
  const report = (path: string, message: string): void => {
    diagnostics.push({ severity: 'error', code: 'invalid-record-type', message, path });
  };

  for (const type of types) {
    const at = `record-types.${type.name}`;
    if (!isRecordName(type.name)) {
      report(at, `The record type "${type.name}" must have a kebab-case name.`);
    }
    if (type.fields.length === 0) report(`${at}.fields`, `"${type.name}" has no fields.`);
    const seen = new Set<string>();
    for (const field of type.fields) {
      const fieldAt = `${at}.fields.${field.name}`;
      if (seen.has(field.name)) report(fieldAt, `"${field.name}" is a field more than once.`);
      seen.add(field.name);
      if (field.name === KEY_FIELD_NAME) {
        report(fieldAt, `"key" is reserved for the keys Stanza writes; name the field otherwise.`);
      } else if (!isRecordName(field.name)) {
        report(fieldAt, `The field "${field.name}" must have a kebab-case name.`);
      }
      const value = field.type.kind === 'list' ? field.type.of : field.type;
      if (value.kind === 'choice') {
        if (value.values.length === 0) report(fieldAt, `The choice "${field.name}" has no values.`);
        const unique = new Set(value.values);
        if (unique.size !== value.values.length) {
          report(fieldAt, `The choice "${field.name}" has a value more than once.`);
        }
      }
      if (value.kind === 'reference' && !names.has(value.to)) {
        report(fieldAt, `"${field.name}" refers to "${value.to}", which is no record type.`);
      }
      if (field.sequence !== undefined) {
        if (type.key !== field.name || field.type.kind !== 'text') {
          report(fieldAt, `Only a text field that is the key can have a sequence.`);
        }
        if (parseSequence(field.sequence) === undefined) {
          report(
            fieldAt,
            `The sequence "${field.sequence}" must be a prefix followed by at least one 0.`,
          );
        }
      }
    }
    if (type.key !== undefined) {
      const key = recordField(type, type.key);
      if (key === undefined) {
        report(`${at}.key`, `The key "${type.key}" is no field of "${type.name}".`);
      } else if (key.type.kind === 'rich-text' || key.type.kind === 'list') {
        report(`${at}.key`, `The key "${type.key}" cannot be ${key.type.kind}.`);
      }
    }
  }
  return diagnostics;
}
