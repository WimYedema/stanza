import { randomBytes } from 'node:crypto';
import { posix } from 'node:path';
import * as vscode from 'vscode';
import {
  DEFAULT_BUILD_DATE,
  documentsInReview,
  getAllComments,
  loadProject,
  newPushFileName,
  pullReview,
  pushFileName,
  pushReview,
  removedCommentsNote,
  reviewRoundStatus,
  titleOf,
  type LoadedProject,
  type PushResult,
  type ReviewFolderContent,
  type ReviewRoundStatus,
} from '@stanza/project';
import { documentListStorage } from './document-list-commands.js';
import { vscodeGitBuildState, vscodeGitRevisions, vscodeGitSource } from './git-revisions.js';
import { findRoot, projectRoot, storageOf, uriInProject } from './project-files.js';
import {
  chooseDocumentFolder,
  chooseProjectFolder,
  fileIn,
  folderOf,
  isThere,
  readIfThere,
  rememberSent,
  reviewFiles,
  sentDocuments,
} from './review-folder.js';
import { reasonOf } from './errors.js';

/**
 * The review round of a document from VS Code (ADRs 0088, 0211): sending it to the review folder of
 * the project, getting the comments from the file that was sent there, for one document or for all,
 * and where the round stands. Used by the commands and by the Review tab of the Stanza editor.
 */

const REPLACE = 'Replace Anyway';
const SEND = 'Send';
const SEND_ALWAYS = "Send, Don't Ask Again";
/** Set once the person said that a push may leave the comments of a file out without asking. */
const CLEAN_COPY_KNOWN = 'stanza.pushCleanCopyKnown';
const NEW_FILE = 'Write a New File';
const OPEN_REVIEW = 'Open Review';
const SHOW_OUTPUT = 'Show details';

/** The day of the clock, for the name of a new file. */
const today = (): string => {
  const now = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
};

/**
 * How a document is sent: to the review folder (asking for it when the project has none), to a
 * folder for this document that is chosen now, or as a new file beside the one that is there.
 */
export type PushMode = 'remembered' | 'choose' | 'new';

/**
 * Pushes a document to its review folder (ADR 0088). A file there is replaced, unless it was saved
 * in Word and not pulled, or is of another document: then the author chooses to replace it anyway
 * or to write a new file beside it. Returns whether a file was written.
 */
export async function pushDocument(
  state: vscode.Memento,
  document: vscode.Uri,
  mode: PushMode,
): Promise<boolean> {
  const root = await findRoot(document);
  if (root === undefined) {
    void vscode.window.showErrorMessage(
      'Stanza: this document is not in a project. Add a keimeno.yaml file above it.',
    );
    return false;
  }
  const path = posix.relative(root.path, document.path);
  const folder =
    mode === 'choose'
      ? await chooseDocumentFolder(state, root, document)
      : (folderOf(state, root, document) ?? (await chooseProjectFolder(state, root)));
  if (folder === undefined) return false;

  try {
    const storage = storageOf(root);
    const loaded = await loadProject(storage);
    const options = {
      timestamp: DEFAULT_BUILD_DATE,
      revisions: vscodeGitRevisions(root),
      information: { git: vscodeGitBuildState(root) },
    };
    const newFile = async (): Promise<vscode.Uri> => {
      const names = new Set((await vscode.workspace.fs.readDirectory(folder)).map(([n]) => n));
      return vscode.Uri.joinPath(
        folder,
        newPushFileName(path, today(), (n) => names.has(n)),
      );
    };
    let file = mode === 'new' ? await newFile() : await fileIn(folder, root, document, loaded);
    const existing = mode === 'new' ? undefined : await readIfThere(file);
    const name = vscode.workspace.asRelativePath(file);
    let replaces = existing !== undefined;
    let result: PushResult = await pushReview(
      storage,
      loaded,
      path,
      existing === undefined ? undefined : { name, bytes: existing },
      options,
    );
    if (!result.ok && result.reason !== 'blocked' && result.reason !== 'errors') {
      const choice = await vscode.window.showWarningMessage(
        `Stanza: ${result.message.replace(' (stanza review get)', '').replace(/, or send with --force to replace it\.$/, '.')}`,
        { modal: true },
        REPLACE,
        NEW_FILE,
      );
      if (choice === undefined) return false;
      if (choice === NEW_FILE) {
        file = await newFile();
        replaces = false;
        result = await pushReview(storage, loaded, path, undefined, options);
      } else {
        result = await pushReview(storage, loaded, path, undefined, { ...options, force: true });
      }
    }
    if (!result.ok) {
      void vscode.window.showErrorMessage(`Stanza: not sent. ${result.message} See Problems.`);
      return false;
    }
    // A push leaves the comments of the file it replaces out of the new one (ADR 0088), which
    // surprises when it is not said; once the person knows, they can say not to ask again.
    const note = replaces ? removedCommentsNote(name, result.removes) : undefined;
    if (note !== undefined && state.get<boolean>(CLEAN_COPY_KNOWN) !== true) {
      const choice = await vscode.window.showWarningMessage(
        `Stanza: ${note} Send it anyway?`,
        { modal: true },
        SEND,
        SEND_ALWAYS,
        NEW_FILE,
      );
      if (choice === undefined) return false;
      if (choice === SEND_ALWAYS) await state.update(CLEAN_COPY_KNOWN, true);
      if (choice === NEW_FILE) {
        file = await newFile();
        replaces = false;
      }
    }
    try {
      await vscode.workspace.fs.writeFile(file, result.bytes);
    } catch (error) {
      void vscode.window.showErrorMessage(
        `Stanza: ${vscode.workspace.asRelativePath(file)} was not written: ${reasonOf(error)} If it is open in Word, close it and send again.`,
      );
      return false;
    }
    await rememberSent(state, root, path, true);
    void vscode.window.showInformationMessage(
      `Stanza: sent ${file.path.split('/').pop() ?? ''} to the review folder.`,
    );
    return true;
  } catch (error) {
    void vscode.window.showErrorMessage(`Stanza: sending failed. ${reasonOf(error)}`);
    return false;
  }
}

