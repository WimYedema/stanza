import { DIAGNOSTIC_CODES, isCheck } from './check-codes.js';
import type { Diagnostic, Severity } from './diagnostic.js';
import type { Block, ListItemBlock } from './document.js';
import type { NodeId } from './ids.js';

/**
 * Check levels, the baseline and suppressions (ADR 0110), applied to the diagnostics of a
 * project. A problem of reading passes through unchanged: its level is fixed, and it is never
 * accepted or suppressed.
 */

export type CheckLevel = Severity | 'off';

export const CHECK_LEVELS: readonly CheckLevel[] = ['error', 'warning', 'info', 'off'];

export function isCheckLevel(value: unknown): value is CheckLevel {
  return typeof value === 'string' && (CHECK_LEVELS as readonly string[]).includes(value);
}

/** The file of the baseline, at the root of the project. */
export const BASELINE_FILE = 'keimeno-baseline.yaml';

/**
 * What the baseline accepts of one code in one file: the blocks by their IDs, and a count of the
 * diagnostics without a block. With a reason, the entry is a suppression.
 */
export interface BaselineEntry {
  readonly ids?: readonly NodeId[];
  readonly count?: number;
  readonly reason?: string;
}

/** The baseline: by file, then by code. */
export type Baseline = ReadonlyMap<string, ReadonlyMap<string, BaselineEntry>>;

/** A suppression in the annotation of a block: `suppress="code: reason"`. */
export interface Suppression {
  readonly file: string;
  readonly nodeId: NodeId;
  readonly code: string;
  /** Empty when the annotation gives none. */
  readonly reason: string;
  readonly line?: number;
}

/**
 * The suppressions in the annotations of a document's blocks, those in list items included. A
 * block without an ID has none: format gives every block an ID before a project is checked.
 */
export function documentSuppressions(
  file: string,
  blocks: readonly (Block | ListItemBlock)[],
): Suppression[] {
  return blocks.flatMap((block) => {
    const nodeId = block.id;
    return [
      ...(nodeId === undefined ? [] : (block.suppress ?? []).map((s) => ({ file, nodeId, ...s }))),
      ...(block.type === 'list'
        ? block.items.flatMap((item) => documentSuppressions(file, item.blocks))
        : []),
    ];
  });
}

export type FileDiagnostic = Diagnostic & { readonly file: string };

export interface CheckOptions {
  /** Levels the project sets, by code. A code that is not a check is left out. */
  readonly levels?: ReadonlyMap<string, CheckLevel>;
  readonly baseline?: Baseline;
  readonly suppressions?: readonly Suppression[];
  /**
   * The files that were checked, when not all of them were (`--file`, ADR 0076). Entries and
   * suppressions of other files are not reported as stale.
   */
  readonly files?: ReadonlySet<string>;
}

export interface CheckResult<T extends FileDiagnostic> {
  /** The diagnostics to show, at their levels, then the stale entries and suppressions. */
  readonly shown: readonly (T | FileDiagnostic)[];
  /** Accepted by the baseline. */
  readonly accepted: readonly T[];
  /** Suppressed with a reason, on a block or in the baseline. */
  readonly suppressed: readonly T[];
  /** Entries of the baseline that matched nothing. */
  readonly stale: number;
}

/** The level of a code: the project's when it sets one for a check, otherwise as raised. */
export function levelOf(
  diagnostic: Diagnostic,
  levels: ReadonlyMap<string, CheckLevel> | undefined,
): CheckLevel {
  if (!isCheck(diagnostic.code)) return diagnostic.severity;
  return levels?.get(diagnostic.code) ?? diagnostic.severity;
}

const suppressionKey = (file: string, nodeId: string, code: string): string =>
  `${file}\u0000${nodeId}\u0000${code}`;

