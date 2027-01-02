import * as vscode from 'vscode';
import {
  editProjectFiles,
  type DataStep,
  type ProjectFiles,
  type ProjectFilesEdit,
} from '@stanza/format';
import { PROJECT_FILE, TYPES_FOLDER, typeFilePath } from '@stanza/project';
import { replaceText } from './declare-variant.js';
import { storageOf, uriInProject } from './project-files.js';
import { normalized } from './review.js';

/**
 * Records set up from the document (ADR 0127): Add field, Create data set and Set column types
 * write `keimeno.yaml` and the files of record types of their own (ADR 0151) with the text edits of
 * ADR 0114, and save them, since the project is read from the files on disk. They refuse while a
 * file they change has unsaved changes, which saving would keep along with theirs.
 */

const SUFFIX = '.yaml';

/**
 * The text of `keimeno.yaml` and of the type files of a project: as `open` gives it, such as a
 * file open with changes, or else as it is on disk.
 */
export async function readProjectFiles(
  root: vscode.Uri,
  open: (path: string) => string | undefined = () => undefined,
): Promise<ProjectFiles> {
  const storage = storageOf(root);
  const read = async (path: string): Promise<string> =>
    normalized(open(path) ?? (await storage.readText(path)));
  let names: string[] = [];
  try {
    names = (await storage.list(TYPES_FOLDER))
      .filter((entry) => !entry.directory && entry.name.endsWith(SUFFIX))
      .map((entry) => entry.name.slice(0, -SUFFIX.length));
  } catch {
    // A project without types/ has no type files.
  }
  const types = new Map<string, string>();
  for (const name of names) {
    try {
      types.set(name, await read(typeFilePath(name)));
    } catch {
      // A file that cannot be read is reported when the project is loaded.
    }
  }
  return { project: await read(PROJECT_FILE), types };
}

/** A file an edit changes or makes, with its text before (undefined when it is made) and after. */
export interface WrittenFile {
  readonly path: string;
  readonly before: string | undefined;
  readonly after: string;
}

/** The files an edit changes or makes: `keimeno.yaml` first, then the type files. */
export function changedFiles(
  files: ProjectFiles,
  edit: Extract<ProjectFilesEdit, { ok: true }>,
): WrittenFile[] {
  return [
    ...(edit.project === files.project
      ? []
      : [{ path: PROJECT_FILE, before: files.project, after: edit.project }]),
    ...[...edit.types].map(([name, after]) => ({
      path: typeFilePath(name),
      before: files.types.get(name),
      after,
    })),
  ];
}

/**
 * Edits and saves the project's files, and gives each one's text before and after, so that the
 * change can be taken back (ADR 0145); the reason when it does not. A type in `replacing`, which
 * nothing uses, as a change taken back with Ctrl+Z leaves it, is written again in its file rather
 * than refused as there already (B-441).
 */
export async function writeProjectFilesKept(
  root: vscode.Uri,
  steps: (files: ProjectFiles) => readonly DataStep[],
  replacing?: string,
): Promise<{ readonly refused: string } | { readonly files: readonly WrittenFile[] }> {
  const dirty = (path: string): boolean =>
    vscode.workspace.textDocuments.some(
      (document) =>
        document.isDirty && document.uri.toString() === uriInProject(root, path).toString(),
    );
  let files: ProjectFiles;
  try {
    files = await readProjectFiles(root);
  } catch {
    return { refused: `${PROJECT_FILE} could not be read.` };
  }
  const base =
    replacing === undefined || !files.types.has(replacing)
      ? files
      : { ...files, types: new Map([...files.types].filter(([name]) => name !== replacing)) };
  const edit = editProjectFiles(base, steps(base));
  if (!edit.ok) return { refused: edit.message };
  const changed = changedFiles(files, edit);
  const unsaved = changed.find((file) => dirty(file.path));
  if (unsaved !== undefined) {
    return { refused: `${unsaved.path} has changes that are not saved. Save or undo them first.` };
  }
  const written: WrittenFile[] = [];
  for (const file of changed) {
    const reason = await writeFile(root, file);
    if (reason !== undefined) {
      const done = written.map((each) => each.path).join(', ');
      return { refused: done === '' ? reason : `${reason} ${done} changed.` };
    }
    written.push(file);
  }
  return { files: written };
}

/** Writes a file of the project and saves it; the reason when it does not. */
async function writeFile(root: vscode.Uri, file: WrittenFile): Promise<string | undefined> {
  const uri = uriInProject(root, file.path);
  if (file.before === undefined) {
    try {
      await vscode.workspace.fs.createDirectory(uriInProject(root, TYPES_FOLDER));
      await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(file.after));
    } catch {
      return `${file.path} could not be made.`;
    }
    return undefined;
  }
  const document = await vscode.workspace.openTextDocument(uri);
  if (!(await replaceText(document, normalized(document.getText()), file.after))) {
    return `${file.path} could not be changed.`;
  }
  if (!(await document.save())) return `${file.path} was changed but could not be saved.`;
  return undefined;
}

/**
 * Writes files again that were put back as they were before a change: those still as they were
 * then, with no unsaved changes. The reason when one cannot be.
 */
export async function writeAgain(
  root: vscode.Uri,
  written: readonly WrittenFile[],
): Promise<string | undefined> {
  const now = await readProjectFiles(root);
  for (const file of written) {
    const text =
      file.path === PROJECT_FILE
        ? now.project
        : [...now.types].find(([name]) => typeFilePath(name) === file.path)?.[1];
    if (text === file.after) continue;
    if (text !== file.before) return `${file.path} changed since; change it by hand.`;
    const reason = await writeFile(root, file);
    if (reason !== undefined) return reason;
  }
  return undefined;
}

/**
 * Puts back the project's files as they were before a change: those still as the change left them,
 * with no unsaved changes; a file it made is removed. The reason when one cannot be.
 */
export async function restoreProjectFiles(
  root: vscode.Uri,
  written: readonly WrittenFile[],
): Promise<string | undefined> {
  const kept: string[] = [];
  for (const file of written) {
    const uri = uriInProject(root, file.path);
    let document: vscode.TextDocument;
    try {
      document = await vscode.workspace.openTextDocument(uri);
    } catch {
      // A file that is gone already needs no taking back, when the change made it.
      if (file.before !== undefined) kept.push(file.path);
      continue;
    }
    const now = normalized(document.getText());
    if (document.isDirty || now !== file.after) {
      kept.push(file.path);
    } else if (file.before === undefined) {
      try {
        await vscode.workspace.fs.delete(uri);
      } catch {
        kept.push(file.path);
      }
    } else if (!(await replaceText(document, now, file.before)) || !(await document.save())) {
      kept.push(file.path);
    }
  }
  return kept.length === 0
    ? undefined
    : `${kept.join(', ')} changed since; change it back by hand.`;
}
