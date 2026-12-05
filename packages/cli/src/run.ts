import { randomBytes } from 'node:crypto';
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { BASELINE_FILE, isSafeRelativePath, nodeIdFromRandomBytes } from '@stanza/core';
import {
  DEFAULT_BUILD_DATE,
  DOCUMENT_SUFFIX,
  buildProject,
  drawDiagrams,
  formatDocuments,
  formatProject,
  hasErrors,
  addDocument,
  adoptMarkdownDocument,
  applyMigration,
  applyProjectChecks,
  importWordDocument,
  importCover,
  describeCoverImport,
  inspectReviewFile,
  newPushFileName,
  pullReview,
  pushFileName,
  pushReview,
  removedCommentsNote,
  describeImport,
  loadProject,
  planDiagrams,
  planMigration,
  updateBaseline,
  useTokensInStylesheet,
  type DiagramDrawer,
  type DrawResult,
  type PlannedDiagram,
  type ProjectDiagnostic,
  type ProjectStorage,
  type ReviewComment,
  type ReviewInspection,
  type SourceRevisions,
} from '@stanza/project';
import { gitRevisions, gitSource } from './git-revisions.js';
import { openMermaidDrawer, type DrawerResult } from './mermaid-drawer.js';
import { nodeRemove, nodeStorage } from './node-storage.js';
import { cliVersion, docxVersion } from './versions.js';

export interface Io {
  readonly cwd: string;
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  /** The storage for a project directory; the Node filesystem unless a test replaces it. */
  readonly openStorage?: (root: string) => ProjectStorage;
  /** The source of new IDs; random unless a test replaces it. */
  readonly generateId?: () => string;
  /** The bytes of a Word file; read from the filesystem unless a test replaces it. */
  readonly readBytes?: (path: string) => Promise<Uint8Array>;
  /** Where the documents of a project stand in Git; from `git` unless a test replaces it. */
  readonly revisions?: (root: string) => SourceRevisions;
  /** The source of a document at a commit; from `git` unless a test replaces it. */
  readonly sourceAt?: (
    root: string,
  ) => (commit: string, path: string) => Promise<string | undefined>;
  /** What draws diagrams; Mermaid in an installed browser unless a test replaces it. */
  readonly openDrawer?: () => Promise<DrawerResult>;
  /** Removes a file of a project; from the filesystem unless a test replaces it. */
  readonly remove?: (root: string) => (path: string) => Promise<void>;
}

