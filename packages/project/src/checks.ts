import {
  BASELINE_FILE,
  applyChecks,
  baselineOf,
  documentSuppressions,
  type Baseline,
  type CheckOptions,
  type Document,
  type ProjectSettings,
} from '@stanza/core';
import { parseBaseline, serializeBaseline } from '@stanza/format';
import { inFile, type ProjectDiagnostic } from './diagnostics.js';
import type { ProjectStorage } from './storage.js';

/**
 * The checks of a project (ADR 0110): its levels, the baseline in `keimeno-baseline.yaml` and the
 * suppressions on blocks, applied to what loading found.
 */

export interface ProjectChecks {
  /** Every diagnostic found, before the levels, the baseline and the suppressions. */
  readonly found: readonly ProjectDiagnostic[];
  /** The levels, the baseline and the suppressions of the project. */
  readonly options: CheckOptions;
  /** True when the project has a baseline file. */
  readonly hasBaseline: boolean;
  /** Problems in reading the baseline file; shown, and left out of a new baseline. */
  readonly baselineProblems: readonly ProjectDiagnostic[];
  readonly accepted: number;
  readonly suppressed: number;
  readonly stale: number;
}

/** The baseline of a project; a project without the file accepts nothing. */
export async function readBaseline(storage: ProjectStorage): Promise<{
  readonly baseline: Baseline;
  readonly exists: boolean;
  readonly diagnostics: readonly ProjectDiagnostic[];
}> {
  // A project whose root cannot be listed cannot be loaded either; that error is not caught here.
  const exists = (await storage.list('')).some(
    (entry) => !entry.directory && entry.name === BASELINE_FILE,
  );
  if (!exists) return { baseline: new Map(), exists, diagnostics: [] };
  let text: string;
  try {
    text = await storage.readText(BASELINE_FILE);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return {
      baseline: new Map(),
      exists,
      diagnostics: [
        {
          file: BASELINE_FILE,
          severity: 'error',
          code: 'file-unreadable',
          message: `Cannot read the file: ${reason}`,
        },
      ],
    };
  }
  const parsed = parseBaseline(text);
  return {
    baseline: parsed.baseline,
    exists,
    diagnostics: inFile(BASELINE_FILE, parsed.diagnostics),
  };
}

/** The options of the checks of a project: its levels, its baseline and the suppressions. */
export function checkOptions(
  settings: ProjectSettings | undefined,
  baseline: Baseline,
  documents: readonly { readonly path: string; readonly document: Document }[],
): CheckOptions {
  return {
    ...(settings?.checks !== undefined ? { levels: settings.checks } : {}),
    baseline,
    suppressions: documents.flatMap(({ path, document }) =>
      documentSuppressions(path, document.blocks),
    ),
  };
}

/**
 * The checks applied: what to show, and how many were accepted, suppressed or stale. With
 * `files`, the baseline is applied to those files only (`--file`).
 */
export function applyProjectChecks(
  checks: Pick<ProjectChecks, 'found' | 'options' | 'baselineProblems'>,
  files?: ReadonlySet<string>,
): {
  readonly shown: readonly ProjectDiagnostic[];
  readonly accepted: number;
  readonly suppressed: number;
  readonly stale: number;
} {
  const result = applyChecks(checks.found, {
    ...checks.options,
    ...(files !== undefined ? { files } : {}),
  });
  return {
    shown: [...checks.baselineProblems, ...result.shown],
    accepted: result.accepted.length,
    suppressed: result.suppressed.length,
    stale: result.stale,
  };
}

/**
 * Writes the baseline that accepts every diagnostic of a check found now (`--update-baseline`).
 * Entries with a reason are kept while they match. A project with nothing to accept and no
 * baseline file gets none.
 */
export async function updateBaseline(
  storage: ProjectStorage,
  checks: ProjectChecks,
  files?: ReadonlySet<string>,
): Promise<{ readonly baseline: Baseline; readonly written: boolean }> {
  const baseline = baselineOf(checks.found, {
    ...checks.options,
    ...(files !== undefined ? { files } : {}),
  });
  if (baseline.size === 0 && !checks.hasBaseline) return { baseline, written: false };
  await storage.writeText(BASELINE_FILE, serializeBaseline(baseline));
  return { baseline, written: true };
}
