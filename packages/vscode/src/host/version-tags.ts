/**
 * The tags of the project's Git for its revisions (ADR 0173), read with the `git` of this machine,
 * as the command line reads them, since VS Code's Git does not give the messages of tags.
 */
import { execFile } from 'node:child_process';
import type { VersionTag } from '@stanza/core';
import { VERSION_TAG_ARGS, parseVersionTags } from '@stanza/project';

/** The tags in the history of `HEAD` of the repository a folder is in; undefined without Git. */
export function gitVersionTags(folder: string): () => Promise<readonly VersionTag[] | undefined> {
  return () =>
    new Promise((resolve) => {
      execFile(
        'git',
        [...VERSION_TAG_ARGS],
        { cwd: folder, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, windowsHide: true },
        (error, stdout) => {
          resolve(error === null ? parseVersionTags(stdout) : undefined);
        },
      );
    });
}