/**
 * Pulls the comments of a reviewed DOCX into a new review document (ADR 0084). With `open`, the
 * review document is opened in the Stanza editor; otherwise the message offers to. Returns whether
 * a review document was written.
 */
export async function pullFile(
  root: vscode.Uri,
  file: vscode.Uri,
  log: vscode.OutputChannel,
  open: boolean,
): Promise<boolean> {
  const fileName = file.path.slice(file.path.lastIndexOf('/') + 1);
  let result;
  try {
    const bytes = await vscode.workspace.fs.readFile(file);
    result = await pullReview(await documentListStorage(root), bytes, {
      fileName,
      randomBytes: () => randomBytes(10),
      sourceAt: vscodeGitSource(root),
    });
  } catch (error) {
    void vscode.window.showErrorMessage(`Stanza: getting the comments failed. ${reasonOf(error)}`);
    return false;
  }
  if (!result.ok) {
    void vscode.window.showErrorMessage(`Stanza: no comments were brought in. ${result.message}`);
    return false;
  }
  log.appendLine(
    `Comments of ${fileName} are in ${result.document}, the review of ${result.reviewed}.`,
  );
  for (const line of result.lines) log.appendLine(`  ${line}`);
  for (const d of result.diagnostics) log.appendLine(`  ${d.severity}: ${d.code}: ${d.message}`);
  const review = uriInProject(root, result.document);
  if (open) await vscode.commands.executeCommand('vscode.openWith', review, 'stanza.editor');
  // The pull is over when the message shows; what is chosen on it comes later, if at all.
  void vscode.window
    .showInformationMessage(
      `Stanza: ${newIn(result.newComments, result.changes)} in ${fileName}.`,
      ...(open ? [] : [OPEN_REVIEW]),
      SHOW_OUTPUT,
    )
    .then(async (choice) => {
      if (choice === SHOW_OUTPUT) log.show();
      if (choice === OPEN_REVIEW) {
        await vscode.commands.executeCommand('vscode.openWith', review, 'stanza.editor');
      }
    });
  return true;
}

/** Asks for a reviewed DOCX to pull. */
export async function chooseReviewedFile(): Promise<vscode.Uri | undefined> {
  const picked = await vscode.window.showOpenDialog({
    canSelectFiles: true,
    canSelectFolders: false,
    canSelectMany: false,
    openLabel: 'Get comments',
    title: 'Choose the reviewed Word document',
    filters: { 'Word documents': ['docx'] },
  });
  return picked?.[0];
}

/**
 * Pulls the comments of a document from the file that was pushed to its review folder, without a
 * dialog; when there is none, asks for the reviewed file. The review document is not opened, so
 * that the comments show beside the text of the document.
 */
export async function pullDocument(
  state: vscode.Memento,
  document: vscode.Uri,
  log: vscode.OutputChannel,
): Promise<boolean> {
  const root = await findRoot(document);
  if (root === undefined) return false;
  const folder = folderOf(state, root, document);
  const sent =
    folder === undefined
      ? undefined
      : await fileIn(folder, root, document, await loadProject(storageOf(root)));
  const file = sent !== undefined && (await isThere(sent)) ? sent : await chooseReviewedFile();
  if (file === undefined) return false;
  return pullFile(root, file, log, false);
}

/** Where the review round of a document stands, by its file in the review folder. */
export async function roundStatus(
  file: vscode.Uri | undefined,
  loaded: LoadedProject,
  path: string,
  source: string,
): Promise<ReviewRoundStatus> {
  const bytes = file === undefined ? undefined : await readIfThere(file);
  return reviewRoundStatus(
    loaded,
    path,
    file === undefined || bytes === undefined
      ? undefined
      : { name: vscode.workspace.asRelativePath(file), bytes },
    source,
  );
}

