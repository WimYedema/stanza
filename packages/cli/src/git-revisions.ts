import { execFile } from 'node:child_process';
import type { GitBuildState, SourceRevision, VersionTag } from '@stanza/core';
import { VERSION_TAG_ARGS, parseVersionTags, type SourceRevisions } from '@stanza/project';

/** Runs Git in a directory and gives its output, or undefined when Git fails or is missing. */
export type RunGit = (cwd: string, args: readonly string[]) => Promise<string | undefined>;

export const runGit: RunGit = (cwd, args) =>
  new Promise((resolve) => {
    execFile(
      'git',
      [...args],
      { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true },
      (error, stdout) => {
        resolve(error === null ? stdout : undefined);
      },
    );
  });

/** The paths in NUL-separated Git output, without the empty entry after the last NUL. */
const entries = (output: string): string[] => output.split('\0').filter((entry) => entry !== '');

/**
 * The paths that `git status --porcelain=v1 -z` names, relative to the top of the repository. A
 * rename or copy is followed by the path it came from, which is taken as well.
 */
export function changedPaths(output: string): Set<string> {
  const paths = new Set<string>();
  const items = entries(output);
  for (let i = 0; i < items.length; i++) {
    const item = items[i] ?? '';
    paths.add(item.slice(3));
    if (/^[RC]|^.[RC]/.test(item)) {
      const from = items[i + 1];
      if (from !== undefined) paths.add(from);
      i++;
    }
  }
  return paths;
}

/**
 * The text of a document of the project at a commit, from Git, for a reviewed file that has a stamp
 * and no embedded source (ADR 0084, "The reviewed version"). Undefined when Git, the repository or
 * the commit is missing, as after a squash merge whose branch was deleted, or in a shallow clone.
 */
export function gitSource(
  root: string,
  git: RunGit = runGit,
): (commit: string, path: string) => Promise<string | undefined> {
  return async (commit, path) => {
    if (!/^[0-9a-f]{7,64}$/i.test(commit)) return undefined;
    const prefix = await git(root, ['rev-parse', '--show-prefix']);
    if (prefix === undefined) return undefined;
    return git(root, ['show', `${commit}:${prefix.trim()}${path}`]);
  };
}

/**
 * The revisions of documents from Git, for the revision stamp (ADR 0084): the commit of `HEAD`,
 * and a document is dirty when it is not in that commit or differs from it, in the index or in the
 * working tree. A project outside a repository, a repository without commits, or no Git at all
 * gives no revisions.
 */
export function gitRevisions(root: string, git: RunGit = runGit): SourceRevisions {
  return async (paths) => {
    const revisions = new Map<string, SourceRevision>();
    const [prefixOut, headOut] = await Promise.all([
      git(root, ['rev-parse', '--show-prefix']),
      git(root, ['rev-parse', '--verify', 'HEAD']),
    ]);
    if (prefixOut === undefined || headOut === undefined) return revisions;
    const [trackedOut, statusOut] = await Promise.all([
      git(root, ['ls-files', '-z', '--full-name', '--', '.']),
      git(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--', '.']),
    ]);
    if (trackedOut === undefined || statusOut === undefined) return revisions;
    const prefix = prefixOut.trim();
    const commit = headOut.trim();
    const tracked = new Set(entries(trackedOut));
    const changed = changedPaths(statusOut);
    for (const path of paths) {
      const inRepository = `${prefix}${path}`;
      revisions.set(path, {
        commit,
        dirty: !tracked.has(inRepository) || changed.has(inRepository),
      });
    }
    return revisions;
  };
}

/** The tags in the decorations that `git log --format=%D --decorate=full` gives, in order. */
export function decorationTags(output: string): string[] {
  return output
    .split(/[\n,]/u)
    .map((entry) => entry.trim())
    .filter((entry) => entry.startsWith('tag: refs/tags/'))
    .map((entry) => entry.slice('tag: refs/tags/'.length));
}

/**
 * What Git says of the commit that is built, for the version and the date of the build (ADR 0153):
 * its tags, the tags before it, the nearest first, whether the project's files have changes, and
 * its date. Undefined outside a repository, in one without commits, or without Git. The output
 * folder is no change: the build writes it (B-436).
 */
export function gitBuildState(
  root: string,
  git: RunGit = runGit,
  outDir = 'build',
): () => Promise<GitBuildState | undefined> {
  return async () => {
    const head = await git(root, ['rev-parse', '--verify', 'HEAD']);
    if (head === undefined) return undefined;
    const [ownOut, logOut, statusOut, dateOut] = await Promise.all([
      git(root, ['tag', '--points-at', 'HEAD']),
      git(root, ['log', '--simplify-by-decoration', '--decorate=full', '--format=%D', 'HEAD']),
      git(root, [
        'status',
        '--porcelain=v1',
        '-z',
        '--untracked-files=all',
        '--',
        '.',
        `:(exclude)${outDir}`,
      ]),
      git(root, ['log', '-1', '--format=%ct', 'HEAD']),
    ]);
    const tags = (ownOut ?? '')
      .split('\n')
      .map((tag) => tag.trim())
      .filter((tag) => tag !== '');
    // The date in UTC, as VS Code's Git gives it, so that both give the same date.
    const seconds = Number(dateOut?.trim());
    const date =
      dateOut === undefined || !Number.isFinite(seconds) || dateOut.trim() === ''
        ? undefined
        : new Date(seconds * 1000).toISOString().slice(0, 10);
    return {
      tags,
      earlierTags: decorationTags(logOut ?? ''),
      changed: statusOut === undefined || statusOut !== '',
      ...(date !== undefined ? { date } : {}),
    };
  };
}

/**
 * The tags in the history of `HEAD`, for the revisions (ADR 0173). Undefined outside a repository,
 * in one without commits, or without Git.
 */
export function gitVersionTags(
  root: string,
  git: RunGit = runGit,
): () => Promise<readonly VersionTag[] | undefined> {
  return async () => {
    const output = await git(root, VERSION_TAG_ARGS);
    return output === undefined ? undefined : parseVersionTags(output);
  };
}
