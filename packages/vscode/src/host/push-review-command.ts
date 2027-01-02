import * as vscode from 'vscode';
import { DOCUMENT_SUFFIX } from '@stanza/project';
import { activeFile } from './project-files.js';
import { pushDocument } from './review-round.js';

export const PUSH_REVIEW_COMMAND = 'stanza.pushReview';

/**
 * "Stanza: Send for Review" builds the document of the editor and writes it to the review folder of
 * the project (ADRs 0088, 0211), which is asked for the first time only.
 */
export function registerPushReview(state: vscode.Memento): vscode.Disposable {
  return vscode.commands.registerCommand(PUSH_REVIEW_COMMAND, async (target?: vscode.Uri) => {
    const document = target ?? activeFile();
    if (document === undefined || !document.path.endsWith(DOCUMENT_SUFFIX)) {
      void vscode.window.showErrorMessage('Stanza: open a Stanza document (.k.md) first.');
      return;
    }
    await pushDocument(state, document, 'remembered');
  });
}
