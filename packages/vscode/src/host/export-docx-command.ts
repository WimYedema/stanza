import * as vscode from 'vscode';
import { DOCUMENT_SUFFIX } from '@stanza/project';
import type { ExportOnSave } from './export-on-save.js';
import { activeFile, findRoot } from './project-files.js';

export const EXPORT_DOCX_COMMAND = 'stanza.exportDocx';

/**
 * "Stanza: Export DOCX" writes the DOCX of the document as it is open, saved or not, as a save does
 * (ADR 0032). The top bar's Export DOCX passes the document (item 271); the palette uses the editor
 * in front. What went wrong is in the status bar and the Problems panel, as for a save.
 */
export function registerExportDocx(exporter: ExportOnSave): vscode.Disposable {
  return vscode.commands.registerCommand(EXPORT_DOCX_COMMAND, async (target?: vscode.Uri) => {
    const document = target ?? activeFile();
    if (document === undefined || !document.path.endsWith(DOCUMENT_SUFFIX)) {
      void vscode.window.showErrorMessage('Stanza: open a Stanza document (.stanza.md) first.');
      return;
    }
    if ((await findRoot(document)) === undefined) {
      void vscode.window.showErrorMessage(
        'Stanza: this document is not in a project. Add a stanza.yaml file above it.',
      );
      return;
    }
    const written = await exporter.exportNow(document, true);
    if (written === undefined) return;
    const local =
      vscode.env.remoteName === undefined && vscode.env.uiKind === vscode.UIKind.Desktop;
    const open = 'Open in Word';
    const answer = await vscode.window.showInformationMessage(
      `Stanza: exported ${vscode.workspace.asRelativePath(written)}`,
      ...(local ? [open] : []),
    );
    if (answer === open && !(await vscode.env.openExternal(written))) {
      void vscode.window.showErrorMessage(
        `Stanza: the DOCX could not be opened: ${vscode.workspace.asRelativePath(written)}`,
      );
    }
  });
}
