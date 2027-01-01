/**
 * `stanza build` (ADR 0014): the DOCX of each document of a project.
 */
import { isSafeRelativePath } from '@stanza/core';
import { DEFAULT_BUILD_DATE, buildProject, type ProjectStorage } from '@stanza/project';
import { gitBuildState, gitRevisions } from '../git-revisions.js';
import { cliVersion, docxVersion } from '../versions.js';
import { exitCode, parseDate, plural, summary, usageError, formatDiagnostic } from './common.js';
import type { Io } from '../run.js';

/** `stanza build [project]` (ADR 0014): writes the DOCX of each document into the output folder. */
export async function buildCommand(
  io: Io,
  storage: ProjectStorage,
  root: string,
  values: {
    readonly date?: string;
    readonly out?: string;
    readonly protection?: string;
    readonly 'doc-version'?: string;
  },
): Promise<number> {
  const usage = (message: string): number => usageError(io, message);
  const timestamp = values.date === undefined ? DEFAULT_BUILD_DATE : parseDate(values.date);
  if (timestamp === undefined) {
    return usage('--date must be YYYY-MM-DD, or with a time and zone, in 1980 to 2099.');
  }
  const outDir = (values.out ?? 'build').replace(/\/+$/, '');
  if (!isSafeRelativePath(outDir)) {
    return usage('--out must be a relative path with "/" separators and no "..".');
  }
  const version = values['doc-version']?.trim();
  if (version === '') return usage('--doc-version needs a version, such as 1.2.');
  const protection = values.protection;
  if (protection !== undefined && protection !== 'comments' && protection !== 'none') {
    return usage('--protection must be comments or none.');
  }
  const result = await buildProject(storage, {
    outDir,
    timestamp,
    ...(protection !== undefined ? { protection } : {}),
    revisions: (io.revisions ?? gitRevisions)(root),
    // The version and the date of the tokens (ADR 0153): the options, else Git, never the clock.
    information: {
      ...(version !== undefined ? { version } : {}),
      ...(values.date !== undefined ? { date: timestamp.toISOString().slice(0, 10) } : {}),
      git: io.buildState?.(root) ?? gitBuildState(root, undefined, outDir),
    },
  });
  io.stdout(result.diagnostics.map(formatDiagnostic).join(''));
  io.stdout(summary(result.documents, result.diagnostics, result));
  const code = exitCode(result.diagnostics);
  const failed = result.diagnostics.filter((d) => d.code === 'output-not-written').length;
  if (result.written.length > 0) {
    io.stdout(`Wrote ${plural(result.written.length, 'file')} to ${outDir}/.\n`);
    io.stdout(`stanza ${cliVersion()}, docx ${docxVersion()}, date ${timestamp.toISOString()}.\n`);
  }
  if (failed > 0) {
    io.stdout(`${plural(failed, 'file')} could not be written; the others were.\n`);
  } else if (result.written.length === 0 && code !== 0) {
    io.stdout('Nothing was written.\n');
  }
  return code;
}
