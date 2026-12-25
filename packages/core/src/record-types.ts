import type { Diagnostic } from './diagnostic.js';
import { nodeIdFromRandomBytes } from './ids.js';
import { isUnit, MAX_DECIMALS } from './number-columns.js';
import type { FieldDeclaration } from './project.js';
import { isStyleName } from './style-name.js';

/** A type a single value can have (ADR 0108). */
export type ValueType =
  | { readonly kind: 'text' }
  | { readonly kind: 'rich-text' }
  | {
      readonly kind: 'number';
      /** The unit its values are in, such as `kg`, which the data does not repeat (ADR 0188). */
      readonly unit?: string;
      /** The digits after the decimal mark (ADR 0188). */
      readonly decimals?: number;
    }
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
  /** The cell style of each value of a choice that has one (ADR 0181), by the value. */
  readonly styles?: Readonly<Record<string, string>>;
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
  /**
   * The field that a reference field of another record shows of a record of this type (ADR 0178);
   * its title when left out.
   */
  readonly shows?: string;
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

/**
 * The record type that a field of a type refers to, for a reference or a list of references, or
 * undefined for any other field (ADR 0142).
 */
export function referenceTo(type: RecordType, name: string): string | undefined {
  const kind = recordField(type, name)?.type;
  if (kind?.kind === 'reference') return kind.to;
  return kind?.kind === 'list' && kind.of.kind === 'reference' ? kind.of.to : undefined;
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
const SHOWN_KINDS: readonly RecordFieldKind[] = ['text', 'number', 'choice'];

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
      if (value.kind === 'number') {
        if (field.type.kind === 'list' && (value.unit ?? value.decimals) !== undefined) {
          report(fieldAt, `A list of numbers has no unit and no decimals.`);
        }
        if (value.unit !== undefined && !isUnit(value.unit)) {
          report(
            `${fieldAt}.unit`,
            `The unit "${value.unit}" must be a line of text that does not start with a digit, a sign or a decimal mark.`,
          );
        }
        const { decimals } = value;
        if (
          decimals !== undefined &&
          (!Number.isInteger(decimals) || decimals < 0 || decimals > MAX_DECIMALS)
        ) {
          report(
            `${fieldAt}.decimals`,
            `The decimals are a whole number from 0 to ${String(MAX_DECIMALS)}.`,
          );
        }
      }
      if (field.styles !== undefined) {
        const values = field.type.kind === 'choice' ? field.type.values : [];
        for (const [styled, style] of Object.entries(field.styles)) {
          if (!values.includes(styled)) {
            report(`${fieldAt}.styles`, `"${styled}" is no value of the choice "${field.name}".`);
          } else if (!isStyleName(style)) {
            report(`${fieldAt}.styles`, `"${style}" is no name of a cell style.`);
          }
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
    if (type.shows !== undefined) {
      const shown = recordField(type, type.shows);
      if (shown === undefined) {
        report(`${at}.shows`, `"${type.shows}", which it shows, is no field of "${type.name}".`);
      } else if (!SHOWN_KINDS.includes(shown.type.kind)) {
        report(`${at}.shows`, `A reference can only show text, a number or a choice.`);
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

// ---------------------------------------------------------------------------------------------
// A field added from a record's line (ADR 0127)

/** The types that Add field offers for a field made from a line `name: value`. */
export const FIELD_GUESSES = ['text', 'number', 'date', 'month', 'yes-no', 'list'] as const;
export type FieldGuess = (typeof FIELD_GUESSES)[number];

/** The type of a field that a value of a line suggests: a number, a date, yes or no, a list. */
export function guessFieldType(value: string): FieldGuess {
  const text = value.trim();
  if (/^-?\d+(\.\d+)?$/.test(text)) return 'number';
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return 'date';
  if (/^\d{4}-\d{2}$/.test(text)) return 'month';
  if (text === 'yes' || text === 'no') return 'yes-no';
  if (text.includes(',')) return 'list';
  return 'text';
}

/** The type of a field as a guess names it. */
export function guessedFieldType(guess: FieldGuess): RecordFieldType {
  switch (guess) {
    case 'date':
      return { kind: 'date', month: false };
    case 'month':
      return { kind: 'date', month: true };
    case 'list':
      return { kind: 'list', of: { kind: 'text' } };
    default:
      return { kind: guess };
  }
}

/**
 * Where a new field goes among the fields of a type (ADR 0127): after the field of the nearest line
 * above it that names one, else before the field of the nearest line below, else at the end.
 * `names` are the names of the lines of the record, and `at` the place of the new one among them.
 */
export function newFieldPlace(type: RecordType, names: readonly string[], at: number): number {
  const index = (name: string | undefined): number =>
    name === undefined ? -1 : type.fields.findIndex((field) => field.name === name);
  for (let line = at - 1; line >= 0; line -= 1) {
    const found = index(names[line]);
    if (found >= 0) return found + 1;
  }
  for (let line = at + 1; line < names.length; line += 1) {
    const found = index(names[line]);
    if (found >= 0) return found;
  }
  return type.fields.length;
}
