/**
 * Writing a new text into a file of the project that is not in front, as one edit through VS Code,
 * so that it can be undone there: for a record that moves (ADR 0185) or a value that changes in a
 * view (ADR 0191).
 */
import * as vscode from 'vscode';
import { lineEdit } from './line-diff.js';
import { applyOwnEdit } from './own-edits.js';
import { uriInProject } from './project-files.js';
import { normalized } from './review.js';

/**
 * Gives a file a new text. A file that had no other changes is saved, unless `keep` leaves that to
 * the caller; `keep` can also say why the file is not to be written. Says whether the file is saved
 * now, or why nothing was written.
 */
export async function writeInFile(
  root: vscode.Uri,
  path: string,
  text: string,
  keep?: (path: string, uri: vscode.Uri, dirty: boolean) => string | undefined,
): Promise<{ readonly saved: boolean } | { readonly refused: string }> {
  const uri = uriInProject(root, path);
  let document: vscode.TextDocument;
  try {
    document = await vscode.workspace.openTextDocument(uri);
  } catch {
    return { refused: `${path} cannot be opened.` };
  }
  const dirty = document.isDirty;
  const stop = keep?.(path, uri, dirty);
  if (stop !== undefined) return { refused: stop };
  const after = normalized(text);
  const edit = lineEdit(normalized(document.getText()), after);
  if (edit === undefined) return { saved: !dirty };
  const workspaceEdit = new vscode.WorkspaceEdit();
  workspaceEdit.replace(
    uri,
    new vscode.Range(edit.start.line, edit.start.character, edit.end.line, edit.end.character),
    edit.text,
  );
  if (!(await applyOwnEdit(uri, workspaceEdit, after))) {
    return { refused: `The edit of ${path} was not applied.` };
  }
  const saved = keep === undefined && !dirty && (await document.save());
  return { saved };
}
