/**
 * The review folder of a project on this computer (ADR 0211): where it is, which the workspace
 * state keeps, the files of the documents in it, and its address in SharePoint, which the project
 * file keeps.
 */
import { posix } from 'node:path';
import * as vscode from 'vscode';
import { editReviewFolder, isReviewFolderLink } from '@stanza/format';
import {
  PROJECT_FILE,
  isReviewFileName,
  readTypeFiles,
  reviewFileName,
  type LoadedProject,
  type ReviewFile,
} from '@stanza/project';
import { replaceText } from './declare-variant.js';
import { storageOf, uriInProject } from './project-files.js';
import { normalized } from './review.js';

/** The folder of one document that is sent elsewhere; before ADR 0211 each document had its own. */
const ownKey = (document: vscode.Uri): string => `stanza.pushFolder:${document.toString()}`;
const projectKey = (root: vscode.Uri): string => `stanza.reviewFolder:${root.toString()}`;
const sentKey = (root: vscode.Uri): string => `stanza.sentDocuments:${root.toString()}`;

const uriAt = (state: vscode.Memento, key: string): vscode.Uri | undefined => {
  const kept = state.get<string>(key);
  return kept === undefined ? undefined : vscode.Uri.parse(kept);
};

/** The review folder of a project on this computer, if it was chosen. */
export const projectFolder = (state: vscode.Memento, root: vscode.Uri): vscode.Uri | undefined =>
  uriAt(state, projectKey(root));

/** The folder that a document is sent to: its own, else that of the project. */
export const folderOf = (
  state: vscode.Memento,
  root: vscode.Uri,
  document: vscode.Uri,
): vscode.Uri | undefined => uriAt(state, ownKey(document)) ?? projectFolder(state, root);

export async function chooseFolder(
  title: string,
  from: vscode.Uri | undefined,
): Promise<vscode.Uri | undefined> {
  const picked = await vscode.window.showOpenDialog({
    canSelectFiles: false,
    canSelectFolders: true,
    canSelectMany: false,
    openLabel: 'Use this folder',
    title,
    ...(from !== undefined ? { defaultUri: from } : {}),
  });
  return picked?.[0];
}

/** Asks for the review folder of the project and keeps it, from the one that is used now. */
export async function chooseProjectFolder(
  state: vscode.Memento,
  root: vscode.Uri,
): Promise<vscode.Uri | undefined> {
  const before = projectFolder(state, root);
  // A project from before ADR 0211 has folders of its documents only: one of them is proposed.
  const inProject = `stanza.pushFolder:${root.toString()}/`;
  const ofDocument = state
    .keys()
    .filter((key) => key.startsWith(inProject))
    .at(-1);
  const from = before ?? (ofDocument === undefined ? undefined : uriAt(state, ofDocument));
  const folder = await chooseFolder('Choose the review folder of this project', from);
  if (folder === undefined) return undefined;
  await state.update(projectKey(root), folder.toString());
  // What was sent to the folder before is not missed in the new one.
  if (folder.toString() !== before?.toString()) await state.update(sentKey(root), undefined);
  return folder;
}

/** Asks for a folder for one document, which is then sent there and not to that of the project. */
export async function chooseDocumentFolder(
  state: vscode.Memento,
  root: vscode.Uri,
  document: vscode.Uri,
): Promise<vscode.Uri | undefined> {
  const shared = projectFolder(state, root);
  if (shared === undefined) return chooseProjectFolder(state, root);
  const name = document.path.split('/').pop() ?? '';
  const folder = await chooseFolder(
    `Choose a folder for ${name} only`,
    folderOf(state, root, document),
  );
  if (folder === undefined) return undefined;
  const own = folder.toString() === shared.toString() ? undefined : folder.toString();
  await state.update(ownKey(document), own);
  return folder;
}

export async function readIfThere(uri: vscode.Uri): Promise<Uint8Array | undefined> {
  try {
    return await vscode.workspace.fs.readFile(uri);
  } catch {
    return undefined;
  }
}

/** Where the file of a document is in a folder, whether it is there or not. */
export async function fileIn(
  folder: vscode.Uri,
  root: vscode.Uri,
  document: vscode.Uri,
  loaded: LoadedProject,
): Promise<vscode.Uri> {
  const name = await reviewFileName(loaded, posix.relative(root.path, document.path), (wanted) =>
    readIfThere(vscode.Uri.joinPath(folder, wanted)),
  );
  return vscode.Uri.joinPath(folder, name);
}