const USAGE = `Usage: stanza <command> [project] [options]

Commands:
  validate [project]   Check the project and report problems.
  build [project]      Check the project and write one DOCX file per document.
  format [path]        Rewrite documents in canonical form. The path is a project, or a
                       single ${DOCUMENT_SUFFIX} file. A document that holds something the
                       model cannot keep is reported and left as it is.
  import <file.docx> [project]
                       Add the content of a Word document to the project as a new
                       ${DOCUMENT_SUFFIX} document in documents/, named after the file, with IDs
                       given. An existing document is never replaced: a taken name gets a
                       number. What could not be carried over is listed.
  import cover <file.dotx|docx> [project] [--name <template>]
                       Add the cover of a Word template to the stylesheet as a new page
                       template (by default named after the file), with the styles, color and
                       font tokens it needs and its pictures in assets/<template>/. The first
                       page becomes a cover grid whose row heights are estimates, and text in
                       [square brackets] becomes metadata fields. Nothing is replaced.
  adopt <file.md> [project]
                       Add an ordinary Markdown file to the project as a new ${DOCUMENT_SUFFIX}
                       document, in the same way as import. The original is not changed. What
                       the dialect cannot hold is listed.
  new document <title> [project] [--type <type>]
                       Add a document to the project in documents/, named after its title,
                       and add it to the list of documents. With --type, it is a document of
                       that type: it gets the next number, the sections the type requires as
                       headings, and the file name the type gives. Nothing is replaced.
  review inspect <file.docx> [project]
                       Read the comments of a reviewed DOCX that the project exported, and
                       list each one by document and heading, through the bookmarks of the
                       block IDs. Comments that cannot be placed and blocks without a bookmark
                       are reported. Nothing is changed.
  review pull <file.docx> [project]
                       Write the comments of a reviewed DOCX into a new review document in
                       reviews/: one heading per thread, linked to its block, with replies,
                       status and reactions. Changes to the text found in the file are listed,
                       never applied. The reviewed document and earlier reviews do not change.
  review push <document> <destination> [project]
                       Build one document and write it for review to a folder, as
                       <name>.docx, or to a .docx file, outside the project. A file that is
                       there is replaced, unless it was saved in Word since it was pushed and
                       that version was not pulled, or it is of another document.
  diagrams [project]   Draw every Mermaid diagram whose stored picture is missing or out of
                       date, with Microsoft Edge or Google Chrome as installed (or the
                       browser in STANZA_BROWSER), and store it in assets/diagrams/ as SVG
                       and PNG. Pictures that no diagram uses are removed. Nothing is
                       fetched; without a browser nothing changes.
  migrate [project]    Turn a project from before Phrase was renamed to Stanza into a Stanza
                       project: phrase.yaml becomes stanza.yaml, *.phrase.md becomes
                       *.stanza.md, and the markup in them uses the new names. IDs do not
                       change. Nothing is written when a new name is taken.

Options for build:
  --out <dir>          Output directory, relative to the project (default: build).
  --date <date>        The date written into the files, as YYYY-MM-DD or with a time and
                       zone. The default is 1980-01-01, so that output is always the same.
  --protection <kind>  comments (reviewers can only comment) or none (Word for the web can
                       comment), in place of review-protection in the project file.

Options for review push:
  --new                Write a new file beside the one that is there, named with the day,
                       instead of replacing it.
  --force              Replace the file that is there, whatever it holds.
  --date, --protection As for build.

Options for format, migrate and diagrams:
  --check              Write nothing; list the documents that are not canonical, the files
                       that migrate would change, or the diagrams to draw. Needs no browser.

Options for format:
  --assign-ids         Also give every heading and table without an ID a new one, unique in
                       the project. With --check, a missing ID counts as not canonical.
                       Needs a project, not a single file.
  --fix-stylesheet     Also move the hex colors and font lists in the styles of the stylesheet
                       into tokens (errors raw-color and raw-font), with a token named after
                       each value that has none. Comments and layout stay. With --check, the
                       stylesheet is listed and not changed. Needs a project.
  --fix-references     Explicitly update stale reference filename hints by immutable ID.
                       Needs a project; respects --file and --check.

Options for validate and format:
  --file <path>        Select a .stanza.md file relative to the project; repeat for more files.
                       Needs a project directory. Validation keeps project-wide ID/reference
                       context; formatting writes only selected files.

Options for validate:
  --max-diagnostics <N>
                       Print at most N diagnostics (positive integer); still check everything
                       in scope, report total counts and return the full exit status.
  --max-warnings <N>   Exit with 1 when more than N warnings remain (0 or more), for a CI
                       that wants warnings to stop growing.
  --update-baseline    Write stanza-baseline.yaml: it accepts every diagnostic of a check
                       found now, and nothing else. Entries with a reason are kept while
                       they match. With --file, the entries of other files are kept.

Other options:
  -h, --help           Show this help.
  -v, --version        Show the versions of stanza and of the DOCX library.

The project is a directory with a stanza.yaml file; the default is the current directory.
The levels of checks are set under checks: in stanza.yaml (error, warning, info or off).
Diagnostics in stanza-baseline.yaml, or suppressed on a block with suppress="code: reason",
are not shown and do not stop a build; the summary counts them.
Exit codes: 0 no errors, 1 errors in the project (or, with --check, documents that are not
canonical, a project to migrate or diagrams to draw; or diagrams Mermaid could not draw), 2
wrong usage, a file that cannot be read, or no browser to draw diagrams with.
`;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;

/** A date or a date with a time and zone, within the years the zip format can hold. */
function parseDate(text: string): Date | undefined {
  if (!DATE_PATTERN.test(text)) return undefined;
  const date = new Date(text);
  const year = date.getUTCFullYear();
  return Number.isNaN(date.getTime()) || year < 1980 || year > 2099 ? undefined : date;
}

const isWordFile = (file: string): boolean => extname(file).toLowerCase() === '.docx';
const isWordTemplate = (file: string): boolean => /^\.(docx|dotx|docm|dotm)$/i.test(extname(file));
const isMarkdownFile = (file: string): boolean => /^\.(md|markdown)$/i.test(extname(file));

const plural = (count: number, word: string): string =>
  `${String(count)} ${word}${count === 1 ? '' : 's'}`;

function formatDiagnostic(d: ProjectDiagnostic): string {
  const where = d.line === undefined ? d.file : `${d.file}:${String(d.line)}`;
  const path = d.path === undefined ? '' : ` [${d.path}]`;
  const fix =
    d.fix?.kind === 'declare-variant'
      ? ` Suggestion: declare the "${d.fix.mark}" variant on style "${d.fix.style}" if intended.`
      : d.fix?.kind === 'reference-path'
        ? ` Suggestion: replace "${d.fix.href}" with "${d.fix.replacement}", or run "stanza format --fix-references".`
        : d.fix?.kind === 'use-tokens'
          ? ' Suggestion: run "stanza format --fix-stylesheet".'
          : d.fix?.kind === 'document-list'
            ? ` Suggestion: ${d.fix.action === 'append' ? 'add' : 'remove'} "${d.fix.document}" ${d.fix.action === 'append' ? 'to' : 'from'} the documents list in stanza.yaml.`
            : '';
  return `${where}: ${d.severity} ${d.code}: ${d.message}${path}${fix}\n`;
}

