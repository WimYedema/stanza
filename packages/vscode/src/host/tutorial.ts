/**
 * The tutorial of Stanza (ADR 0222): its files, the folder they are written into, and what VS Code
 * remembers of it.
 */
import { homedir } from 'node:os';
import * as vscode from 'vscode';
import { PROJECT_FILE } from '@stanza/project';
import { replaceText } from './declare-variant.js';
import { storageOf, uriInProject } from './project-files.js';
import { canOpenInWord } from './open-in-word-command.js';
import { namesIn } from './project-place.js';
import { normalized } from './review.js';
import { forgetReviewFolders, isThere, readIfThere } from './review-folder.js';

export const TUTORIAL_FOLDER = 'Stanza tutorial';
export const FIRST_PART = 'documents/learn-stanza.k.md';
const REVIEW_PART = 'documents/get-comments-from-word.k.md';
const STYLESHEET = 'styles/tutorial.yaml';
const TUTORIAL_FILES = [
  PROJECT_FILE,
  STYLESHEET,
  'assets/mark-header.png',
  REVIEW_PART,
  FIRST_PART,
] as const;
const REVIEWS = 'reviews';

const decoder = new TextDecoder();

/** A file as it comes with the extension; on a Mac the keys in its text are those of a Mac. */
async function shipped(extension: vscode.Uri, path: string): Promise<Uint8Array> {
  const bytes = await vscode.workspace.fs.readFile(
    uriInProject(vscode.Uri.joinPath(extension, 'media', 'tutorial'), path),
  );
  if (process.platform !== 'darwin' || !path.endsWith('.k.md')) return bytes;
  return new TextEncoder().encode(decoder.decode(bytes).replaceAll('**Ctrl', '**Cmd'));
}

/** Whether a folder holds the tutorial: its project file names the stylesheet of the tutorial. */
export async function isTutorial(folder: vscode.Uri): Promise<boolean> {
  const bytes = await readIfThere(uriInProject(folder, PROJECT_FILE));
  return bytes !== undefined && decoder.decode(bytes).includes(`'${STYLESHEET}'`);
}

/** Writes the files of the tutorial that are not in the folder, and leaves the others as they are. */
export async function writeTutorial(extension: vscode.Uri, folder: vscode.Uri): Promise<void> {
  const storage = storageOf(folder);
  for (const path of TUTORIAL_FILES) {
    if (await isThere(uriInProject(folder, path))) continue;
    await storage.writeFile(path, await shipped(extension, path));
  }
}

/** The Documents folder, or the home folder where there is none of that name. */
export async function usualPlace(): Promise<vscode.Uri> {
  const home = vscode.Uri.file(homedir());
  const documents = vscode.Uri.joinPath(home, 'Documents');
  return (await isThere(documents)) ? documents : home;
}

/**
 * The folder for the tutorial in another one: the one that has it, else the first of `Stanza
 * tutorial`, `Stanza tutorial 2` and so on that is free or empty.
 */
export async function tutorialIn(parent: vscode.Uri): Promise<vscode.Uri> {
  for (let n = 1; ; n++) {
    const name = n === 1 ? TUTORIAL_FOLDER : `${TUTORIAL_FOLDER} ${String(n)}`;
    const folder = vscode.Uri.joinPath(parent, name);
    if (!(await isThere(folder)) || (await isTutorial(folder))) return folder;
    if ((await namesIn(folder)).length === 0) return folder;
  }
}

/** A name for a new folder beside the tutorial, for what it held before it started again. */
async function folderForOld(folder: vscode.Uri): Promise<vscode.Uri> {
  for (let n = 1; ; n++) {
    const number = n === 1 ? '' : ` ${String(n)}`;
    const old = folder.with({ path: `${folder.path} (before starting again${number})` });
    if (!(await isThere(old))) return old;
  }
}

/**
 * Puts files of the tutorial back as they came. What they held goes to the recycle bin, in a folder
 * of its own. Returns that folder when there is no recycle bin for it, so that it stays.
 */