export function applyChecks<T extends FileDiagnostic>(
  diagnostics: readonly T[],
  options: CheckOptions = {},
): CheckResult<T> {
  const { levels, baseline, suppressions = [], files } = options;
  const checked = (file: string): boolean => files === undefined || files.has(file);
  const shown: (T | FileDiagnostic)[] = [];
  const accepted: T[] = [];
  const suppressed: T[] = [];

  // Levels: off removes a diagnostic; a level replaces its severity.
  const remaining: T[] = [];
  for (const diagnostic of diagnostics) {
    const level = levelOf(diagnostic, levels);
    if (level === 'off') continue;
    remaining.push(level === diagnostic.severity ? diagnostic : { ...diagnostic, severity: level });
  }

  // Suppressions on blocks, with a reason. One without a reason suppresses nothing.
  const blockSuppressions = new Map<string, Suppression>();
  for (const suppression of suppressions) {
    if (suppression.reason.trim() !== '') {
      blockSuppressions.set(
        suppressionKey(suppression.file, suppression.nodeId, suppression.code),
        suppression,
      );
    }
  }
  const used = new Set<string>();
  const unsuppressed: T[] = [];
  for (const diagnostic of remaining) {
    const key =
      diagnostic.nodeId === undefined || !isCheck(diagnostic.code)
        ? undefined
        : suppressionKey(diagnostic.file, diagnostic.nodeId, diagnostic.code);
    if (key !== undefined && blockSuppressions.has(key)) {
      used.add(key);
      suppressed.push(diagnostic);
    } else {
      unsuppressed.push(diagnostic);
    }
  }

  // The baseline, by file and code: blocks by ID, the rest by count.
  const groups = new Map<string, T[]>();
  for (const diagnostic of unsuppressed) {
    const entry = isCheck(diagnostic.code)
      ? baseline?.get(diagnostic.file)?.get(diagnostic.code)
      : undefined;
    if (entry === undefined) continue;
    const key = `${diagnostic.file}\u0000${diagnostic.code}`;
    groups.set(key, [...(groups.get(key) ?? []), diagnostic]);
  }
  const taken = new Set<T>();
  const staleEntries: FileDiagnostic[] = [];
  const unusedSuppressions: FileDiagnostic[] = [];
  let stale = 0;

  for (const [file, codes] of [...(baseline ?? new Map<string, never>())].sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  )) {
    for (const [code, entry] of [...codes].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
      const found = groups.get(`${file}\u0000${code}`) ?? [];
      const hasReason = entry.reason !== undefined && entry.reason.trim() !== '';
      const into = hasReason ? suppressed : accepted;
      const path = `${file}.${code}`;

      const ids = new Set(entry.ids ?? []);
      const byId = found.filter((d) => d.nodeId !== undefined && ids.has(d.nodeId));
      for (const d of byId) taken.add(d);
      into.push(...byId);
      const missingIds = [...ids].filter((id) => !byId.some((d) => d.nodeId === id));

      // More than the count accepts: all are shown, since Stanza cannot tell which are new.
      const count = entry.count ?? 0;
      const byCount = found.filter((d) => d.nodeId === undefined);
      const countFits = count > 0 && byCount.length > 0 && byCount.length <= count;
      if (countFits) {
        for (const d of byCount) taken.add(d);
        into.push(...byCount);
      }

      if (entry.reason !== undefined && entry.reason.trim() === '' && checked(file)) {
        unusedSuppressions.push({
          file: BASELINE_FILE,
          severity: 'warning',
          code: 'suppression-without-reason',
          message: `The entry for ${code} in ${file} has an empty reason; give one, or remove the reason to accept it as debt.`,
          path,
        });
      }
      if (!checked(file)) continue;
      const nothing = byId.length === 0 && !countFits && byCount.length <= count;
      const partly = missingIds.length > 0 || byCount.length < count;
      if (nothing || partly) {
        if (hasReason) {
          unusedSuppressions.push({
            file: BASELINE_FILE,
            severity: 'warning',
            code: 'unused-suppression',
            message: isCheck(code)
              ? `The suppression of ${code} in ${file} ${nothing ? 'suppresses nothing' : 'suppresses less than it says'}; remove it or correct it.`
              : `${code} is no check, so it cannot be suppressed; remove the entry for it in ${file}.`,
            path,
          });
        } else {
          stale += 1;
          staleEntries.push({
            file: BASELINE_FILE,
            severity: 'info',
            code: 'stale-baseline',
            message: nothing
              ? `The baseline accepts ${code} in ${file}, which is no longer found; run "stanza validate --update-baseline".`
              : `The baseline accepts more of ${code} in ${file} than is found now; run "stanza validate --update-baseline".`,
            path,
          });
        }
      }
    }
  }

  for (const diagnostic of unsuppressed) {
    if (!taken.has(diagnostic)) shown.push(diagnostic);
  }
  shown.push(...staleEntries);

  // The suppressions on blocks: without a reason, or suppressing nothing.
  for (const suppression of suppressions) {
    if (!checked(suppression.file)) continue;
    const where = {
      file: suppression.file,
      nodeId: suppression.nodeId,
      ...(suppression.line !== undefined ? { line: suppression.line } : {}),
    };
    if (suppression.reason.trim() === '') {
      shown.push({
        ...where,
        severity: 'warning',
        code: 'suppression-without-reason',
        message: `The suppression of ${suppression.code} gives no reason; write it as suppress="${suppression.code}: <reason>".`,
      });
    } else if (!used.has(suppressionKey(suppression.file, suppression.nodeId, suppression.code))) {
      shown.push({
        ...where,
        severity: 'warning',
        code: 'unused-suppression',
        message: !DIAGNOSTIC_CODES.has(suppression.code)
          ? `${suppression.code} is no code of Stanza, so the suppression suppresses nothing.`
          : !isCheck(suppression.code)
            ? `${suppression.code} is no check, so it cannot be suppressed.`
            : `The suppression of ${suppression.code} suppresses nothing; remove it.`,
      });
    }
  }
  shown.push(...unusedSuppressions);

  return { shown, accepted, suppressed, stale };
}

