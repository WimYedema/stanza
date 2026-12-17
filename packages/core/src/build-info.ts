/**
 * The version and the date of a build from Git (ADR 0153): the tag on the commit that is built, or
 * the last tag before it with "draft"; the date of that commit, never the clock. The host reads Git;
 * this decides what it comes to.
 */

/** What the host read from Git about the commit that is built. */
export interface GitBuildState {
  /** The tags on the commit, in any order. */
  readonly tags: readonly string[];
  /** The tags of the commits before it, the nearest first. */
  readonly earlierTags: readonly string[];
  /** Whether the files of the project have changes that are not committed. */
  readonly changed: boolean;
  /** The date of the commit, `YYYY-MM-DD`. */
  readonly date?: string;
}

/** A tag that is a version: a digit first, or `v` and a digit, as `1.2` and `v1.2.0`. */
const VERSION_TAG = /^v?\d/u;

/** The word after the last tag for a build that is not of a tag. */
export const DRAFT = 'draft';

/** A tag as a version: without its leading `v`. */
const asVersion = (tag: string): string => (/^v\d/u.test(tag) ? tag.slice(1) : tag);

/** The highest of some version tags, comparing their numbers as numbers. */
function highest(tags: readonly string[]): string | undefined {
  const numbers = (tag: string): number[] =>
    asVersion(tag)
      .split(/[^0-9]+/u)
      .filter((part) => part !== '')
      .map(Number);
  return [...tags].sort((a, b) => {
    const [x, y] = [numbers(a), numbers(b)];
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const difference = (y[i] ?? -1) - (x[i] ?? -1);
      if (difference !== 0) return difference;
    }
    return a < b ? -1 : a > b ? 1 : 0;
  })[0];
}

/**
 * The version of a build (ADR 0153): the tag on the commit when the project has no changes, else
 * the last tag before it and " draft", and with no tag at all "draft".
 */
export function gitVersion(state: GitBuildState): string {
  const own = highest(state.tags.filter((tag) => VERSION_TAG.test(tag)));
  if (own !== undefined && !state.changed) return asVersion(own);
  const last = own ?? state.earlierTags.find((tag) => VERSION_TAG.test(tag));
  return last === undefined ? DRAFT : `${asVersion(last)} ${DRAFT}`;
}
