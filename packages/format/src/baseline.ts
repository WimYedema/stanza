import {
  isNodeId,
  isSafeRelativePath,
  type Baseline,
  type BaselineEntry,
  type Diagnostic,
  type NodeId,
} from '@stanza/core';
import { asMap, checkKeys, describe, join, readYamlRoot, type Report } from './yaml-decode.js';

/**
 * The baseline, `keimeno-baseline.yaml` (ADR 0110): the diagnostics of checks that a project
 * accepts, by file and code. Each code has a count, a list of block IDs, or a mapping with
 * `count`, `ids` and a `reason`. The file is only written by `stanza validate --update-baseline`,
 * in one normal form: sorted, without dates, so that the same diagnostics give the same bytes.
 */

export interface BaselineParseResult {
  readonly baseline: Baseline;
  readonly diagnostics: readonly Diagnostic[];
}

const HEADER =
  '# Written by "stanza validate --update-baseline". Accepted diagnostics, one per entry.';

const CODE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

function readIds(value: unknown, path: string, report: Report): readonly NodeId[] | undefined {
  if (!Array.isArray(value) || value.length === 0) {
    report('invalid-baseline', `Expected a list of block IDs, found ${describe(value)}.`, path);
    return undefined;
  }
  const ids: NodeId[] = [];
  for (const item of value as unknown[]) {
    if (typeof item === 'string' && isNodeId(item)) ids.push(item);
    else report('invalid-baseline', `"${String(item)}" is not a block ID.`, path);
  }
  return ids.length === 0 ? undefined : ids;
}

function readEntry(value: unknown, path: string, report: Report): BaselineEntry | undefined {
  if (isCount(value)) return { count: value };
  if (Array.isArray(value)) {
    const ids = readIds(value, path, report);
    return ids === undefined ? undefined : { ids };
  }
  if (typeof value !== 'object' || value === null) {
    report(
      'invalid-baseline',
      `Expected a count, a list of block IDs or a mapping, found ${describe(value)}.`,
      path,
    );
    return undefined;
  }
  const map = asMap(value, path, report);
  if (map === undefined) return undefined;
  checkKeys(map, ['count', 'ids', 'reason'], path, report);
  const { count, ids, reason } = map;
  if (count !== undefined && !isCount(count)) {
    report('invalid-baseline', 'The count must be a whole number above 0.', join(path, 'count'));
  }
  const readIdList = ids === undefined ? undefined : readIds(ids, join(path, 'ids'), report);
  if (reason !== undefined && typeof reason !== 'string') {
    report(
      'invalid-baseline',
      `The reason must be text, found ${describe(reason)}.`,
      join(path, 'reason'),
    );
  }
  const entry: BaselineEntry = {
    ...(readIdList !== undefined ? { ids: readIdList } : {}),
    ...(isCount(count) ? { count } : {}),
    ...(typeof reason === 'string' ? { reason } : {}),
  };
  if (entry.ids === undefined && entry.count === undefined) {
    report('invalid-baseline', 'An entry needs a count or a list of block IDs.', path);
    return undefined;
  }
  return entry;
}

/** Reads a baseline. An empty file accepts nothing. */
export function parseBaseline(source: string): BaselineParseResult {
  const diagnostics: Diagnostic[] = [];
  const report: Report = (code, message, path) => {
    diagnostics.push({ severity: 'error', code, message, path });
  };
  const baseline = new Map<string, Map<string, BaselineEntry>>();
  const withoutComments = source.replace(/^\s*#.*$/gm, '').trim();
  if (withoutComments === '') return { baseline, diagnostics };
  const data = readYamlRoot(source, diagnostics);
  if (data === undefined) return { baseline, diagnostics };

  for (const [file, codes] of Object.entries(data)) {
    if (!isSafeRelativePath(file)) {
      report('invalid-baseline', `"${file}" is not a path in the project.`, file);
      continue;
    }
    const map = asMap(codes, file, report);
    if (map === undefined) continue;
    const entries = new Map<string, BaselineEntry>();
    for (const [code, value] of Object.entries(map)) {
      const path = join(file, code);
      if (!CODE.test(code)) {
        report('invalid-baseline', `"${code}" is not a code.`, path);
        continue;
      }
      const entry = readEntry(value, path, report);
      if (entry !== undefined) entries.set(code, entry);
    }
    if (entries.size > 0) baseline.set(file, entries);
  }
  return { baseline, diagnostics };
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** A key or a value as a YAML scalar: plain when it is safe, otherwise in single quotes. */
function scalar(text: string): string {
  return /^[A-Za-z0-9_][A-Za-z0-9_./-]*$/.test(text) && !/^(true|false|null|~|\d)/i.test(text)
    ? text
    : `'${text.replace(/\s*\n\s*/g, ' ').replace(/'/g, "''")}'`;
}

function entryText(entry: BaselineEntry): string {
  const ids = entry.ids === undefined ? undefined : `[${[...entry.ids].sort(byText).join(', ')}]`;
  const reason = entry.reason?.trim();
  if (reason === undefined || reason === '') {
    if (ids === undefined) return String(entry.count ?? 0);
    if (entry.count === undefined) return ids;
  }
  const parts = [
    ...(entry.count !== undefined ? [`count: ${String(entry.count)}`] : []),
    ...(ids !== undefined ? [`ids: ${ids}`] : []),
    ...(reason !== undefined && reason !== ''
      ? [`reason: '${reason.replace(/\s*\n\s*/g, ' ').replace(/'/g, "''")}'`]
      : []),
  ];
  return `{ ${parts.join(', ')} }`;
}

/** The baseline in its normal form: files, then codes, then IDs sorted; one line per code. */
export function serializeBaseline(baseline: Baseline): string {
  const lines = [HEADER];
  for (const [file, codes] of [...baseline].sort(([a], [b]) => byText(a, b))) {
    if (codes.size === 0) continue;
    lines.push(`${scalar(file)}:`);
    for (const [code, entry] of [...codes].sort(([a], [b]) => byText(a, b))) {
      lines.push(`  ${code}: ${entryText(entry)}`);
    }
  }
  return `${lines.join('\n')}\n`;
}