/** The documents that were sent from this computer, so that a file that is gone is missed. */
export const sentDocuments = (state: vscode.Memento, root: vscode.Uri): readonly string[] =>
  state.get<readonly string[]>(sentKey(root)) ?? [];

export async function rememberSent(
  state: vscode.Memento,
  root: vscode.Uri,
  path: string,
  sent: boolean,
): Promise<void> {
  const others = sentDocuments(state, root).filter((known) => known !== path);
  await state.update(sentKey(root), sent ? [...others, path] : others);
}

/** Forgets where the documents of a project are sent, as when the tutorial starts again (ADR 0222). */
export async function forgetReviewFolders(state: vscode.Memento, root: vscode.Uri): Promise<void> {
  const own = `stanza.pushFolder:${root.toString()}/`;
  const keys = state.keys().filter((key) => key.startsWith(own));
  for (const key of [projectKey(root), sentKey(root), ...keys]) await state.update(key, undefined);
}

/**
 * The Word files of the review folder of the project, and the file of each document that is sent
 * elsewhere. Of such a folder only that file is read, since the rest of it is not for review.
 */
export async function reviewFiles(
  state: vscode.Memento,
  root: vscode.Uri,
  loaded: LoadedProject,
): Promise<ReviewFile[]> {
  const uris = new Map<string, vscode.Uri>();
  const add = (uri: vscode.Uri): void => {
    uris.set(uri.toString(), uri);
  };
  const shared = projectFolder(state, root);
  if (shared !== undefined) {
    const entries = await vscode.workspace.fs.readDirectory(shared).then(
      (found) => found,
      () => [],
    );
    for (const [name, type] of entries) {
      if ((type & vscode.FileType.File) !== 0 && isReviewFileName(name)) {
        add(vscode.Uri.joinPath(shared, name));
      }
    }
  }
  for (const { path } of loaded.documents) {
    const document = uriInProject(root, path);
    const own = uriAt(state, ownKey(document));
    if (own === undefined || own.toString() === shared?.toString()) continue;
    const file = await fileIn(own, root, document, loaded);
    if (await isThere(file)) add(file);
  }
  return Promise.all(
    [...uris].map(async ([key, uri]) => ({
      key,
      name: uri.path.split('/').pop() ?? '',
      bytes: await readIfThere(uri),
    })),
  );
}

export const isThere = (uri: vscode.Uri): Promise<boolean> =>
  Promise.resolve(
    vscode.workspace.fs.stat(uri).then(
      () => true,
      () => false,
    ),
  );

/**
 * Asks for the address of the review folder in SharePoint and writes it into the project file, as
 * an edit that can be undone. The file is saved, unless it had changes of its own.
 */
export async function addReviewLink(root: vscode.Uri, current: string | undefined): Promise<void> {
  const answer = await vscode.window.showInputBox({
    title: 'SharePoint link of the review folder',
    prompt:
      'Open the folder in SharePoint, choose Copy link and paste it here. This is saved in keimeno.yaml, so that everyone who works on this project sees it.',
    placeHolder: 'https://',
    ignoreFocusOut: true,
    ...(current !== undefined ? { value: current } : {}),
    validateInput: (value) =>
      value.trim() === '' || isReviewFolderLink(value.trim())
        ? undefined
        : 'Paste the link from the browser. It starts with https://.',
  });
  const link = answer?.trim();
  if (link === undefined || link === '' || link === current) return;
  const file = await vscode.workspace.openTextDocument(uriInProject(root, PROJECT_FILE));
  const hadChanges = file.isDirty;
  const before = normalized(file.getText());
  const { types } = await readTypeFiles(storageOf(root));
  const edit = editReviewFolder(before, link, { types });
  if (!edit.ok) {
    void vscode.window.showErrorMessage(`Stanza: the link was not added. ${edit.message}`);
    return;
  }
  if (!(await replaceText(file, before, edit.text))) {
    void vscode.window.showErrorMessage(
      'Stanza: the link was not added, since keimeno.yaml changed meanwhile. Try again.',
    );
    return;
  }
  if (hadChanges || !(await file.save())) {
    void vscode.window.showInformationMessage(
      'Stanza: the link is in keimeno.yaml, which has changes that are not saved. Save it to keep them.',
    );
  }
}
