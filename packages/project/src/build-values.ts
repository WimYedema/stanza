/**
 * The version and the date that a build gives the tokens `version` and `date` (ADR 0153): from the
 * command line, the front matter, or Git, in that order for the version; from `--date` or the
 * commit's date for the date, in the stylesheet's date pattern. Never the clock.
 */
import {
  DEFAULT_VALUE_FORMATS,
  formatDate,
  gitVersion,
  type BuildValues,
  type DocumentMeta,
  type GitBuildState,
  type ValueFormats,
} from '@stanza/core';

/** What the host gives the build: what it was told, and how to read Git. */
export interface BuildInformation {
  /** The version of every document of the build, as `--doc-version` gives it. */
  readonly version?: string;
  /** The date of the build, `YYYY-MM-DD`, as `--date` gives it. */
  readonly date?: string;
  /** Reads the state of Git for the commit that is built; undefined outside Git. */
  readonly git?: () => Promise<GitBuildState | undefined>;
}

/** The values of one build, read once: the version from Git and the date, before the documents. */
export interface ReadBuildInformation {
  readonly version?: string;
  readonly gitVersion?: string;
  readonly date?: string;
}

/** Reads Git once for a build, when it is asked for and the host can. */
export async function readBuildInformation(
  information: BuildInformation | undefined,
): Promise<ReadBuildInformation> {
  if (information === undefined) return {};
  const git = information.git === undefined ? undefined : await information.git();
  const date = information.date ?? git?.date;
  return {
    ...(information.version !== undefined ? { version: information.version } : {}),
    ...(git !== undefined ? { gitVersion: gitVersion(git) } : {}),
    ...(date !== undefined ? { date } : {}),
  };
}

/** The metadata of a document with the values of the build set (ADR 0153). */
export function withBuildValues(
  meta: DocumentMeta,
  read: ReadBuildInformation,
  formats: Pick<ValueFormats, 'date'> | undefined,
): DocumentMeta {
  const own = meta.fields['version'];
  const version = read.version ?? (typeof own === 'string' ? own : undefined) ?? read.gitVersion;
  const build: BuildValues = {
    ...(version !== undefined ? { version } : {}),
    ...(read.date !== undefined
      ? { date: formatDate(read.date, (formats ?? DEFAULT_VALUE_FORMATS).date) }
      : {}),
  };
  return Object.keys(build).length === 0 ? meta : { ...meta, build };
}
