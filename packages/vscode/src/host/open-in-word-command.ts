import * as vscode from 'vscode';
import { DOCUMENT_SUFFIX } from '@stanza/project';
import type { ExportOnSave } from './export-on-save.js';
import { findRoot, activeFile } from './project-files.js';

export const OPEN_IN_WORD_COMMAND = 'stanza.openInWord';

/** Whether this window is on the computer itself; a remote or web window has no program to start. */
export const canOpenInWord = (): boolean =>
  vscode.env.remoteName === undefined && vscode.env.uiKind === vscode.UIKind.Desktop;

/**
 * "Stanza: Open in Word" exports the document as it is open, saved or not, and opens its DOCX with
 * the program of the system. The title bar passes the document; the palette uses the editor in front.
 * `written` is told of the document once its DOCX is there.
 */
export function registerOpenInWord(
  exporter: ExportOnSave,
  written?: (document: vscode.Uri) => void,
): vscode.Disposable {
  return vscode.commands.registerCommand(OPEN_IN_WORD_COMMAND, async (target?: vscode.Uri) => {
    if (!canOpenInWord()) {
      void vscode.window.showErrorMessage(
        'Stanza: Open in Word works in a local VS Code window only. Open the exported DOCX from the build folder yourself.',
      );
      return;
    }
    const document = target ?? activeFile();
    if (document === undefined || !document.path.endsWith(DOCUMENT_SUFFIX)) {
      void vscode.window.showErrorMessage('Stanza: open a Stanza document (.k.md) first.');
      return;
    }
    if ((await findRoot(document)) === undefined) {
      void vscode.window.showErrorMessage(
        'Stanza: this document is not in a project. Add a keimeno.yaml file above it.',
      );
      return;
    }
    const docx = await exporter.exportNow(document, true);
    if (docx === undefined) return;
    written?.(document);
    if (!(await vscode.env.openExternal(docx))) {
      void vscode.window.showErrorMessage(
        `Stanza: the DOCX was written but could not be opened: ${vscode.workspace.asRelativePath(docx)}`,
      );
    }
  });
}
