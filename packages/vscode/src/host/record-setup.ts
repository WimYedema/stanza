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
  const document = await vscode.workspace.openTextDocument(uriInProject(root, PROJECT_FILE));
  if (document.isDirty) {
    return `${PROJECT_FILE} has changes that are not saved. Save or undo them first.`;
  }
  const before = normalized(document.getText());
  const edit = change(before);
  if (!edit.ok) return edit.message;
  if (!(await replaceText(document, before, edit.text))) {
    return `${PROJECT_FILE} could not be changed.`;
  }
  if (!(await document.save())) return `${PROJECT_FILE} was changed but could not be saved.`;
  return undefined;
}
