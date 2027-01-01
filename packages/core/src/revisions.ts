/**
 * The revision history of a project from Git (ADR 0173): the set `revisions`, which Stanza makes
 * from the version tags in the history of the commit that is built, each with its version, the
 * date of the tag and its change. Nobody writes it, and a set of the project with the same name
 * takes its place.
 */
import type { DataRecord } from './data-sets.js';
import type { RecordType } from './record-types.js';

/** The name of the set a view shows the revisions by: `data: revisions`. */
export const REVISIONS_SET = 'revisions';

/** The type of a revision: its version, the date of its tag, and its change. */
export const REVISION_TYPE: RecordType = {
  name: 'revision',
  label: 'Revision',
  fields: [
    { name: 'version', label: 'Version', type: { kind: 'text' }, required: true },
    { name: 'date', label: 'Date', type: { kind: 'date', month: false }, required: true },
    { name: 'change', label: 'Change', type: { kind: 'text' }, required: false },
  ],
};

/** A tag of Git, as the revisions are made from it. */
export interface VersionTag {
  /** The name of the tag, as `v1.2`. */
  readonly name: string;
  /** The date of the tag when it is annotated, else of its commit, `YYYY-MM-DD` in UTC. */
  readonly date: string;
  /** The first line of the tag's message when it is annotated, else the subject of its commit. */
  readonly change: string;
}

/** A tag that is a version, as in ADR 0153: a digit first, or `v` and a digit. */
const VERSION_TAG = /^v?\d/u;

/** The numbers of a version, to compare them as numbers. */
const numbers = (version: string): number[] =>
  version
    .split(/[^0-9]+/u)
    .filter((part) => part !== '')
    .map(Number);

/** The later of two versions first, comparing their numbers as numbers. */
function laterFirst(a: string, b: string): number {
  const [x, y] = [numbers(a), numbers(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const difference = (y[i] ?? -1) - (x[i] ?? -1);
    if (difference !== 0) return difference;
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The records of the revisions: one for each version tag, the version without a leading `v`,
 * newest first by date and then by version. Tags that are no versions are left out.
 */
export function revisionRecords(tags: readonly VersionTag[]): readonly DataRecord[] {
  return tags
    .filter((tag) => VERSION_TAG.test(tag.name))
    .map((tag) => ({ ...tag, version: /^v\d/u.test(tag.name) ? tag.name.slice(1) : tag.name }))
    .sort((a, b) =>
      a.date !== b.date ? (a.date < b.date ? 1 : -1) : laterFirst(a.version, b.version),
    )
    .map((tag): DataRecord => ({
      values: new Map<string, string>([
        ['version', tag.version],
        ['date', tag.date],
        ...(tag.change !== '' ? ([['change', tag.change]] as const) : []),
      ]),
    }));
}
