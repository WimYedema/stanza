import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import { createProject } from '@stanza/project';
import { folderName, storageOf } from './project-files.js';
import {
  existingFilesMessage,
  pickFolder,
  refuseOldProject,
  tellAgentInstructions,
} from './project-place.js';
import { openNewDocument } from './open-new-document.js';
import { reasonOf } from './errors.js';

export const NEW_PROJECT_COMMAND = 'stanza.newProject';

/**
 * "Stanza: New Project" writes a project into a folder that is picked (ADR 0042), and opens its
 * first document with the style editor in front of it (ADR 0196).
 */
export function registerNewProject(state: vscode.Memento): vscode.Disposable {
  return vscode.commands.registerCommand(NEW_PROJECT_COMMAND, async () => {
    const folder = await pickFolder();
    if (folder === undefined || (await refuseOldProject(folder))) return;

    const title = await vscode.window.showInputBox({
      title: 'Stanza: New Project',
      prompt: 'The title of the project, which is also the title of its first document',
      value: folderName(folder),
      validateInput: (value) => (value.trim() === '' ? 'A title is needed.' : undefined),
    });
    if (title === undefined) return;

    let result;
    try {
      result = await createProject(storageOf(folder), {
        title,
        randomBytes: () => randomBytes(10),
      });
    } catch (error) {
      void vscode.window.showErrorMessage(
        `Stanza: the project could not be written. ${reasonOf(error)}`,
      );
      return;
    }
    if (!result.ok) {
      void vscode.window.showErrorMessage(
        result.reason === 'exists'
          ? existingFilesMessage(result.existing)
          : 'Stanza: a title is needed.',
      );
      return;
    }
    tellAgentInstructions(result.agentInstructions);
    await openNewDocument(state, { folder, document: result.document, styles: true });
  });
}
