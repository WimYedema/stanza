/**
 * Moving a record of a set in the document that it is a section or a row of (ADR 0185), for the data
 * editor and the outline.
 */
import * as vscode from 'vscode';
import {
  moveRecord,
  type LoadedProject,
  type RecordAnswer,
  type RecordMove,
} from '@stanza/project';
import { lineEdit } from './line-diff.js';
import { applyOwnEdit } from './own-edits.js';
import { storageOf, uriInProject } from './project-files.js';
import { normalized } from './review.js';

/**
 * Moves a record in the document it is in, as one edit through VS Code, so that it can be undone
 * there. The text is taken as it is open, saved or not. A document that had no other changes is
 * saved, unless `keep` leaves that to the caller. Gives the path of the document and the place of
 * the record, or why nothing moved.
 */
export async function moveInDocument(
  root: vscode.Uri,
  project: LoadedProject,
  move: RecordMove,
  keep?: (path: string, uri: vscode.Uri, dirty: boolean) => string | undefined,
): Promise<{ readonly path: string; readonly place: number } | { readonly refused: string }> {
  const disk = storageOf(root);
  const open = (path: string): string | undefined => {
    const uri = uriInProject(root, path).toString();
    const document = vscode.workspace.textDocuments.find((each) => each.uri.toString() === uri);
    return document?.isDirty === true ? normalized(document.getText()) : undefined;
  };
  const answer: RecordAnswer = await moveRecord(
    project,
    {
      ...disk,
      readText: (path) => {
        const text = open(path);
        return text === undefined ? disk.readText(path) : Promise.resolve(text);
      },
    },
    move,
  );
  if (answer.outcome === 'refused') return { refused: answer.message };
  const { path, place } = answer;
  // Only the document of the record: a written view of it is brought up to date by Format.
  const changed = answer.files.find((file) => file.path === path);
  if (changed === undefined) return { path, place };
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
  const after = normalized(changed.text);
  const edit = lineEdit(normalized(document.getText()), after);
  if (edit === undefined) return { path, place };
  const workspaceEdit = new vscode.WorkspaceEdit();
  workspaceEdit.replace(
    uri,
    new vscode.Range(edit.start.line, edit.start.character, edit.end.line, edit.end.character),
    edit.text,
  );
  if (!(await applyOwnEdit(uri, workspaceEdit, after))) {
    return { refused: `The edit of ${path} was not applied.` };
  }
  if (keep === undefined && !dirty) await document.save();
  return { path, place };
}
