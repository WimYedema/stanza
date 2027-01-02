import * as vscode from 'vscode';
import { PROJECT_FILE } from '@stanza/project';
import { parseDataSelection, type DataSelection } from '../shared/data-protocol.js';
import { DataEditorProvider, requestDataOrigin, requestDataSelection } from './data-provider.js';
import {
  activeFile,
  findRoot,
  pickedProjectFile,
  projectRoot,
  uriInProject,
} from './project-files.js';

export const OPEN_DATA_EDITOR_COMMAND = 'stanza.openDataEditor';
export const PROJECT_SETTINGS_COMMAND = 'stanza.projectSettings';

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
  return vscode.Disposable.from(
    vscode.commands.registerCommand(OPEN_DATA_EDITOR_COMMAND, async (argument?: unknown) => {
      const origin = originOf(argument);
      const from = origin ?? activeFile() ?? (await pickedProjectFile());
      await open(
        from === undefined ? undefined : await findRoot(from),
        parseDataSelection(argument),
        origin,
      );
    }),
    // "Stanza: Project Settings" (ADR 0215): from a document, a project in the Stanza view, or
    // the palette.
    vscode.commands.registerCommand(PROJECT_SETTINGS_COMMAND, async (argument?: unknown) => {
      const origin = originOf(argument);
      const from = origin ?? activeFile();
      const root =
        rootOf(argument) ??
        (from === undefined ? undefined : await findRoot(from)) ??
        (await projectRoot());
      const setting =
        typeof argument === 'object' && argument !== null && 'setting' in argument
          ? argument.setting
          : undefined;
      await open(root, parseDataSelection({ view: 'project', setting }), origin);
    }),
  );
}

/** The root of a project in the Stanza view, whose menu gives its item. */
const rootOf = (value: unknown): vscode.Uri | undefined =>
  typeof value === 'object' && value !== null && 'root' in value && value.root instanceof vscode.Uri
    ? value.root
    : undefined;

/** Opens the data editor of the project at `root`, at the selection. */
async function open(
  root: vscode.Uri | undefined,
  selection: DataSelection | undefined,
  origin: vscode.Uri | undefined,
): Promise<void> {
  if (root === undefined) {
    void vscode.window.showErrorMessage(
      `Stanza: there is no project here. Open a folder that has a ${PROJECT_FILE} file.`,
    );
    return;
  }
  const uri = uriInProject(root, PROJECT_FILE);
  if (selection !== undefined) requestDataSelection(uri, selection);
  requestDataOrigin(uri, origin);
  await vscode.commands.executeCommand('vscode.openWith', uri, DataEditorProvider.viewType);
}
