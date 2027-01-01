/**
 * `stanza validate` (ADRs 0014, 0110): the checks of a project, with its baseline.
 */
import { BASELINE_FILE } from '@stanza/core';
import {
  DOCUMENT_SUFFIX,
  applyProjectChecks,
  loadProject,
  updateBaseline,
  type ProjectStorage,
} from '@stanza/project';
import { exitCode, plural, summary, formatDiagnostic } from './common.js';
import type { Io } from '../run.js';

/** What `stanza validate` was asked to do, its options checked. */
interface ValidateChoices {
  readonly files: readonly string[] | undefined;
  readonly updatingBaseline: boolean;
  readonly maxDiagnostics: number | undefined;
  readonly maxWarnings: number | undefined;
}

/** `stanza validate [project]` (ADRs 0014, 0110): checks a project and reports what it finds. */
export async function validateCommand(
  io: Io,
  storage: ProjectStorage,
  choices: ValidateChoices,
): Promise<number> {
  const loaded = await loadProject(storage);
  const { files, updatingBaseline, maxDiagnostics, maxWarnings } = choices;
  const selected = files === undefined ? undefined : new Set(files);
  let checks = loaded.checks;
  let baselineNote = '';
  if (updatingBaseline) {
    if (loaded.settings === undefined || loaded.stylesheet === undefined) {
      io.stdout(loaded.diagnostics.map(formatDiagnostic).join(''));
      io.stdout('The baseline was not updated: the project must load first.\n');
      return Math.max(exitCode(loaded.diagnostics), 1);
    }
    const updated = await updateBaseline(storage, loaded.checks, selected);
    checks = {
      ...checks,
      options: { ...checks.options, baseline: updated.baseline },
      baselineProblems: [],
      hasBaseline: checks.hasBaseline || updated.written,
    };
    const entries = [...updated.baseline.values()].reduce((sum, codes) => sum + codes.size, 0);
    baselineNote = updated.written
      ? `Wrote ${BASELINE_FILE} with ${String(entries)} ${entries === 1 ? 'entry' : 'entries'}.\n`
      : 'Nothing to accept; no baseline was written.\n';
  }
  const applied = applyProjectChecks(checks, selected);
  const diagnostics = applied.shown.filter(
    (d) =>
      selected === undefined ||
      selected.has(d.file) ||
      !d.file.endsWith(DOCUMENT_SUFFIX) ||
      d.code === 'duplicate-id' ||
      d.code === 'file-unreadable',
  );
  if (selected !== undefined && loaded.settings !== undefined && loaded.stylesheet !== undefined) {
    for (const file of selected) {
      if (
        !loaded.documents.some((entry) => entry.path === file) &&
        !diagnostics.some((d) => d.file === file && d.code === 'file-unreadable')
      ) {
        diagnostics.push({
          file,
          severity: 'error',
          code: 'invalid-selection',
          message: 'Select an existing .stanza.md document inside this project.',
        });
      }
    }
  }
  io.stdout(diagnostics.slice(0, maxDiagnostics).map(formatDiagnostic).join(''));
  if (maxDiagnostics !== undefined && diagnostics.length > maxDiagnostics) {
    io.stdout(
      `${String(diagnostics.length - maxDiagnostics)} diagnostics omitted; increase --max-diagnostics to see more.\n`,
    );
  }
  const count =
    selected === undefined
      ? loaded.documents.length
      : loaded.documents.filter((entry) => selected.has(entry.path)).length;
  if (selected !== undefined) {
    io.stdout(
      'Selected-file validation with project-wide ID/reference context (not a full-project check).\n',
    );
  }
  io.stdout(baselineNote);
  io.stdout(summary(count, diagnostics, applied));
  const warnings = diagnostics.filter((d) => d.severity === 'warning').length;
  if (maxWarnings !== undefined && warnings > maxWarnings) {
    io.stdout(`More than ${plural(maxWarnings, 'warning')} (--max-warnings).\n`);
    return Math.max(exitCode(diagnostics), 1);
  }
  return exitCode(diagnostics);
}