const plural = (n: number, one: string): string => `${String(n)} ${one}${n === 1 ? '' : 's'}`;

/** What getting the comments found, in the words of a message. */
function newIn(comments: number, changes: number): string {
  const found = comments === 0 ? 'no new comments' : plural(comments, 'new comment');
  return changes === 0 ? found : `${found} and ${plural(changes, 'change')} to the text`;
}

/** The documents of a project that are in review, and what getting their comments found. */
export interface ProjectReview {
  readonly loaded: LoadedProject;
  readonly content: ReviewFolderContent;
  /** The documents that were sent from this computer and have no file any more. */
  readonly gone: readonly { readonly path: string; readonly title: string }[];
}

/** Looks at the files of all documents in review (ADR 0211). */
export async function projectReview(
  state: vscode.Memento,
  root: vscode.Uri,
): Promise<ProjectReview> {
  const storage = storageOf(root);
  const loaded = await loadProject(storage);
  const files = await reviewFiles(state, root, loaded);
  const content = await documentsInReview(loaded, files, (path) => storage.readText(path));
  // A file that could not be read may be the one that is missed.
  const there = new Set([
    ...content.documents.map((entry) => entry.document),
    ...loaded.documents
      .filter(({ path }) => content.unreadable.some((u) => u.file.name === pushFileName(path)))
      .map(({ path }) => path),
  ]);
  const gone = sentDocuments(state, root)
    .filter((path) => !there.has(path) && loaded.documents.some((entry) => entry.path === path))
    .map((path) => ({ path, title: titleOf(loaded, path) }));
  return { loaded, content, gone };
}

export type GotAll = ProjectReview & {
  readonly results: Awaited<ReturnType<typeof getAllComments>>;
  /** One line that sums up, for a message. */
  readonly summary: string;
};

/** Gets the comments of every document in review (ADR 0211), with the details in the output. */
export async function getAll(
  state: vscode.Memento,
  root: vscode.Uri,
  log: vscode.OutputChannel,
): Promise<GotAll> {
  const review = await projectReview(state, root);
  const results = await getAllComments(
    await documentListStorage(root),
    review.content,
    ({ name }) => ({
      fileName: name,
      randomBytes: () => randomBytes(10),
      sourceAt: vscodeGitSource(root),
    }),
  );
  let comments = 0;
  let changes = 0;
  let failed = review.content.unreadable.length;
  const withComments = new Set<string>();
  for (const { of, got } of results) {
    if (got.kind === 'failed') {
      failed++;
      log.appendLine(`${of.file.name} could not be read: ${got.message}`);
    } else if (got.kind === 'got') {
      comments += got.comments;
      changes += got.changes;
      if (got.comments > 0) withComments.add(of.document);
      log.appendLine(`Comments of ${of.file.name} are in ${got.review}.`);
      for (const line of got.lines) log.appendLine(`  ${line}`);
    }
  }
  for (const { file, message } of review.content.unreadable) {
    log.appendLine(`${file.name} could not be read: ${message}`);
  }
  const files = (n: number, one: string, more: string): string =>
    n === 0 ? '' : ` ${plural(n, 'file')} ${n === 1 ? one : more}.`;
  const found =
    comments === 0
      ? 'No new comments.'
      : `${plural(comments, 'new comment')} in ${plural(withComments.size, 'document')}.`;
  const listed = changes === 0 ? '' : ` ${plural(changes, 'change')} to the text, not applied.`;
  const summary = `${found}${listed}${files(failed, 'could not be read', 'could not be read')}${files(review.gone.length, 'is gone', 'are gone')}`;
  return { ...review, results, summary };
}

export const GET_ALL_COMMENTS_COMMAND = 'stanza.getAllComments';

/** "Stanza: Get Comments of All Documents", for the project in front or the one that is picked. */
export function registerGetAllComments(
  log: vscode.OutputChannel,
  state: vscode.Memento,
): vscode.Disposable {
  return vscode.commands.registerCommand(GET_ALL_COMMENTS_COMMAND, async () => {
    const root = await projectRoot();
    if (root === undefined) {
      void vscode.window.showErrorMessage(
        'Stanza: there is no project here. Open a folder that has a keimeno.yaml file.',
      );
      return;
    }
    try {
      const all = await getAll(state, root, log);
      if (all.content.documents.length + all.content.unreadable.length + all.gone.length === 0) {
        void vscode.window.showInformationMessage(
          'Stanza: no document of this project is in review. Send one for review first.',
        );
        return;
      }
      const choice = await vscode.window.showInformationMessage(
        `Stanza: ${all.summary}`,
        SHOW_OUTPUT,
      );
      if (choice === SHOW_OUTPUT) log.show();
    } catch (error) {
      void vscode.window.showErrorMessage(
        `Stanza: getting the comments failed. ${reasonOf(error)}`,
      );
    }
  });
}
