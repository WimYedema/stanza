/**
 * `stanza import`, `stanza adopt` and `stanza import cover`: Word and Markdown files into a project,
 * and covers from Word templates (ADRs 0047, 0060, 0094).
 */
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import {
  hasErrors,
  adoptMarkdownDocument,
  importWordDocument,
  importCover,
  describeCoverImport,
  describeImport,
} from '@stanza/project';
import { nodeStorage } from '../node-storage.js';
import {
  isMarkdownFile,
  isWordFile,
  isWordTemplate,
  plural,
  usageError,
  formatDiagnostic,
} from './common.js';
import type { Io } from '../run.js';

/** `stanza import cover <file> [project] [--name <template>]` (ADR 0094). */
export async function importCoverCommand(
  io: Io,
  positionals: readonly string[],
  values: { readonly name?: string | undefined },
): Promise<number> {
  const usage = (message: string): number => usageError(io, message);
  const [file, folder = '.', ...more] = positionals;
  if (file === undefined || !isWordTemplate(file)) {
    return usage(
      'import cover needs a Word template, as in: stanza import cover report.dotx [project].',
    );
  }
  if (more.length > 0) return usage(`unexpected argument "${more.join(' ')}".`);
  let bytes: Uint8Array;
  try {
    bytes = await (io.readBytes ?? readFile)(resolve(io.cwd, file));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    io.stderr(`stanza: cannot read ${file}: ${reason}\n`);
    return 2;
  }
  const storage = (io.openStorage ?? nodeStorage)(resolve(io.cwd, folder));
  const imported = await importCover(storage, bytes, {
    fileName: basename(file, extname(file)),
    ...(values.name !== undefined ? { name: values.name } : {}),
  });
  if (!imported.ok) {
    const how = imported.nameTaken === true ? ' --name sets it.' : '';
    io.stderr(`stanza: ${imported.message}${how}\n`);
    return 2;
  }
  io.stdout(`Imported the cover of ${file} as the page template "${imported.template}".\n`);
  for (const line of describeCoverImport(imported)) io.stdout(`  ${line}\n`);
  return 0;
}

/** `stanza import <file.docx> [project]` and `stanza adopt <file.md> [project]` (ADRs 0047, 0060). */
export async function bringInCommand(
  io: Io,
  command: 'import' | 'adopt',
  args: readonly string[],
): Promise<number> {
  const usage = (message: string): number => usageError(io, message);
  const word = command === 'import';
  const [file, folder = '.', ...more] = args;
  if (file === undefined || !(word ? isWordFile : isMarkdownFile)(file)) {
    return usage(
      word
        ? 'import needs a Word file, as in: stanza import report.docx [project].'
        : 'adopt needs a Markdown file, as in: stanza adopt notes.md [project].',
    );
  }
  if (more.length > 0) return usage(`unexpected argument "${more.join(' ')}".`);
  let bytes: Uint8Array;
  try {
    bytes = await (io.readBytes ?? readFile)(resolve(io.cwd, file));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    io.stderr(`stanza: cannot read ${file}: ${reason}\n`);
    return 2;
  }
  const storage = (io.openStorage ?? nodeStorage)(resolve(io.cwd, folder));
  const options = { name: basename(file, extname(file)), randomBytes: () => randomBytes(10) };
  const brought = word
    ? await importWordDocument(storage, bytes, options)
    : await adoptMarkdownDocument(storage, new TextDecoder().decode(bytes), options);
  if (!brought.ok) {
    io.stderr(`stanza: ${brought.message}\n`);
    return 2;
  }
  const ids = plural(brought.assigned, 'ID');
  io.stdout(`${word ? 'Imported' : 'Adopted'} ${file} as ${brought.document} (${ids} assigned).\n`);
  for (const line of describeImport(brought.report)) io.stdout(`  ${line}\n`);
  io.stdout(brought.diagnostics.map(formatDiagnostic).join(''));
  return hasErrors(brought.diagnostics) ? 1 : 0;
}
