import * as vscode from 'vscode';
import type { GitBuildState, SourceRevision } from '@stanza/core';
import type { SourceRevisions } from '@stanza/project';
import { uriInProject } from './project-files.js';

/** The part of the API of VS Code's built-in Git extension (`vscode.git`, version 1) used here. */
interface GitChange {
  readonly uri: vscode.Uri;
  readonly originalUri: vscode.Uri;
}
interface GitRepository {
  readonly state: {
    readonly HEAD?: { readonly commit?: string };
    readonly workingTreeChanges: readonly GitChange[];
    readonly indexChanges: readonly GitChange[];
    readonly untrackedChanges?: readonly GitChange[];
  };
  status(): Promise<void>;
  /** The text of a file at a commit. */
  show(ref: string, path: string): Promise<string>;
  /** The refs of the repository; tags have the type 2. Not in older versions of VS Code. */
  getRefs?(query: { readonly pattern?: string }): Promise<readonly GitRef[]>;
  /** The commits before a ref, the newest first. */
  log?(options: { readonly maxEntries?: number }): Promise<readonly GitCommit[]>;
}
interface GitRef {
  readonly type: number;
  readonly name?: string;
  readonly commit?: string;
}
interface GitCommit {
  readonly hash: string;
  readonly commitDate?: Date;
}
interface GitApi {
  getRepository(uri: vscode.Uri): GitRepository | null;
}
interface GitExtension {
  getAPI(version: 1): GitApi;
}

async function gitApi(): Promise<GitApi | undefined> {
  const extension = vscode.extensions.getExtension<GitExtension>('vscode.git');
  if (extension === undefined) return undefined;
  const exports = extension.isActive ? extension.exports : await extension.activate();
  return exports.getAPI(1);
}

/**
 * The revisions of documents from VS Code's Git, for the revision stamp (ADR 0084), so that the
 * stamp works wherever the Git of the window does, in a remote window too (ADR 0002). The status
 * is refreshed first, since a document that was just saved may not be in it yet. A document is
 * dirty when it has changes in the index or the working tree, or is untracked. An ignored document
 * is not seen as dirty; the content hash of the stamp still tells it apart from the commit.
 */
export function vscodeGitRevisions(root: vscode.Uri): SourceRevisions {
  return async (paths) => {
    const revisions = new Map<string, SourceRevision>();
    const api = await gitApi();
    const repository = api?.getRepository(root) ?? undefined;
    if (repository === undefined) return revisions;
    await repository.status();
    const commit = repository.state.HEAD?.commit;
    if (commit === undefined) return revisions;
    const { workingTreeChanges, indexChanges, untrackedChanges = [] } = repository.state;
    const changed = new Set(
      [...workingTreeChanges, ...indexChanges, ...untrackedChanges].flatMap((change) => [
        change.uri.toString(),
        change.originalUri.toString(),
      ]),
    );
    for (const path of paths) {
      revisions.set(path, { commit, dirty: changed.has(uriInProject(root, path).toString()) });
    }
    return revisions;
  };
}

/**
 * The text of a document at a commit, from VS Code's Git, for a reviewed file that has a stamp and
 * no embedded source (ADR 0084, "The reviewed version"). Undefined without Git, a repository or
 * the commit.
 */
export function vscodeGitSource(
  root: vscode.Uri,
): (commit: string, path: string) => Promise<string | undefined> {
  return async (commit, path) => {
    if (!/^[0-9a-f]{7,64}$/i.test(commit)) return undefined;
    const repository = (await gitApi())?.getRepository(root) ?? undefined;
    if (repository === undefined) return undefined;
    try {
      return await repository.show(commit, uriInProject(root, path).fsPath);
    } catch {
      return undefined;
    }
  };
}

/** The type of a tag among the refs of VS Code's Git. */
const TAG_REF = 2;
/** How far back the tags before the commit are looked for. */
const LOG_ENTRIES = 1000;

/**
 * What VS Code's Git says of the commit that is built, for the version and the date of the build
 * (ADR 0153), as `git` says it on the command line: the tags of the commit, those before it, the
 * nearest first, whether the project's files have changes, and the date of the commit. Undefined
 * without Git, a repository or a commit, or with a Git extension too old to list tags. The output
 * folder is no change: the build writes it (B-436).
 */
export function vscodeGitBuildState(
  root: vscode.Uri,
  outDir = 'build',
): () => Promise<GitBuildState | undefined> {
  return async () => {
    const repository = (await gitApi())?.getRepository(root) ?? undefined;
    if (repository?.getRefs === undefined || repository.log === undefined) return undefined;
    await repository.status();
    const commit = repository.state.HEAD?.commit;
    if (commit === undefined) return undefined;
    let refs: readonly GitRef[];
    let commits: readonly GitCommit[];
    try {
      [refs, commits] = await Promise.all([
        repository.getRefs({ pattern: 'refs/tags' }),
        repository.log({ maxEntries: LOG_ENTRIES }),
      ]);
    } catch {
      return undefined;
    }
    const tagsOf = new Map<string, string[]>();
    for (const ref of refs) {
      if (ref.type !== TAG_REF || ref.name === undefined || ref.commit === undefined) continue;
      tagsOf.set(ref.commit, [...(tagsOf.get(ref.commit) ?? []), ref.name]);
    }
    const prefix = `${root.toString()}/`;
    const output = `${prefix}${outDir}/`;
    const { workingTreeChanges, indexChanges, untrackedChanges = [] } = repository.state;
    const changed = [...workingTreeChanges, ...indexChanges, ...untrackedChanges].some((change) => {
      const uri = change.uri.toString();
      return uri.startsWith(prefix) && !uri.startsWith(output);
    });
    const date = commits[0]?.hash === commit ? commits[0].commitDate : undefined;
    return {
      tags: tagsOf.get(commit) ?? [],
      earlierTags: commits.flatMap((each) => tagsOf.get(each.hash) ?? []),
      changed,
      ...(date !== undefined ? { date: dateOf(date) } : {}),
    };
  };
}

/** A date as `YYYY-MM-DD` in UTC, as the command line takes it, so that both give the same date. */
const dateOf = (date: Date): string => date.toISOString().slice(0, 10);
