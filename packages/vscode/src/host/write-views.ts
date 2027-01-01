import * as vscode from 'vscode';
import { parseDocument, serializeDocument } from '@stanza/format';
import { viewData, writeDocumentViews, type LoadedProject } from '@stanza/project';
import { replaceText } from './declare-variant.js';
import { lineEdit } from './line-diff.js';
import { noteSavedRows } from './own-edits.js';
import type { ProjectDiagnostics } from './project-diagnostics.js';
import { findRoot } from './project-files.js';
import { normalized } from './review.js';

export const WRITE_VIEWS_COMMAND = 'stanza.writeViews';

export type WrittenViews =
  | { readonly kind: 'changed'; readonly text: string }
  | { readonly kind: 'unchanged' }
  /** The document does not parse cleanly, or is not in normal form. */
  | { readonly kind: 'refused' };

/**
 * The text of a document with the rows of its views written under them (ADR 0120), from the data
 * of the project as it was read. A document that does not parse cleanly, or is not in normal
 * form, is refused: writing it would change more than its views.
 */
export function writtenViewsText(text: string, file: string, loaded: LoadedProject): WrittenViews {
  const before = normalized(text);
  const parsed = parseDocument(before);
  if (parsed.diagnostics.length > 0 || serializeDocument(parsed.document) !== before) {
    return { kind: 'refused' };
  }
  const values = loaded.stylesheet?.values;
  const after = serializeDocument(
    writeDocumentViews(parsed.document, file, viewData(loaded.data), values),
  );
  return after === before ? { kind: 'unchanged' } : { kind: 'changed', text: after };
}

/** The path of a document in its project, as the loader names it. */
const fileOf = (root: vscode.Uri, uri: vscode.Uri): string => uri.path.slice(root.path.length + 1);

/**
 * Writes the rows of the views of a document when it is saved, from the project as last read, and
 * offers the same as the fix of `view-out-of-date`.
 */
export function registerWriteViews(diagnostics: ProjectDiagnostics): vscode.Disposable[] {
  return [
    vscode.workspace.onWillSaveTextDocument((event) => {
      const { document } = event;
      if (!document.uri.path.endsWith('.stanza.md') || !document.getText().includes('stanza-view'))
        return;
      event.waitUntil(
        (async (): Promise<vscode.TextEdit[]> => {
          const root = await findRoot(document.uri);
          const loaded = root === undefined ? undefined : diagnostics.current(root);
          if (root === undefined || loaded === undefined) return [];
          const before = normalized(document.getText());
          const after = writtenViewsText(before, fileOf(root, document.uri), loaded);
          const edit = after.kind === 'changed' ? lineEdit(before, after.text) : undefined;
          if (edit === undefined || after.kind !== 'changed') return [];
          noteSavedRows(document.uri, after.text);
          const range = new vscode.Range(
            edit.start.line,
            edit.start.character,
            edit.end.line,
            edit.end.character,
          );
          return [vscode.TextEdit.replace(range, edit.text)];
        })(),
      );
    }),
    vscode.commands.registerCommand(WRITE_VIEWS_COMMAND, async (uri: unknown) => {
      if (!(uri instanceof vscode.Uri)) return;
      const root = await findRoot(uri);
      if (root === undefined) {
        await vscode.window.showErrorMessage('Stanza: no project found for this document.');
        return;
      }
      const loaded = await diagnostics.refresh(root);
      const document =
        vscode.workspace.textDocuments.find((open) => open.uri.toString() === uri.toString()) ??
        (await vscode.workspace.openTextDocument(uri));
      const before = normalized(document.getText());
      const after = writtenViewsText(before, fileOf(root, uri), loaded);
      if (after.kind === 'unchanged') return;
      if (after.kind === 'refused') {
        await vscode.window.showErrorMessage(
          'Stanza: the views could not be written; format the document first, or fix its syntax.',
        );
        return;
      }
      if (!(await replaceText(document, before, after.text))) {
        await vscode.window.showErrorMessage('Stanza: the rows of the views were not written.');
        return;
      }
      await diagnostics.refresh(root);
    }),
  ];
}