export async function startAgain(
  context: Pick<vscode.ExtensionContext, 'extensionUri' | 'workspaceState' | 'globalState'>,
  folder: vscode.Uri,
  document?: string,
): Promise<vscode.Uri | undefined> {
  const paths =
    document === undefined
      ? [FIRST_PART, REVIEW_PART, STYLESHEET]
      : document === FIRST_PART
        ? [FIRST_PART, STYLESHEET]
        : [document];
  const storage = storageOf(folder);
  const old = await folderForOld(folder);
  const keep = async (path: string, bytes: Uint8Array): Promise<void> => {
    await storageOf(old).writeFile(path, bytes);
  };
  let kept = false;
  if (paths.includes(REVIEW_PART)) {
    // The comments that came in are of the text that goes.
    for (const { name, directory } of await storage.list(REVIEWS).catch(() => [])) {
      if (directory) continue;
      const uri = uriInProject(folder, `${REVIEWS}/${name}`);
      await keep(`${REVIEWS}/${name}`, await vscode.workspace.fs.readFile(uri));
      kept = true;
      await vscode.workspace.fs.delete(uri);
    }
    await forgetReviewFolders(context.workspaceState, folder);
  }
  for (const path of paths) {
    const fresh = await shipped(context.extensionUri, path);
    const uri = uriInProject(folder, path);
    if (!(await isThere(uri))) {
      await storage.writeFile(path, fresh);
      continue;
    }
    const file = await vscode.workspace.openTextDocument(uri);
    const before = normalized(file.getText());
    const after = normalized(decoder.decode(fresh));
    if (before === after) continue;
    await keep(path, new TextEncoder().encode(before));
    kept = true;
    if (!(await replaceText(file, before, after)) || !(await file.save())) {
      throw new Error(`${path} could not be replaced. What it held is in ${old.fsPath}.`);
    }
  }
  if (paths.includes(FIRST_PART)) {
    await rememberWordFile(context.globalState, uriInProject(folder, FIRST_PART), false);
  }
  if (!kept) return undefined;
  try {
    await vscode.workspace.fs.delete(old, { recursive: true, useTrash: true });
    return undefined;
  } catch {
    return old;
  }
}

const WORD_FILES = 'stanza.tutorialWordFiles';

/** Whether a document is the first part of a tutorial, by its path; its text says so for sure. */
export const isFirstPart = (document: vscode.Uri): boolean =>
  document.path.endsWith(`/${FIRST_PART}`);

/** Whether the Word file of the tutorial was opened, which no file of it tells. */
export const wordFileOpened = (state: vscode.Memento, document: vscode.Uri): boolean =>
  (state.get<readonly string[]>(WORD_FILES) ?? []).includes(document.toString());

export async function rememberWordFile(
  state: vscode.Memento,
  document: vscode.Uri,
  opened: boolean,
): Promise<void> {
  const own = document.toString();
  const others = (state.get<readonly string[]>(WORD_FILES) ?? []).filter((uri) => uri !== own);
  await state.update(WORD_FILES, opened ? [...others, own] : others);
}

/**
 * Remembers that the Word file of the tutorial was opened, and tells it. Where Word cannot be
 * started, as in a remote window, saving the document counts, since that writes the file; a save
 * that VS Code makes by itself after each change does not.
 */
export function followWordFile(
  state: vscode.Memento,
  changed: (document: vscode.Uri) => void,
): vscode.Disposable & { readonly opened: (document: vscode.Uri) => void } {
  const opened = (document: vscode.Uri): void => {
    if (!isFirstPart(document) || wordFileOpened(state, document)) return;
    void rememberWordFile(state, document, true).then(() => {
      changed(document);
    });
  };
  const saves = vscode.workspace.onWillSaveTextDocument(({ document, reason }) => {
    if (reason === vscode.TextDocumentSaveReason.Manual && !canOpenInWord()) opened(document.uri);
  });
  return {
    opened,
    dispose: () => {
      saves.dispose();
    },
  };
}
