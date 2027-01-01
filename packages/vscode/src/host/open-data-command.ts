import * as vscode from 'vscode';
import { PROJECT_FILE } from '@stanza/project';
import { parseDataSelection } from '../shared/data-protocol.js';
import { DataEditorProvider, requestDataOrigin, requestDataSelection } from './data-provider.js';
import { activeFile, findRoot, pickedProjectFile, uriInProject } from './project-files.js';

export const OPEN_DATA_EDITOR_COMMAND = 'stanza.openDataEditor';

/** The document editor the command was given by, for Back to document. */
function originOf(value: unknown): vscode.Uri | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const from = (value as { from?: unknown }).from;
  return typeof from === 'string' ? vscode.Uri.parse(from) : undefined;
}

/**
 * "Stanza: Open Data Editor" opens the data editor (ADR 0114) of the project of the file in front.
 * Given a set or a record type, as the document editor gives it from a typed table, a form or a
 * view, it shows that one, and offers Back to document.
 */
export function registerOpenDataEditor(): vscode.Disposable {
  return vscode.commands.registerCommand(OPEN_DATA_EDITOR_COMMAND, async (argument?: unknown) => {
    const origin = originOf(argument);
    const from = origin ?? activeFile() ?? (await pickedProjectFile());
    const root = from === undefined ? undefined : await findRoot(from);
    if (root === undefined) {
      void vscode.window.showErrorMessage(
        `Stanza: there is no project here. Open a folder that has a ${PROJECT_FILE} file.`,
      );
      return;
    }
    const uri = uriInProject(root, PROJECT_FILE);
    const selection = parseDataSelection(argument);
    if (selection !== undefined) requestDataSelection(uri, selection);
    requestDataOrigin(uri, origin);
    await vscode.commands.executeCommand('vscode.openWith', uri, DataEditorProvider.viewType);
  });
}
