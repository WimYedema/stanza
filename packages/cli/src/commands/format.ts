/**
 * `stanza format` (ADRs 0015, 0020, 0074): documents in canonical form, IDs assigned, fixes applied.
 */
import { randomBytes } from 'node:crypto';
import { basename, dirname, resolve } from 'node:path';
import { nodeIdFromRandomBytes } from '@stanza/core';
import {
  DOCUMENT_SUFFIX,
  formatDocuments,
  formatProject,
  hasErrors,
  useTokensInStylesheet,
  type ProjectStorage,
} from '@stanza/project';
import { plural, formatDiagnostic } from './common.js';
import type { Io } from '../run.js';

/** What `stanza format` was asked to do, its options checked. */
interface FormatChoices {
  readonly check: boolean;
  readonly files: readonly string[] | undefined;
  readonly assignIds: boolean;
  readonly fixStylesheet: boolean;
  readonly fixReferences: boolean;
}

/** `stanza format [project or document]` (ADRs 0015, 0020): writes documents in canonical form. */
export async function formatCommand(
  io: Io,
  project: string,
  open: (root: string) => ProjectStorage,
  choices: FormatChoices,
): Promise<number> {
  const target = resolve(io.cwd, project);
  const options = {
    check: choices.check,
    ...(choices.files === undefined ? {} : { files: choices.files }),
    ...(choices.fixReferences ? { fixReferences: true } : {}),
    ...(choices.assignIds
      ? { generateId: io.generateId ?? ((): string => nodeIdFromRandomBytes(randomBytes(10))) }
      : {}),
  };
  const stylesheet = choices.fixStylesheet
    ? await useTokensInStylesheet(open(target), { check: options.check })
    : undefined;
  const result = project.endsWith(DOCUMENT_SUFFIX)
    ? await formatDocuments(open(dirname(target)), [basename(target)], options)
    : await formatProject(open(target), options);
  const word = options.check ? 'not canonical' : 'reformatted';
  const count = (status: string): number => result.files.filter((f) => f.status === status).length;
  if (stylesheet?.status === 'changed') {
    const moved = `${plural(stylesheet.moved, 'value')} to tokens, ${plural(stylesheet.added, 'token')} added`;
    io.stdout(`${word} ${stylesheet.path ?? ''} (${moved})\n`);
  }
  // A project of a newer Stanza stops both, and is said once (ADR 0209).
  const said = new Set(result.diagnostics.map(formatDiagnostic));
  const problems = (stylesheet?.diagnostics ?? []).map(formatDiagnostic);
  io.stdout(problems.filter((line) => !said.has(line)).join(''));
  for (const file of result.files) {
    if (file.status !== 'changed') continue;
    // With --check, an owned data file that is not in normal form is a diagnostic below.
    if (file.dataFile === true && options.check) continue;
    const added = [
      ...(file.assigned === 0 ? [] : [plural(file.assigned, 'ID')]),
      ...(file.keys === 0 ? [] : [plural(file.keys, 'record key')]),
    ];
    const ids =
      added.length === 0
        ? ''
        : ` (${added.join(' and ')} ${options.check ? 'missing' : 'assigned'})`;
    io.stdout(`${word} ${file.path}${ids}\n`);
  }
  io.stdout(result.diagnostics.map(formatDiagnostic).join(''));
  const total = result.files.reduce((sum, file) => sum + file.assigned, 0);
  const keys = result.files.reduce((sum, file) => sum + file.keys, 0);
  const ids = choices.assignIds
    ? `, ${plural(total, 'ID')}${keys === 0 ? '' : ` and ${plural(keys, 'record key')}`} ${options.check ? 'missing' : 'assigned'}`
    : '';
  const dataFiles = result.files.filter((file) => file.dataFile === true).length;
  const checked =
    dataFiles === 0
      ? plural(result.files.length, 'document')
      : `${plural(result.files.length - dataFiles, 'document')} and ${plural(dataFiles, 'data file')}`;
  io.stdout(
    `Checked ${checked}: ${String(count('changed'))} ${word}, ${String(count('refused'))} refused${ids}.\n`,
  );
  if (
    result.diagnostics.some((d) => d.code === 'file-unreadable') ||
    stylesheet?.diagnostics.some((d) => d.code === 'file-unreadable') === true
  ) {
    return 2;
  }
  return count('refused') > 0 ||
    hasErrors(result.diagnostics) ||
    stylesheet?.status === 'refused' ||
    (options.check && (count('changed') > 0 || stylesheet?.status === 'changed'))
    ? 1
    : 0;
}
