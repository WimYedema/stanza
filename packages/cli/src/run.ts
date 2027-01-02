import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { isSafeRelativePath, type GitBuildState } from '@stanza/core';
import { DOCUMENT_SUFFIX, type ProjectStorage, type SourceRevisions } from '@stanza/project';
import type { DrawerResult } from './mermaid-drawer.js';
import { nodeRemove, nodeStorage } from './node-storage.js';
import { cliVersion, docxVersion } from './versions.js';
import { usageError, USAGE } from './commands/common.js';
import { recordsCommand } from './commands/records.js';
import { reviewCommand, reviewSend } from './commands/review.js';
import { newDocumentCommand } from './commands/new-document.js';
import { bringInCommand, importCoverCommand } from './commands/bring-in.js';
import { diagrams } from './commands/diagrams.js';
import { formatCommand } from './commands/format.js';
import { migrateCommand } from './commands/migrate.js';
import { validateCommand } from './commands/validate.js';
import { hintsCommand } from './commands/hints.js';
import { buildCommand } from './commands/build.js';

export interface Io {
  readonly cwd: string;
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  /** The storage for a project directory; the Node filesystem unless a test replaces it. */
  readonly openStorage?: (root: string) => ProjectStorage;
  /** The source of new IDs; random unless a test replaces it. */
  readonly generateId?: () => string;
  /** The text of the standard input; read from the process unless a test replaces it. */
  readonly stdin?: () => Promise<string>;
  /** The bytes of a Word file; read from the filesystem unless a test replaces it. */
  readonly readBytes?: (path: string) => Promise<Uint8Array>;
  /** Where the documents of a project stand in Git; from `git` unless a test replaces it. */
  readonly revisions?: (root: string) => SourceRevisions;
  /** What Git says of the commit that is built (ADR 0153); from `git` unless a test replaces it. */
  readonly buildState?: (root: string) => () => Promise<GitBuildState | undefined>;
  /** The source of a document at a commit; from `git` unless a test replaces it. */
  readonly sourceAt?: (
    root: string,
  ) => (commit: string, path: string) => Promise<string | undefined>;
  /** What draws diagrams; Mermaid in an installed browser unless a test replaces it. */
  readonly openDrawer?: () => Promise<DrawerResult>;
  /** Removes a file of a project; from the filesystem unless a test replaces it. */
  readonly remove?: (root: string) => (path: string) => Promise<void>;
}