function summary(
  documents: number,
  diagnostics: readonly ProjectDiagnostic[],
  checks: { readonly accepted: number; readonly suppressed: number; readonly stale: number },
): string {
  const errors = diagnostics.filter((d) => d.severity === 'error').length;
  const warnings = diagnostics.filter((d) => d.severity === 'warning').length;
  const infos = diagnostics.filter((d) => d.severity === 'info').length;
  const others = [
    ...(infos > 0 ? [`${String(infos)} information`] : []),
    ...(checks.accepted > 0 ? [`${String(checks.accepted)} accepted by the baseline`] : []),
    ...(checks.suppressed > 0 ? [`${String(checks.suppressed)} suppressed`] : []),
    ...(checks.stale > 0
      ? [`${String(checks.stale)} stale baseline ${checks.stale === 1 ? 'entry' : 'entries'}`]
      : []),
  ];
  const more = others.length === 0 ? '' : `; ${others.join(', ')}`;
  const hint = diagnostics.some((d) => d.code === 'raw-color' || d.code === 'raw-font')
    ? 'Run "stanza format --fix-stylesheet" to move those colors and fonts into tokens.\n'
    : '';
  return `${hint}Checked ${plural(documents, 'document')}: ${plural(errors, 'error')}, ${plural(warnings, 'warning')}${more}.\n`;
}

function exitCode(diagnostics: readonly ProjectDiagnostic[]): number {
  if (diagnostics.some((d) => d.code === 'file-unreadable')) return 2;
  return hasErrors(diagnostics) ? 1 : 0;
}

/** The time of a comment, to the minute, in UTC when the file says so (ADR 0084, "Times"). */
const timeOf = (c: ReviewComment): string => {
  if (c.date === undefined) return '';
  const minute = c.date.replace('T', ' ').slice(0, 16);
  return c.dateIsUtc ? `, ${minute} UTC` : `, ${minute} (time zone unknown)`;
};

const REACTIONS: Readonly<Record<number, string>> = { 1: 'thumbs up' };

/** The quoted text of a comment, on one line and cut short. */
const quoteOf = (c: ReviewComment): string => {
  const text = c.quote.replace(/\s+/g, ' ').trim();
  if (text === '') return '';
  return ` at "${text.length > 60 ? `${text.slice(0, 57)}...` : text}"`;
};

/** A comment as one line, with its replies on lines of their own below it. */
const commentLines = (c: ReviewComment, replies: readonly ReviewComment[]): string => {
  const line = (comment: ReviewComment, indent: string, extra: string): string => {
    const reactions = comment.reactions.map(
      (r) => `${REACTIONS[r.type] ?? `reaction ${String(r.type)}`} (${r.name || 'Unknown'})`,
    );
    const reacted = reactions.length === 0 ? '' : ` [${reactions.join(', ')}]`;
    const text = comment.text.replace(/\n/g, ' / ');
    return `${indent}${comment.author || 'Unknown'}${timeOf(comment)}: ${text}${extra}${reacted}\n`;
  };
  const also = c.blocks.slice(1).map((id) => `#${id}`);
  const covers = also.length === 0 ? '' : ` (also covers ${also.join(', ')})`;
  const status = c.resolved ? ' [resolved]' : '';
  return (
    line(c, '    ', `${quoteOf(c)}${covers}${status}`) +
    replies.map((reply) => line(reply, '      reply: ', '')).join('')
  );
};

/**
 * The comments with their replies, in order of time. A reply whose comment is not in the list
 * stands on its own.
 */
function threads<T extends ReviewComment>(comments: readonly T[]): [T, T[]][] {
  const known = new Set(comments.flatMap((c) => (c.durableId === undefined ? [] : [c.durableId])));
  const replies = new Map<string, T[]>();
  const tops: T[] = [];
  for (const comment of comments) {
    if (comment.replyTo !== undefined && known.has(comment.replyTo)) {
      replies.set(comment.replyTo, [...(replies.get(comment.replyTo) ?? []), comment]);
    } else {
      tops.push(comment);
    }
  }
  const byTime = (a: T, b: T): number => (a.date ?? '').localeCompare(b.date ?? '');
  return tops.map((top): [T, T[]] => [
    top,
    [...(replies.get(top.durableId ?? '') ?? [])].sort(byTime),
  ]);
}

