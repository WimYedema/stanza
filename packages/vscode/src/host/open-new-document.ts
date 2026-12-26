/** Opens a document that was just made, also when its folder must be opened first (ADR 0196). */
import * as vscode from 'vscode';
import { EDIT_STYLES_COMMAND } from './edit-styles-command.js';
import { uriInProject } from './project-files.js';

/** Where the document that waits for its folder is kept, across the windows of VS Code. */
const WAITING = 'stanza.waitingDocument';

export interface NewDocumentPlace {
  /** The root of the project. */
  readonly folder: vscode.Uri;
  /** The document, relative to the root. */
  readonly document: string;
  /** Open the style editor in front of the document. */
  readonly styles?: boolean;
}

interface Waiting {
  readonly folder: string;
  readonly document: string;
  readonly styles: boolean;
}

async function show({ folder, document, styles }: NewDocumentPlace): Promise<void> {
  const uri = uriInProject(folder, document);
  await vscode.commands.executeCommand('vscode.openWith', uri, 'stanza.editor');
  // Given by the document, so that Back to document leads to it (ADR 0107).
  if (styles === true) {
    await vscode.commands.executeCommand(EDIT_STYLES_COMMAND, { from: uri.toString() });
  }
}

/**
 * Opens the document. A document outside the window has no project there (ADR 0025), so its folder
 * is opened, in a window of its own unless this one is empty, and the document waits for it.
 */
export async function openNewDocument(
  state: vscode.Memento,
  place: NewDocumentPlace,
): Promise<void> {
  if (vscode.workspace.getWorkspaceFolder(place.folder) !== undefined) return show(place);
  const waiting: Waiting = {
    folder: place.folder.toString(),
    document: place.document,
    styles: place.styles === true,
  };
  await state.update(WAITING, waiting);
  await vscode.commands.executeCommand('vscode.openFolder', place.folder, {
    forceNewWindow: (vscode.workspace.workspaceFolders ?? []).length > 0,
  });
}

/** Opens the document that waited for the folder of this window, once. */
export async function openWaitingDocument(state: vscode.Memento): Promise<void> {
  const waiting = state.get<Waiting>(WAITING);
  if (waiting === undefined) return;
  const folder = (vscode.workspace.workspaceFolders ?? []).find(
    ({ uri }) => uri.toString() === waiting.folder,
  );
  if (folder === undefined) return;
  await state.update(WAITING, undefined);
  await show({ folder: folder.uri, document: waiting.document, styles: waiting.styles });
}
