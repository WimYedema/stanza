/**
 * "Stanza: Link" and "Stanza: Define Term" (ADR 0201), on the selected text of the editor in front,
 * and "Stanza: Paste as Plain Text" at its cursor.
 */
import * as vscode from 'vscode';
import { DOCUMENT_SUFFIX } from '@stanza/project';
import { activeFile } from './project-files.js';

export const MAKE_REFERENCE_COMMAND = 'stanza.makeReference';
export const DEFINE_TERM_COMMAND = 'stanza.defineTerm';
export const PASTE_TEXT_COMMAND = 'stanza.pasteAsText';

/** A command that asks the document in front for something its webview does with the selection. */
function registerOnDocument(
  command: string,
  request: (document: vscode.Uri) => void,
): vscode.Disposable {
  return vscode.commands.registerCommand(command, () => {
    const file = activeFile();
    if (file === undefined || !file.path.endsWith(DOCUMENT_SUFFIX)) {
      void vscode.window.showErrorMessage('Stanza: open a Stanza document (.stanza.md) first.');
      return;
    }
    request(file);
  });
}

/**
 * "Stanza: Link" opens the list of what a link can go to (ADR 0069, ADR 0201). It is also in the
 * context menu of the editor, where the webview has no menu of its own. The command keeps the name
 * it had as "Make Reference", so that a key somebody gave it still works.
 */
export function registerMakeReference(request: (document: vscode.Uri) => void): vscode.Disposable {
  return registerOnDocument(MAKE_REFERENCE_COMMAND, request);
}

/** "Stanza: Define Term" makes the selected text a new term (ADR 0158, ADR 0201). */
export function registerDefineTerm(request: (document: vscode.Uri) => void): vscode.Disposable {
  return registerOnDocument(DEFINE_TERM_COMMAND, request);
}

/**
 * "Stanza: Paste as Plain Text" (ADR 0197, B-543). VS Code keeps Ctrl+Shift+V from the page of an
 * editor and has no command for it there, so the host reads the clipboard.
 */
export function registerPasteText(
  request: (document: vscode.Uri, text: string) => void,
): vscode.Disposable {
  return registerOnDocument(PASTE_TEXT_COMMAND, (document) => {
    void vscode.env.clipboard.readText().then((text) => {
      if (text !== '') request(document, text);
    });
  });
}
