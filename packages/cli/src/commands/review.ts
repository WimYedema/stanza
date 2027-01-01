/**
 * `stanza review push`, `inspect` and `pull` (ADRs 0084, 0088): a document out to its reviewers
 * and their comments back in.
 */
import { randomBytes } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
  DEFAULT_BUILD_DATE,
  DOCUMENT_SUFFIX,
  hasErrors,
  inspectReviewFile,
  newPushFileName,
  pullReview,
  pushFileName,
  pushReview,
  removedCommentsNote,
  loadProject,
  type ReviewComment,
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

const PUSH_OPTIONS = ['new', 'force', 'date', 'protection'];

/** The day of the clock, for the name of a new file. */
const today = (): string => {
  const now = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
};

/**
 * `stanza review push <document> <destination> [project]` (ADR 0088): builds one document and
 * writes it to a folder or a `.docx` outside the project, replacing a file that is there unless it
 * was saved in Word and not pulled.
 */
export async function reviewPush(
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

/** `stanza review inspect|pull <file.docx> [project]` (ADR 0084): reads a reviewed DOCX. */
export async function reviewCommand(
  io: Io,
  args: readonly string[],
  values: Readonly<Record<string, unknown>>,
): Promise<number> {
  const usage = (message: string): number => usageError(io, message);
  const [action, file, folder = '.', ...more] = args;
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
  const inspected = await inspectReviewFile(loaded, bytes, (path) => reviewStorage.readText(path));
  if (!inspected.ok) {
    io.stderr(`stanza: ${inspected.message}\n`);
    return 2;
  }
  return reportReview(io, file, inspected.inspection);
}