/** Runs the command line and returns the exit code. */
export async function run(argv: readonly string[], io: Io): Promise<number> {
  const usage = (message: string): number => usageError(io, message);

  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        out: { type: 'string' },
        date: { type: 'string' },
        protection: { type: 'string' },
        'doc-version': { type: 'string' },
        check: { type: 'boolean' },
        'assign-ids': { type: 'boolean' },
        'fix-stylesheet': { type: 'boolean' },
        'fix-references': { type: 'boolean' },
        file: { type: 'string', multiple: true },
        'max-diagnostics': { type: 'string' },
        'max-warnings': { type: 'string' },
        'update-baseline': { type: 'boolean' },
        new: { type: 'boolean' },
        force: { type: 'boolean' },
        name: { type: 'string' },
        type: { type: 'string' },
        filter: { type: 'string', multiple: true },
        sort: { type: 'string' },
        fields: { type: 'string' },
        json: { type: 'boolean' },
        into: { type: 'string' },
        'text-file': { type: 'string', multiple: true },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    });
  } catch (error) {
    return usage(error instanceof Error ? error.message : String(error));
  }
  const { values, positionals } = parsed;
  if (values.help === true) {
    io.stdout(USAGE);
    return 0;
  }
  if (values.version === true) {
    io.stdout(`stanza ${cliVersion()} (docx ${docxVersion()})\n`);
    return 0;
  }

  const [command, project = '.', ...extra] = positionals;
  if (
    command !== 'validate' &&
    command !== 'hints' &&
    command !== 'build' &&
    command !== 'format' &&
    command !== 'import' &&
    command !== 'adopt' &&
    command !== 'migrate' &&
    command !== 'diagrams' &&
    command !== 'review' &&
    command !== 'records' &&
    command !== 'new'
  ) {
    return usage(command === undefined ? 'no command given.' : `unknown command "${command}".`);
  }
  if (command === 'records') return recordsCommand(io, positionals.slice(1), values);
  if (
    values.filter !== undefined ||
    values.sort !== undefined ||
    values.fields !== undefined ||
    values.json === true ||
    values.into !== undefined ||
    values['text-file'] !== undefined
  ) {
    return usage(
      '--filter, --sort, --fields, --json, --into and --text-file apply to records only.',
    );
  }
  if (command === 'review') {
    // The words of before ADR 0211; they would otherwise read as the name of a file.
    const now = { push: 'send', pull: 'get' }[positionals[1] ?? ''];
    if (now !== undefined) {
      return usage(`review ${positionals[1] ?? ''} is now called review ${now}.`);
    }
  }
  const sending = command === 'review' && positionals[1] === 'send';
  if (!sending && (values.new === true || values.force === true)) {
    return usage('--new and --force apply to review send only.');
  }
  if (sending) return reviewSend(io, positionals.slice(2), values);
  if (command === 'new') return newDocumentCommand(io, positionals.slice(1), values);
  if (values.type !== undefined) return usage('--type applies to new document only.');
  if (command === 'review') return reviewCommand(io, positionals.slice(1), values);
  if (command === 'import' && positionals[1] === 'cover') {
    return importCoverCommand(io, positionals.slice(2), values);
  }
  if (values.name !== undefined) return usage('--name applies to import cover only.');
  if (command === 'import' || command === 'adopt') {
    if (
      values.out !== undefined ||
      values.protection !== undefined ||
      values.date !== undefined ||
      values['doc-version'] !== undefined ||
      values.check === true ||
      values.file !== undefined ||
      values['max-diagnostics'] !== undefined ||
      values['max-warnings'] !== undefined ||
      values['update-baseline'] === true ||
      values['assign-ids'] === true ||
      values['fix-stylesheet'] === true ||
      values['fix-references'] === true
    ) {
      return usage(`${command} takes no options.`);
    }
    return bringInCommand(io, command, positionals.slice(1));
  }
  if (extra.length > 0) return usage(`unexpected argument "${extra.join(' ')}".`);
  const files =
    values.file === undefined
      ? undefined
      : [...new Set(values.file.map((file) => file.replace(/\\/g, '/')))].sort();
  if (files !== undefined) {
    if (command !== 'validate' && command !== 'format' && command !== 'hints') {
      return usage('--file applies to validate, hints and format only.');
    }
    if (project.endsWith(DOCUMENT_SUFFIX)) return usage('--file needs a project directory.');
    if (files.some((file) => !isSafeRelativePath(file) || !file.endsWith(DOCUMENT_SUFFIX))) {
      return usage('--file must name a relative .k.md path inside the project, without "..".');
    }
  }
  const maxText = values['max-diagnostics'];
  const maxDiagnostics = maxText === undefined ? undefined : Number(maxText);
  if (maxText !== undefined) {
    if (command !== 'validate') return usage('--max-diagnostics applies to validate only.');
    if (!/^[1-9]\d*$/.test(maxText) || !Number.isSafeInteger(maxDiagnostics)) {
      return usage('--max-diagnostics must be a positive safe integer.');
    }
  }
  const maxWarningsText = values['max-warnings'];
  const maxWarnings = maxWarningsText === undefined ? undefined : Number(maxWarningsText);
  if (maxWarningsText !== undefined) {
    if (command !== 'validate') return usage('--max-warnings applies to validate only.');
    if (!/^(0|[1-9]\d*)$/.test(maxWarningsText) || !Number.isSafeInteger(maxWarnings)) {
      return usage('--max-warnings must be 0 or a positive safe integer.');
    }
  }
  const updatingBaseline = values['update-baseline'] === true;
  if (updatingBaseline && command !== 'validate') {
    return usage('--update-baseline applies to validate only.');
  }
  if (updatingBaseline && project.endsWith(DOCUMENT_SUFFIX)) {
    return usage('--update-baseline needs a project directory.');
  }
  if (
    command !== 'build' &&
    (values.out !== undefined ||
      values.date !== undefined ||
      values.protection !== undefined ||
      values['doc-version'] !== undefined)
  ) {
    return usage('--out, --date, --doc-version and --protection apply to build only.');
  }
  if (
    command !== 'format' &&
    command !== 'migrate' &&
    command !== 'diagrams' &&
    values.check === true
  ) {
    return usage('--check applies to format, migrate and diagrams only.');
  }
  const assignIds = values['assign-ids'] === true;
  if (command !== 'format' && assignIds) return usage('--assign-ids applies to format only.');
  if (assignIds && project.endsWith(DOCUMENT_SUFFIX)) {
    return usage('--assign-ids needs a project directory, to keep IDs unique across documents.');
  }
  const fixStylesheet = values['fix-stylesheet'] === true;
  const fixReferences = values['fix-references'] === true;
  if (fixReferences && (command !== 'format' || project.endsWith(DOCUMENT_SUFFIX))) {
    return usage('--fix-references needs format with a project directory.');
  }
  if (command !== 'format' && fixStylesheet) {
    return usage('--fix-stylesheet applies to format only.');
  }
  if (fixStylesheet && files !== undefined) {
    return usage(
      '--fix-stylesheet cannot be combined with --file; it changes the shared stylesheet.',
    );
  }
  if (fixStylesheet && project.endsWith(DOCUMENT_SUFFIX)) {
    return usage('--fix-stylesheet needs a project directory, as the stylesheet belongs to one.');
  }

  const open = io.openStorage ?? nodeStorage;

  if (command === 'format') {
    return formatCommand(io, project, open, {
      check: values.check === true,
      files,
      assignIds,
      fixStylesheet,
      fixReferences,
    });
  }

  const root = resolve(io.cwd, project);
  const storage = open(root);

  if (command === 'diagrams') {
    return diagrams(io, storage, (io.remove ?? nodeRemove)(root), values.check === true);
  }

  if (command === 'migrate') return migrateCommand(io, storage, root, values.check === true);

  if (command === 'validate') {
    return validateCommand(io, storage, { files, updatingBaseline, maxDiagnostics, maxWarnings });
  }
  if (command === 'hints') return hintsCommand(io, storage, files);

  return buildCommand(io, storage, root, values);
}
