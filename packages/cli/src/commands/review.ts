/**
 * `stanza review send`, `inspect` and `get` (ADRs 0084, 0088, 0211): a document out to its
 * reviewers and their comments back in, for one document or for all in a review folder.
 */
import { randomBytes } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
  DEFAULT_BUILD_DATE,
  DOCUMENT_SUFFIX,
  documentsInReview,
  getAllComments,
  hasErrors,
  inspectReviewFile,
  isReviewFileName,
  newPushFileName,
  pullReview,
  reviewFileName,
  pushReview,
  removedCommentsNote,
  loadProject,
  type ReviewComment,
  type ReviewFile,
  type ReviewInspection,
} from '@stanza/project';
import { gitRevisions, gitSource } from '../git-revisions.js';
import { nodeStorage } from '../node-storage.js';
import {
  exitCode,
  isDirectory,
  isWordFile,
  parseDate,
  plural,
  usageError,
  formatDiagnostic,
} from './common.js';
import type { Io } from '../run.js';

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

const SEND_OPTIONS = ['new', 'force', 'date', 'protection'];

/** The day of the clock, for the name of a new file. */
const today = (): string => {
  const now = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
};

/**
 * `stanza review send <document> <destination> [project]` (ADR 0088): builds one document and
 * writes it to a folder or a `.docx` outside the project, replacing a file that is there unless it
 * was saved in Word and not pulled.
 */
export async function reviewSend(
  io: Io,
  args: readonly string[],
  values: Readonly<Record<string, unknown>>,
): Promise<number> {
  const usage = (message: string): number => usageError(io, message);
  const [documentArg, destination, folder = '.', ...more] = args;
  if (
    documentArg === undefined ||
    !documentArg.endsWith(DOCUMENT_SUFFIX) ||
    destination === undefined
  ) {
    return usage(
      `review send needs a document and a destination, as in: stanza review send documents/plan${DOCUMENT_SUFFIX} ../Review [project].`,
    );
  }
  if (more.length > 0) return usage(`unexpected argument "${more.join(' ')}".`);
  const others = Object.keys(values).filter((key) => !SEND_OPTIONS.includes(key));
  if (others.length > 0)
    return usage('review send takes only --new, --force, --date and --protection.');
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
  const storage = (io.openStorage ?? nodeStorage)(root);
  const loaded = await loadProject(storage);
  if (loaded.settings === undefined || loaded.stylesheet === undefined) {
    io.stdout(loaded.diagnostics.map(formatDiagnostic).join(''));
    io.stdout('The project cannot be read, so nothing was sent.\n');
    return exitCode(loaded.diagnostics);
  }
  let file = target;
  if (toFolder) {
    const names = new Set(await readdir(target));
    file = join(
      target,
      fresh
        ? newPushFileName(documentPath, today(), (name) => names.has(name))
        : await reviewFileName(loaded, documentPath, (name) =>
            (io.readBytes ?? readFile)(join(target, name)).catch(() => undefined),
          ),
    );
  }
  // Relative to where the command runs, unless the file is outside it.
  const near = relative(io.cwd, file);
  const shown = (near.startsWith('..') || isAbsolute(near) ? file : near).split(sep).join('/');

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
        ? 'it is open in Word or another program. Close it and send again.'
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

/**
 * `stanza review get <folder> [project]` (ADR 0211): the comments of every document that has a file
 * in the folder, a line for each. Returns 1 when a file could not be read.
 */
async function getFolder(io: Io, folder: string, root: string): Promise<number> {
  const storage = (io.openStorage ?? nodeStorage)(root);
  const loaded = await loadProject(storage);
  if (loaded.settings === undefined || loaded.stylesheet === undefined) {
    io.stdout(loaded.diagnostics.map(formatDiagnostic).join(''));
    io.stdout('The project cannot be read, so no comments were brought in.\n');
    return exitCode(loaded.diagnostics);
  }
  const names = (await readdir(folder)).filter(isReviewFileName).sort();
  const files: ReviewFile[] = [];
  for (const name of names) {
    const bytes = await (io.readBytes ?? readFile)(join(folder, name)).catch(() => undefined);
    files.push({ key: name, name, bytes });
  }
  const content = await documentsInReview(loaded, files, (path) => storage.readText(path));
  const results = await getAllComments(storage, content, ({ name }) => ({
    fileName: name,
    randomBytes: () => randomBytes(10),
    sourceAt: (io.sourceAt ?? gitSource)(root),
  }));
  let failed = content.unreadable.length;
  for (const { of, got } of results) {
    let found = 'nothing new';
    if (got.kind === 'failed') {
      failed++;
      found = `could not be read. ${got.message}`;
    } else if (got.kind === 'got') {
      const changes =
        got.changes === 0 ? '' : `, ${plural(got.changes, 'change')} to the text, not applied`;
      found = `${plural(got.comments, 'new comment')}${changes}, in ${got.review}`;
    }
    io.stdout(`${of.document} (${of.file.name}): ${found}\n`);
  }
  for (const { file, message } of content.unreadable) {
    io.stdout(`${file.name}: could not be read. ${message}\n`);
  }
  if (content.foreign > 0) {
    io.stdout(
      `${plural(content.foreign, 'Word file')} in the folder ${content.foreign === 1 ? 'is' : 'are'} not of this project.\n`,
    );
  }
  const got = results.flatMap((r) => (r.got.kind === 'got' ? [r.got] : []));
  const comments = got.reduce((sum, one) => sum + one.comments, 0);
  const withComments = got.filter((one) => one.comments > 0).length;
  io.stdout(
    comments === 0
      ? 'No new comments.\n'
      : `${plural(comments, 'new comment')} in ${plural(withComments, 'document')}.\n`,
  );
  return failed > 0 ? 1 : 0;
}

/**
 * `stanza review inspect <file.docx>|get <file.docx or folder> [project]` (ADRs 0084, 0211): reads
 * a reviewed DOCX, or every one in a folder.
 */
export async function reviewCommand(
  io: Io,
  args: readonly string[],
  values: Readonly<Record<string, unknown>>,
): Promise<number> {
  const usage = (message: string): number => usageError(io, message);
  const [action, file, folder = '.', ...more] = args;
  const folderGiven =
    action === 'get' && file !== undefined && (await isDirectory(resolve(io.cwd, file)));
  if (
    (action !== 'inspect' && action !== 'get') ||
    file === undefined ||
    !(folderGiven || isWordFile(file))
  ) {
    return usage(
      'review needs inspect or get and a Word file, or get and a folder, as in: stanza review get ../Review [project].',
    );
  }
  if (more.length > 0) return usage(`unexpected argument "${more.join(' ')}".`);
  if (Object.keys(values).length > 0) {
    return usage(`review ${action} takes no options.`);
  }
  if (folderGiven) return getFolder(io, resolve(io.cwd, file), resolve(io.cwd, folder));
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
  if (action === 'get') {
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
  const inspected = await inspectReviewFile(loaded, bytes, (path) => reviewStorage.readText(path));
  if (!inspected.ok) {
    io.stderr(`stanza: ${inspected.message}\n`);
    return 2;
  }
  return reportReview(io, file, inspected.inspection);
}
