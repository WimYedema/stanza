/**
 * The documents that are out for review (ADR 0211): those with a Word file in the review folder,
 * found by the stamps of the files, and getting the comments of all of them at once.
 */
import { outlinePaths } from '@stanza/core';
import { readReview } from '@stanza/import-docx';
import type { LoadedProject } from './load.js';
import { pullReview, type PullReviewOptions } from './review-pull.js';
import { documentOf, existingStatus, type ReviewRoundStatus } from './review-push.js';
import type { ProjectStorage } from './storage.js';

/** A file of a review folder, as the host read it. */
export interface ReviewFile {
  /** What the host knows the file by, such as its address. */
  readonly key: string;
  /** The name of the file in its folder. */
  readonly name: string;
  /** Undefined when the file could not be read. */
  readonly bytes: Uint8Array | undefined;
}

/** A file in a review folder that is of a document of the project. */
export interface DocumentInReview {
  readonly document: string;
  readonly title: string;
  readonly file: ReviewFile;
  readonly status: ReviewRoundStatus;
}

export interface ReviewFolderContent {
  /** In the order of the documents of the project; a document can have more than one file. */
  readonly documents: readonly DocumentInReview[];
  /** The Word files that could not be read, whose document is therefore not known. */
  readonly unreadable: readonly { readonly file: ReviewFile; readonly message: string }[];
  /** How many Word files are of no document of this project. */
  readonly foreign: number;
}

/** Whether a file of a review folder is a Word file, and not the lock file of an open one. */
export const isReviewFileName = (name: string): boolean =>
  /\.docx$/i.test(name) && !name.startsWith('~$') && !name.startsWith('.');

/** The title of a document, or the name of its file when it has none. */
export function titleOf(loaded: LoadedProject, path: string): string {
  const title = loaded.documents.find((entry) => entry.path === path)?.document.meta.title;
  return title === undefined || title === '' ? (path.split('/').pop() ?? path) : title;
}

/**
 * The documents of the project that have one of these files. `sourceOf` gives the current text of a
 * document, to say whether it changed since it was sent.
 */
export async function documentsInReview(
  loaded: LoadedProject,
  files: readonly ReviewFile[],
  sourceOf: (path: string) => Promise<string>,
): Promise<ReviewFolderContent> {
  const documents: DocumentInReview[] = [];
  const unreadable: { file: ReviewFile; message: string }[] = [];
  let foreign = 0;
  for (const file of files) {
    if (file.bytes === undefined) {
      unreadable.push({ file, message: 'The file could not be opened.' });
      continue;
    }
    const read = readReview(file.bytes);
    if (!read.ok) {
      unreadable.push({ file, message: read.message });
      continue;
    }
    const document = documentOf(loaded, read);
    if (document === undefined) {
      foreign++;
      continue;
    }
    const existing = { name: file.name, bytes: file.bytes };
    const status = existingStatus(loaded, document, existing, await sourceOf(document), read);
    documents.push({ document, title: titleOf(loaded, document), file, status });
  }
  const listed = outlinePaths(loaded.settings?.documents ?? []);
  const order = [...listed, ...loaded.documents.map((entry) => entry.path)];
  documents.sort(
    (a, b) =>
      order.indexOf(a.document) - order.indexOf(b.document) ||
      (a.file.name < b.file.name ? -1 : a.file.name > b.file.name ? 1 : 0),
  );
  return { documents, unreadable, foreign };
}

/** What getting the comments found for one file. */
export type GotComments =
  /** Saved by a reviewer: what is new, and the review document it is in. */
  | {
      readonly kind: 'got';
      readonly comments: number;
      readonly changes: number;
      readonly review: string;
      /** What the pull found, as lines for the command line and the output channel. */
      readonly lines: readonly string[];
    }
  /** Not saved since it was sent, or since its comments were last brought in. */
  | { readonly kind: 'nothing-new' }
  | { readonly kind: 'failed'; readonly message: string };

/**
 * Brings in the comments of every document in review that a reviewer saved since (ADR 0211), each
 * as `pullReview` does. A file that fails does not stop the others, and one without a new save is
 * left alone, so that a second run writes nothing.
 */
export async function getAllComments(
  storage: ProjectStorage,
  content: ReviewFolderContent,
  optionsFor: (file: ReviewFile) => PullReviewOptions,
): Promise<{ readonly of: DocumentInReview; readonly got: GotComments }[]> {
  const results: { of: DocumentInReview; got: GotComments }[] = [];
  for (const of of content.documents) {
    let got: GotComments = { kind: 'nothing-new' };
    if (of.status.kind === 'unpulled' && of.file.bytes !== undefined) {
      try {
        const pulled = await pullReview(storage, of.file.bytes, optionsFor(of.file));
        got = pulled.ok
          ? {
              kind: 'got',
              comments: pulled.newComments,
              changes: pulled.changes,
              review: pulled.document,
              lines: pulled.lines,
            }
          : { kind: 'failed', message: pulled.message };
      } catch (error) {
        got = { kind: 'failed', message: error instanceof Error ? error.message : String(error) };
      }
    }
    results.push({ of, got });
  }
  return results;
}