const idList = (ids: readonly string[]): string =>
  ids
    .slice(0, 10)
    .map((id) => `#${id}`)
    .join(', ') + (ids.length > 10 ? ', ...' : '');

/** Prints the comments of a review by document and heading (ADR 0084). */
function reportReview(io: Io, file: string, inspection: ReviewInspection): number {
  const { placed, unplaced, missing, unknown, bookmarks, stamp, lost, added } = inspection;
  const total = placed.length + unplaced.length;
  const built = inspection.document === undefined ? '' : `, built from ${inspection.document}`;
  const dirty = stamp?.dirty === true ? ' with uncommitted changes' : '';
  const commit = stamp?.commit === undefined ? '' : ` at ${stamp.commit.slice(0, 7)}${dirty}`;
  const saved =
    inspection.savedAt === undefined
      ? ''
      : `, saved ${inspection.savedAt.replace('T', ' ').slice(0, 16)} UTC`;
  io.stdout(
    `${file}: ${plural(bookmarks, 'bookmark')}, ${plural(total, 'comment')}${built}${commit}${saved}.\n`,
  );
  if (inspection.sourceChanged === true) {
    io.stdout(`${inspection.document ?? 'The document'} has changed since the file was built.\n`);
  }
  let section: string | undefined;
  for (const [comment, replies] of threads(placed)) {
    const { document, heading, headingId } = comment.location;
    const key = `${document}#${headingId ?? ''}`;
    if (key !== section) {
      section = key;
      const title = heading === undefined ? '(before the first heading)' : heading;
      io.stdout(`${document}: ${title}${headingId === undefined ? '' : ` (#${headingId})`}\n`);
    }
    io.stdout(commentLines(comment, replies));
  }
  if (unplaced.length > 0) {
    io.stdout(
      `Not placed: ${plural(unplaced.length, 'comment')} without a block of the project.\n`,
    );
    for (const [comment, replies] of threads(unplaced)) io.stdout(commentLines(comment, replies));
  }
  if (bookmarks === 0) {
    io.stdout(
      'The file has no Stanza bookmarks: it was not exported by Stanza, or the review removed them.\n',
    );
  }
  if (unknown.length > 0) {
    io.stdout(
      `${plural(unknown.length, 'bookmark')} of the file name blocks the project no longer has.\n`,
    );
  }
  if (lost !== undefined && added !== undefined) {
    // The source in the file tells a lost bookmark from a block added since (ADR 0084).
    if (lost.length > 0) {
      const were = lost.length === 1 ? 'was' : 'were';
      io.stdout(
        `${plural(lost.length, 'bookmark')} of the reviewed version ${were} lost in review: ${idList(lost)}\n`,
      );
    }
    if (added.length > 0) {
      const were = added.length === 1 ? 'was' : 'were';
      io.stdout(
        `${plural(added.length, 'block')} with an ID ${were} added since the build: ${idList(added)}\n`,
      );
    }
  } else if (missing.length > 0) {
    const have = missing.length === 1 ? 'has' : 'have';
    io.stdout(
      `${plural(missing.length, 'block')} of ${inspection.document ?? ''} with an ID ${have} no bookmark in the file (added since the build, or lost in review): ${idList(missing)}\n`,
    );
  }
  return unplaced.length > 0 || bookmarks === 0 ? 1 : 0;
}

const PUSH_OPTIONS = ['new', 'force', 'date', 'protection'];

/** The day of the clock, for the name of a new file. */
const today = (): string => {
  const now = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
};

const isDirectory = async (path: string): Promise<boolean> => {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
};

/**
 * `stanza review push <document> <destination> [project]` (ADR 0088): builds one document and
 * writes it to a folder or a `.docx` outside the project, replacing a file that is there unless it
 * was saved in Word and not pulled.
 */
async function reviewPush(
  io: Io,
  args: readonly string[],
  values: Readonly<Record<string, unknown>>,
): Promise<number> {
  const usage = (message: string): number => {
    io.stderr(`stanza: ${message}\n\n${USAGE}`);
    return 2;
  };
  const [documentArg, destination, folder = '.', ...more] = args;
  if (
    documentArg === undefined ||
    !documentArg.endsWith(DOCUMENT_SUFFIX) ||
    destination === undefined
  ) {
    return usage(
      `review push needs a document and a destination, as in: stanza review push documents/plan${DOCUMENT_SUFFIX} ../Review [project].`,
    );
  }
  if (more.length > 0) return usage(`unexpected argument "${more.join(' ')}".`);
  const others = Object.keys(values).filter((key) => !PUSH_OPTIONS.includes(key));
  if (others.length > 0)
    return usage('review push takes only --new, --force, --date and --protection.');
  const fresh = values['new'] === true;
  const force = values['force'] === true;
  if (fresh && force) return usage('--new writes a new file, so --force has nothing to replace.');
  const dateText = values['date'];
  const timestamp = typeof dateText === 'string' ? parseDate(dateText) : DEFAULT_BUILD_DATE;
  if (timestamp === undefined) {
    return usage('--date must be YYYY-MM-DD, or with a time and zone, in 1980 to 2099.');
  }
  const protection = values['protection'];
  if (protection !== undefined && protection !== 'comments' && protection !== 'none') {
    return usage('--protection must be comments or none.');
  }

  const root = resolve(io.cwd, folder);
  const documentPath = relative(root, resolve(io.cwd, documentArg)).split(sep).join('/');
  if (documentPath.startsWith('../') || isAbsolute(documentPath)) {
    return usage(`${documentArg} is not in the project ${folder}.`);
  }
  const target = resolve(io.cwd, destination);
  const toFolder = await isDirectory(target);
  if (!toFolder && !isWordFile(destination)) {
    return usage(`the destination ${destination} must be a folder that exists, or a .docx file.`);
  }
  if (!toFolder && fresh)
    return usage('--new needs a folder as the destination, to name the file in.');
  if (!toFolder && !(await isDirectory(dirname(target)))) {
    io.stderr(`stanza: the folder of ${destination} does not exist.\n`);
    return 2;
  }
  let file = target;
  if (toFolder) {
    const names = new Set(await readdir(target));
    file = join(
      target,
      fresh
        ? newPushFileName(documentPath, today(), (name) => names.has(name))
        : pushFileName(documentPath),
    );
  }
  // Relative to where the command runs, unless the file is outside it.
  const near = relative(io.cwd, file);
  const shown = (near.startsWith('..') || isAbsolute(near) ? file : near).split(sep).join('/');

  const storage = (io.openStorage ?? nodeStorage)(root);
  const loaded = await loadProject(storage);
  if (loaded.settings === undefined || loaded.stylesheet === undefined) {
    io.stdout(loaded.diagnostics.map(formatDiagnostic).join(''));
    io.stdout('The project cannot be read, so nothing was pushed.\n');
    return exitCode(loaded.diagnostics);
  }
  let existing: Uint8Array | undefined;
  try {
    existing = await (io.readBytes ?? readFile)(file);
  } catch {
    existing = undefined;
  }
  const result = await pushReview(
    storage,
    loaded,
    documentPath,
    existing === undefined ? undefined : { name: shown, bytes: existing },
    {
      timestamp,
      ...(protection !== undefined ? { protection } : {}),
      revisions: (io.revisions ?? gitRevisions)(root),
      ...(force ? { force } : {}),
    },
  );
  io.stdout(result.diagnostics.map(formatDiagnostic).join(''));
  if (!result.ok) {
    io.stderr(`stanza: ${result.message}\n`);
    return result.reason === 'blocked' || result.reason === 'errors' ? 1 : 2;
  }
  try {
    await writeFile(file, result.bytes);
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    const reason =
      code === 'EBUSY' || code === 'EPERM'
        ? 'it is open in Word or another program. Close it and push again.'
        : error instanceof Error
          ? error.message
          : String(error);
    io.stderr(`stanza: ${shown} was not written: ${reason}\n`);
    return 2;
  }
  io.stdout(`${result.replaces ? 'Replaced' : 'Wrote'} ${shown}, built from ${documentPath}.\n`);
  // Nothing of the review goes into the new file (ADR 0088), which surprises when it is not said.
  const note = removedCommentsNote(shown, result.removes);
  if (note !== undefined) io.stdout(`  ${note}\n`);
  return 0;
}

/** `stanza import cover <file> [project] [--name <template>]` (ADR 0094). */
/** `stanza new document <title> [project] [--type <type>]` (ADRs 0044, 0109). */
async function newDocumentCommand(
  io: Io,
  positionals: readonly string[],
  values: Readonly<Record<string, unknown>>,
): Promise<number> {
  const usage = (message: string): number => {
    io.stderr(`stanza: ${message}\n\n${USAGE}`);
    return 2;
  };
  const [what, title, folder = '.', ...more] = positionals;
  if (what !== 'document' || title === undefined || title.trim() === '') {
    return usage('new needs document and a title, as in: stanza new document "A title" [project].');
  }
  if (more.length > 0) return usage(`unexpected argument "${more.join(' ')}".`);
  const other = Object.keys(values).filter((key) => key !== 'type');
  if (other.length > 0) return usage('new document takes --type only.');
  const type = typeof values['type'] === 'string' ? values['type'] : undefined;
  const storage = (io.openStorage ?? nodeStorage)(resolve(io.cwd, folder));
  const added = await addDocument(storage, {
    title,
    randomBytes: () => randomBytes(10),
    ...(type !== undefined ? { type } : {}),
  });
  if (!added.ok) {
    io.stdout(
      added.reason === 'exists'
        ? `Nothing was written: ${added.existing} exists already. Choose another title.\n`
        : added.reason === 'unknown-type'
          ? `Nothing was written: "${type ?? ''}" is no document type of the project${added.types.length === 0 ? ', which has none' : `; it has ${added.types.join(', ')}`}.\n`
          : added.reason === 'project'
            ? 'Nothing was written: the project cannot be read; run "stanza validate" to see why.\n'
            : 'Nothing was written: a title is needed.\n',
    );
    return 1;
  }
  io.stdout(`Wrote ${added.document}${added.key !== undefined ? `, number ${added.key}` : ''}.\n`);
  return 0;
}

async function importCoverCommand(
  io: Io,
  positionals: readonly string[],
  values: { readonly name?: string | undefined },
): Promise<number> {
  const usage = (message: string): number => {
    io.stderr(`stanza: ${message}\n\n${USAGE}`);
    return 2;
  };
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
    io.stderr(`stanza: ${imported.message}\n`);
    return 2;
  }
  io.stdout(`Imported the cover of ${file} as the page template "${imported.template}".\n`);
  for (const line of describeCoverImport(imported)) io.stdout(`  ${line}\n`);
  return 0;
}

/**
 * A Mermaid error on one line: its first line, which names the line of the source, and its last,
 * which says what was expected. The lines between show the place with a pointer, which a
 * diagnostic on one line cannot keep.
 */
function oneLine(error: string): string {
  const lines = error
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
  const first = lines[0] ?? '';
  const last = lines.at(-1) ?? '';
  return lines.length > 1 ? `${first} ${last}` : first;
}

/**
 * `stanza diagrams` (ADR 0104): draws the diagrams whose pictures are missing or out of date and
 * removes the pictures no diagram uses; with `check`, only lists them. 0 when everything is
 * current or was drawn, 1 when something is out of date (`--check`) or could not be drawn, and 2
 * when the project cannot be read or there is no browser.
 */
async function diagrams(
  io: Io,
  storage: ProjectStorage,
  remove: (path: string) => Promise<void>,
  check: boolean,
): Promise<number> {
  const plan = await planDiagrams(storage);
  if (plan.diagnostics.length > 0) {
    io.stdout(plan.diagnostics.map(formatDiagnostic).join(''));
    return 2;
  }
  const todo = plan.diagrams.filter((d) => d.state !== 'current');
  const where = (d: PlannedDiagram): string => `${d.file} #${d.id}`;
  if (check) {
    for (const d of todo)
      io.stdout(`${d.state === 'missing' ? 'missing' : 'out of date'}: ${where(d)}\n`);
    for (const path of plan.unused) io.stdout(`unused: ${path}\n`);
    io.stdout(
      `Checked ${plural(plan.diagrams.length, 'diagram')}: ${String(todo.length)} to draw, ${plural(plan.unused.length, 'unused file')}.\n`,
    );
    if (todo.length > 0 || plan.unused.length > 0) {
      io.stdout('Run "stanza diagrams" to draw them and remove the unused files.\n');
      return 1;
    }
    return 0;
  }
  if (todo.length === 0 && plan.unused.length === 0) {
    io.stdout(`Checked ${plural(plan.diagrams.length, 'diagram')}: all pictures are current.\n`);
    return 0;
  }
  let drawer: DiagramDrawer = {
    draw: () => Promise.resolve({ error: 'not drawn' }),
    png: () => Promise.resolve(new Uint8Array()),
  };
  let close = (): Promise<void> => Promise.resolve();
  if (todo.length > 0) {
    const opened = await (io.openDrawer ?? openMermaidDrawer)();
    if (!opened.ok) {
      io.stderr(`stanza: cannot draw diagrams: ${opened.message} Nothing was changed.\n`);
      return 2;
    }
    ({ drawer, close } = opened);
  }
  let result: DrawResult;
  try {
    result = await drawDiagrams(storage, plan, drawer, remove);
  } finally {
    await close();
  }
  const failed: ProjectDiagnostic[] = [];
  for (const entry of result.drawn) {
    if (entry.ok) io.stdout(`drew ${where(entry.diagram)}\n`);
    else {
      failed.push({
        file: entry.diagram.file,
        nodeId: entry.diagram.id,
        severity: 'error',
        code: 'diagram-not-drawn',
        message: `Mermaid could not draw the diagram; its older picture, if any, is kept. ${oneLine(entry.error)}`,
      });
    }
  }
  for (const path of result.removed) io.stdout(`removed ${path}\n`);
  io.stdout(failed.map(formatDiagnostic).join(''));
  const drawn = result.drawn.filter((entry) => entry.ok).length;
  io.stdout(
    `Drew ${plural(drawn, 'diagram')}, removed ${plural(result.removed.length, 'file')}${failed.length > 0 ? `; ${String(failed.length)} could not be drawn` : ''}.\n`,
  );
  return failed.length > 0 ? 1 : 0;
}

/** Runs the command line and returns the exit code. */
export async function run(argv: readonly string[], io: Io): Promise<number> {
  const usage = (message: string): number => {
    io.stderr(`stanza: ${message}\n\n${USAGE}`);
    return 2;
  };

  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        out: { type: 'string' },
        date: { type: 'string' },
        protection: { type: 'string' },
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
    command !== 'build' &&
    command !== 'format' &&
    command !== 'import' &&
    command !== 'adopt' &&
    command !== 'migrate' &&
    command !== 'diagrams' &&
    command !== 'review' &&
    command !== 'new'
  ) {
    return usage(command === undefined ? 'no command given.' : `unknown command "${command}".`);
  }
  const pushing = command === 'review' && positionals[1] === 'push';
  if (!pushing && (values.new === true || values.force === true)) {
    return usage('--new and --force apply to review push only.');
  }
  if (pushing) return reviewPush(io, positionals.slice(2), values);
  if (command === 'new') return newDocumentCommand(io, positionals.slice(1), values);
  if (values.type !== undefined) return usage('--type applies to new document only.');
  if (command === 'review') {
    const [action, file, folder = '.', ...more] = positionals.slice(1);
    if ((action !== 'inspect' && action !== 'pull') || file === undefined || !isWordFile(file)) {
      return usage(
        'review needs inspect or pull and a Word file, as in: stanza review pull reviewed.docx [project].',
      );
    }
    if (more.length > 0) return usage(`unexpected argument "${more.join(' ')}".`);
    if (Object.keys(values).length > 0) {
      return usage(`review ${action} takes no options.`);
    }
    let bytes: Uint8Array;
    try {
      bytes = await (io.readBytes ?? readFile)(resolve(io.cwd, file));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      io.stderr(`stanza: cannot read ${file}: ${reason}\n`);
      return 2;
    }
    const reviewRoot = resolve(io.cwd, folder);
    const reviewStorage = (io.openStorage ?? nodeStorage)(reviewRoot);
    if (action === 'pull') {
      const pulled = await pullReview(reviewStorage, bytes, {
        fileName: basename(file),
        randomBytes: () => randomBytes(10),
        sourceAt: (io.sourceAt ?? gitSource)(reviewRoot),
      });
      if (!pulled.ok) {
        if (pulled.reason === 'no-project') {
          io.stdout(`${pulled.message}\n`);
          return 1;
        }
        io.stderr(`stanza: ${pulled.message}\n`);
        return 2;
      }
      io.stdout(`Wrote ${pulled.document}, the review of ${pulled.reviewed}.\n`);
      for (const line of pulled.lines) io.stdout(`  ${line}\n`);
      io.stdout(pulled.diagnostics.map(formatDiagnostic).join(''));
      return hasErrors(pulled.diagnostics) ? 1 : 0;
    }
    const loaded = await loadProject(reviewStorage);
    if (loaded.settings === undefined || loaded.stylesheet === undefined) {
      io.stdout(loaded.diagnostics.map(formatDiagnostic).join(''));
      io.stdout('The project cannot be read, so the comments cannot be placed.\n');
      return exitCode(loaded.diagnostics);
    }
    const inspected = await inspectReviewFile(loaded, bytes, (path) =>
      reviewStorage.readText(path),
    );
    if (!inspected.ok) {
      io.stderr(`stanza: ${inspected.message}\n`);
      return 2;
    }
    return reportReview(io, file, inspected.inspection);
  }
  if (command === 'import' && positionals[1] === 'cover') {
    return importCoverCommand(io, positionals.slice(2), values);
  }
  if (values.name !== undefined) return usage('--name applies to import cover only.');
  if (command === 'import' || command === 'adopt') {
    if (
      values.out !== undefined ||
      values.protection !== undefined ||
      values.date !== undefined ||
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
    const word = command === 'import';
    const [file, folder = '.', ...more] = positionals.slice(1);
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
    io.stdout(
      `${word ? 'Imported' : 'Adopted'} ${file} as ${brought.document} (${ids} assigned).\n`,
    );
    for (const line of describeImport(brought.report)) io.stdout(`  ${line}\n`);
    io.stdout(brought.diagnostics.map(formatDiagnostic).join(''));
    return hasErrors(brought.diagnostics) ? 1 : 0;
  }
  if (extra.length > 0) return usage(`unexpected argument "${extra.join(' ')}".`);
  const files =
    values.file === undefined
      ? undefined
      : [...new Set(values.file.map((file) => file.replace(/\\/g, '/')))].sort();
  if (files !== undefined) {
    if (command !== 'validate' && command !== 'format') {
      return usage('--file applies to validate and format only.');
    }
    if (project.endsWith(DOCUMENT_SUFFIX)) return usage('--file needs a project directory.');
    if (files.some((file) => !isSafeRelativePath(file) || !file.endsWith(DOCUMENT_SUFFIX))) {
      return usage('--file must name a relative .stanza.md path inside the project, without "..".');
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
    (values.out !== undefined || values.date !== undefined || values.protection !== undefined)
  ) {
    return usage('--out, --date and --protection apply to build only.');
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
    const target = resolve(io.cwd, project);
    const options = {
      check: values.check === true,
      ...(files === undefined ? {} : { files }),
      ...(fixReferences ? { fixReferences: true } : {}),
      ...(assignIds
        ? { generateId: io.generateId ?? ((): string => nodeIdFromRandomBytes(randomBytes(10))) }
        : {}),
    };
    const stylesheet = fixStylesheet
      ? await useTokensInStylesheet(open(target), { check: options.check })
      : undefined;
    const result = project.endsWith(DOCUMENT_SUFFIX)
      ? await formatDocuments(open(dirname(target)), [basename(target)], options)
      : await formatProject(open(target), options);
    const word = options.check ? 'not canonical' : 'reformatted';
    const count = (status: string): number =>
      result.files.filter((f) => f.status === status).length;
    if (stylesheet?.status === 'changed') {
      const moved = `${plural(stylesheet.moved, 'value')} to tokens, ${plural(stylesheet.added, 'token')} added`;
      io.stdout(`${word} ${stylesheet.path ?? ''} (${moved})\n`);
    }
    io.stdout(
      stylesheet === undefined ? '' : stylesheet.diagnostics.map(formatDiagnostic).join(''),
    );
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
    const ids = assignIds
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

  const root = resolve(io.cwd, project);
  const storage = open(root);

  if (command === 'diagrams') {
    return diagrams(io, storage, (io.remove ?? nodeRemove)(root), values.check === true);
  }

  if (command === 'migrate') {
    const plan = await planMigration(storage);
    io.stdout(plan.diagnostics.map(formatDiagnostic).join(''));
    if (plan.alreadyMigrated) {
      io.stdout('This is a Stanza project already; there is nothing to migrate.\n');
      return 0;
    }
    if (plan.steps.length === 0) {
      io.stdout('Nothing was written.\n');
      return exitCode(plan.diagnostics);
    }
    const check = values.check === true;
    for (const step of plan.steps) {
      const what = step.from === step.to ? step.to : `${step.from} -> ${step.to}`;
      io.stdout(
        `${check ? 'to migrate' : 'migrated'} ${what} (${plural(step.changes, 'change')})\n`,
      );
    }
    if (!check) await applyMigration(storage, plan, nodeRemove(root));
    for (const note of plan.notes) io.stdout(`Note: ${note}\n`);
    const total = plural(plan.steps.length, 'file');
    io.stdout(
      check
        ? `${total} to migrate; run without --check to write them.\n`
        : `Migrated ${total}; IDs are unchanged. Run "stanza validate" and commit: Git shows the renames.\n`,
    );
    return check ? 1 : 0;
  }

  if (command === 'validate') {
    const loaded = await loadProject(storage);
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
    if (
      selected !== undefined &&
      loaded.settings !== undefined &&
      loaded.stylesheet !== undefined
    ) {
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

  const timestamp = values.date === undefined ? DEFAULT_BUILD_DATE : parseDate(values.date);
  if (timestamp === undefined) {
    return usage('--date must be YYYY-MM-DD, or with a time and zone, in 1980 to 2099.');
  }
  const outDir = (values.out ?? 'build').replace(/\/+$/, '');
  if (!isSafeRelativePath(outDir)) {
    return usage('--out must be a relative path with "/" separators and no "..".');
  }
  const protection = values.protection;
  if (protection !== undefined && protection !== 'comments' && protection !== 'none') {
    return usage('--protection must be comments or none.');
  }
  const result = await buildProject(storage, {
    outDir,
    timestamp,
    ...(protection !== undefined ? { protection } : {}),
    revisions: (io.revisions ?? gitRevisions)(root),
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
