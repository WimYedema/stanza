import * as vscode from 'vscode';
import type { DataEdit } from '@stanza/format';
import { PROJECT_FILE } from '@stanza/project';
import { replaceText } from './declare-variant.js';
import { uriInProject } from './project-files.js';
import { normalized } from './review.js';

/**
 * Records set up from the document (ADR 0127): Add field and Create data set write `stanza.yaml`
 * with the text edits of ADR 0114 and save it, since the project is read from the files on disk.
 * They refuse while the file has unsaved changes, which saving would keep along with theirs.
 */

/** Edits and saves the project file; the reason when it does not. */
export async function writeProjectFile(
  root: vscode.Uri,
  change: (text: string) => DataEdit,
): Promise<string | undefined> {
  const written = await writeProjectFileKept(root, change);
  return 'refused' in written ? written.refused : undefined;
}

/**
 * Edits and saves the project file, and gives its text before and after, so that the change can be
 * taken back (ADR 0145); the reason when it does not.
 */
export async function writeProjectFileKept(
  root: vscode.Uri,
  change: (text: string) => DataEdit,
): Promise<{ readonly refused: string } | { readonly before: string; readonly after: string }> {
  const document = await vscode.workspace.openTextDocument(uriInProject(root, PROJECT_FILE));
  if (document.isDirty) {
    return { refused: `${PROJECT_FILE} has changes that are not saved. Save or undo them first.` };
  }
  const before = normalized(document.getText());
  const edit = change(before);
  if (!edit.ok) return { refused: edit.message };
  if (!(await replaceText(document, before, edit.text))) {
    return { refused: `${PROJECT_FILE} could not be changed.` };
  }
  if (!(await document.save())) {
    return { refused: `${PROJECT_FILE} was changed but could not be saved.` };
  }
  return { before, after: edit.text };
}

/**
 * Puts back the project file as it was before a change, when it is still as the change left it and
 * has no unsaved changes; the reason when it does not.
 */
export async function restoreProjectFile(
  root: vscode.Uri,
  written: { readonly before: string; readonly after: string },
): Promise<string | undefined> {
  const document = await vscode.workspace.openTextDocument(uriInProject(root, PROJECT_FILE));
  const now = normalized(document.getText());
  if (document.isDirty || now !== written.after) {
    return `${PROJECT_FILE} changed since; change it back by hand.`;
  }
  if (!(await replaceText(document, now, written.before)) || !(await document.save())) {
    return `${PROJECT_FILE} could not be changed back.`;
  }
  return undefined;
}