/**
 * The baseline that accepts the diagnostics of checks found now, and nothing else
 * (`--update-baseline`): after the project's levels, and without those suppressed on a block.
 * The reason of an entry that still matches is kept. With `files`, the entries of the other
 * files are kept as they are.
 */
export function baselineOf(
  diagnostics: readonly FileDiagnostic[],
  options: CheckOptions = {},
): Map<string, Map<string, BaselineEntry>> {
  const { levels, baseline, suppressions = [], files } = options;
  const blockSuppressions = new Set(
    suppressions
      .filter((s) => s.reason.trim() !== '')
      .map((s) => suppressionKey(s.file, s.nodeId, s.code)),
  );
  const found = new Map<string, Map<string, { ids: Set<NodeId>; count: number }>>();
  for (const diagnostic of diagnostics) {
    if (!isCheck(diagnostic.code) || levelOf(diagnostic, levels) === 'off') continue;
    if (files !== undefined && !files.has(diagnostic.file)) continue;
    if (
      diagnostic.nodeId !== undefined &&
      blockSuppressions.has(suppressionKey(diagnostic.file, diagnostic.nodeId, diagnostic.code))
    ) {
      continue;
    }
    const codes =
      found.get(diagnostic.file) ?? new Map<string, { ids: Set<NodeId>; count: number }>();
    found.set(diagnostic.file, codes);
    const entry = codes.get(diagnostic.code) ?? { ids: new Set<NodeId>(), count: 0 };
    codes.set(diagnostic.code, entry);
    if (diagnostic.nodeId === undefined) entry.count += 1;
    else entry.ids.add(diagnostic.nodeId);
  }

  const result = new Map<string, Map<string, BaselineEntry>>();
  for (const [file, codes] of baseline ?? new Map<string, never>()) {
    if (files !== undefined && !files.has(file)) result.set(file, new Map(codes));
  }
  for (const [file, codes] of found) {
    const entries = new Map<string, BaselineEntry>();
    for (const [code, { ids, count }] of codes) {
      const reason = baseline?.get(file)?.get(code)?.reason;
      entries.set(code, {
        ...(ids.size > 0 ? { ids: [...ids].sort() } : {}),
        ...(count > 0 ? { count } : {}),
        ...(reason !== undefined && reason.trim() !== '' ? { reason } : {}),
      });
    }
    result.set(file, entries);
  }
  return result;
}
