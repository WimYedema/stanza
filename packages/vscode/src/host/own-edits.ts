import * as vscode from 'vscode';
import { normalized } from './review.js';

/**
 * The edits Stanza makes itself in open files, told from those of another editor or a tool: only
 * the latter are marked in the document editor as changed from outside (ADR 0062, B-488).
 */

/** The text each file has after the edits of Stanza that VS Code is applying to it. */
const applying = new Map<string, string[]>();

/**
 * Applies an edit that Stanza makes in one file, which then has the text `after`, and says whether
 * VS Code applied it.
 */
export async function applyOwnEdit(
  uri: vscode.Uri,
  edit: vscode.WorkspaceEdit,
  after: string,
): Promise<boolean> {
  const key = uri.toString();
  const texts = applying.get(key) ?? [];
  applying.set(key, texts);
  texts.push(after);
  try {
    return await vscode.workspace.applyEdit(edit);
  } finally {
    texts.splice(texts.indexOf(after), 1);
    if (texts.length === 0) applying.delete(key);
  }
}

/** Whether a change that VS Code tells of is Stanza's own: it tells of one while it applies it. */
export const isOwnEdit = (document: vscode.TextDocument): boolean =>
  applying.get(document.uri.toString())?.includes(normalized(document.getText())) === true;
