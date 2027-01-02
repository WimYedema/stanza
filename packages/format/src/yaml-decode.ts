import {
  isStyleName,
  type ColorValue,
  type Diagnostic,
  type StyleName,
  type StyleSuppressions,
} from '@stanza/core';
import { parseDocument } from 'yaml';
import { FORMAT_VERSION } from './front-matter.js';
import { LEGACY_FORMAT_CODE, LEGACY_FORMAT_KEYS, LEGACY_FORMAT_MESSAGE } from './legacy.js';
import { NEWER_FORMAT_CODE, newerFormatMessage } from './newer-format.js';

/** Shared helpers for reading the YAML files of a project (stylesheet, project file). */

export type Mutable<T> = { -readonly [K in keyof T]: T[K] };
export type Report = (code: string, message: string, path: string) => void;
export type Data = Readonly<Record<string, unknown>>;

export const KEBAB_CASE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

export function join(path: string, key: string): string {
  return path === '' ? key : `${path}.${key}`;
}

export function readName(
  map: Data,
  key: string,
  path: string,
  report: Report,
): StyleName | undefined {
  const value = map[key];
  if (value === undefined) return undefined;
  if (typeof value === 'string' && isStyleName(value)) return value;
  report('invalid-value', 'Expected a kebab-case style name.', join(path, key));
  return undefined;
}

export function describe(value: unknown): string {
  if (value === null || value === undefined) {
    return 'nothing (a `#` starts a comment in YAML, so quote color values)';
  }
  return Array.isArray(value) ? 'a list' : typeof value;
}

export function asMap(value: unknown, path: string, report: Report): Data | undefined {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Data;
  }
  report('invalid-type', `Expected a mapping, found ${describe(value)}.`, path);
  return undefined;
}

export function checkKeys(
  map: Data,
  allowed: readonly string[],
  path: string,
  report: Report,
): void {
  for (const key of Object.keys(map)) {
    if (!allowed.includes(key)) {
      report('unknown-property', `Unknown property "${key}".`, join(path, key));
    }
  }
}

export function readNumber(
  map: Data,
  key: string,
  path: string,
  report: Report,
): number | undefined {
  const value = map[key];
  if (value === undefined) return undefined;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  report('invalid-type', `Expected a number, found ${describe(value)}.`, join(path, key));
  return undefined;
}

export function readBoolean(
  map: Data,
  key: string,
  path: string,
  report: Report,
): boolean | undefined {
  const value = map[key];
  if (value === undefined) return undefined;
  if (typeof value === 'boolean') return value;
  report('invalid-type', `Expected true or false, found ${describe(value)}.`, join(path, key));
  return undefined;
}

export function readString(
  map: Data,
  key: string,
  path: string,
  report: Report,
): string | undefined {
  const value = map[key];
  if (value === undefined) return undefined;
  if (typeof value === 'string') return value;
  report('invalid-type', `Expected a string, found ${describe(value)}.`, join(path, key));
  return undefined;
}

export function isNonEmptyStringList(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string')
  );
}

/**
 * Parses YAML text into its top-level mapping. Problems are added to `diagnostics`;
 * undefined is returned when there is no usable mapping.
 */
export function readYamlRoot(source: string, diagnostics: Diagnostic[]): Data | undefined {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const document = parseDocument(text);
  for (const error of document.errors) {
    diagnostics.push({
      severity: 'error',
      code: 'invalid-yaml',
      message: error.message,
      ...(error.linePos !== undefined ? { line: error.linePos[0].line } : {}),
    });
  }
  if (document.errors.length > 0) return undefined;
  const report: Report = (code, message, path) => {
    diagnostics.push({ severity: 'error', code, message, path });
  };
  return asMap(document.toJS(), '', report);
}

/**
 * Reports a file from before the format was named Keimeno (ADR 0208), which has `stanza-format` or
 * `phrase-format` and no `keimeno-format`. Such a file is not read further, so its other keys give no diagnostics.
 */
export function reportLegacyFormat(data: Data, report: Report): boolean {
  const key = LEGACY_FORMAT_KEYS.find((old) => data[old] !== undefined);
  if (data['keimeno-format'] !== undefined || key === undefined) return false;
  report(LEGACY_FORMAT_CODE, LEGACY_FORMAT_MESSAGE, key);
  return true;
}

/**
 * Reports a file of a newer Stanza (ADR 0209), which is not read further: what this version does not
 * know in it is no typing error.
 */
export function reportNewerFormat(data: Data, newest: number, report: Report): boolean {
  const version = data['keimeno-format'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version <= newest) return false;
  report(NEWER_FORMAT_CODE, newerFormatMessage(version, newest), 'keimeno-format');
  return true;
}

/** Reads and checks the `keimeno-format` property; `reportNewerFormat` comes before it. */
export function readFormatVersion(data: Data, report: Report): number | undefined {
  const version = data['keimeno-format'];
  const formatVersion =
    typeof version === 'number' && Number.isInteger(version) ? version : undefined;
  if (formatVersion === undefined) {
    report(
      'format-version-missing',
      'The file must contain a whole number "keimeno-format".',
      'keimeno-format',
    );
  } else if (formatVersion < FORMAT_VERSION) {
    report(
      'format-version-unsupported',
      `There is no format ${String(formatVersion)}; the first is ${String(FORMAT_VERSION)}.`,
      'keimeno-format',
    );
  }
  return formatVersion;
}

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

/** A color: `#RRGGBB`, which ADR 0065 reports, or the name of a color token. */
export function colorOf(value: unknown, path: string, report: Report): ColorValue | undefined {
  if (typeof value === 'string' && HEX_COLOR.test(value)) {
    return { kind: 'hex', hex: value.toUpperCase() };
  }
  if (typeof value === 'string' && KEBAB_CASE.test(value)) return { kind: 'token', name: value };
  report(
    'invalid-type',
    `Expected a #RRGGBB color or a color token name, found ${describe(value)}.`,
    path,
  );
  return undefined;
}

export function readColor(
  map: Data,
  key: string,
  path: string,
  report: Report,
): ColorValue | undefined {
  return map[key] === undefined ? undefined : colorOf(map[key], join(path, key), report);
}

/**
 * The checks a style or a page template suppresses, code to reason (ADRs 0130, 0144). A code with
 * no value has an empty reason, which the checks report, as for a block.
 */
export function readSuppress(
  map: Data,
  path: string,
  report: Report,
): StyleSuppressions | undefined {
  if (map['suppress'] === undefined) return undefined;
  const here = join(path, 'suppress');
  const declared = asMap(map['suppress'], here, report);
  if (declared === undefined) return undefined;
  const suppress = new Map<string, string>();
  for (const [code, reason] of Object.entries(declared)) {
    if (reason === null || typeof reason === 'string') suppress.set(code, reason ?? '');
    else
      report(
        'invalid-type',
        `Expected the reason as text, found ${describe(reason)}.`,
        join(here, code),
      );
  }
  return suppress;
}
