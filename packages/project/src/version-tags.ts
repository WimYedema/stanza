/**
 * How the version tags of Git are read for the revisions (ADR 0173): the arguments of the one Git
 * command that lists them, and the reading of its output. The command line and the extension host
 * both run it, so the revisions are the same in the editor and the build.
 */
import type { VersionTag } from '@stanza/core';

/**
 * The tags in the history of `HEAD`, each on a line: its name, the date it was made in seconds,
 * which for a tag without a message is that of its commit, and the first line of its message or of
 * its commit's, apart by NUL.
 */
export const VERSION_TAG_ARGS: readonly string[] = [
  'for-each-ref',
  '--merged=HEAD',
  '--format=%(refname:strip=2)%00%(creatordate:unix)%00%(contents:subject)',
  'refs/tags',
];

/** The tags in the output of `git` with `VERSION_TAG_ARGS`; a line that is not one is left out. */
export function parseVersionTags(output: string): readonly VersionTag[] {
  const tags: VersionTag[] = [];
  for (const line of output.split('\n')) {
    const [name, seconds, change] = line.split('\0');
    const time = Number(seconds);
    if (name === undefined || name === '' || seconds === undefined || !Number.isFinite(time)) {
      continue;
    }
    // The date in UTC, as the date of a build is (ADR 0153).
    tags.push({
      name,
      date: new Date(time * 1000).toISOString().slice(0, 10),
      change: (change ?? '').trim(),
    });
  }
  return tags;
}
