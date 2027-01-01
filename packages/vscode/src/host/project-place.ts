/** Where a new project goes when a command needs one and there is none (ADR 0196). */
import * as vscode from 'vscode';
import { LEGACY_PROJECT_FILE, PROJECT_FILE } from '@stanza/project';
import { folderName, storageOf } from './project-files.js';

/** The folder of a project, and whether the project is still to be made there. */
export interface ProjectPlace {
  readonly root: vscode.Uri;
  readonly isNew: boolean;
}

/** Asks for a folder with the dialog of the system. */
export async function pickFolder(): Promise<vscode.Uri | undefined> {
  const open = vscode.workspace.workspaceFolders?.[0];
  const picked = await vscode.window.showOpenDialog({
    canSelectFolders: true,
    canSelectFiles: false,
    canSelectMany: false,
    openLabel: 'Create the project here',
    title: 'Choose a folder for the new project',
    ...(open !== undefined ? { defaultUri: open.uri } : {}),
  });
  return picked?.[0];
}

/** The names in a folder; none for a folder that cannot be listed. */
async function namesIn(folder: vscode.Uri): Promise<readonly string[]> {
  try {
    return (await storageOf(folder).list('')).map((entry) => entry.name);
  } catch {
    return [];
  }
}

/** A folder with a project from before the rename (ADR 0083) gets no second one; this says so. */
export async function refuseOldProject(folder: vscode.Uri): Promise<boolean> {
  const inFolder = await namesIn(folder);
  if (!inFolder.includes(LEGACY_PROJECT_FILE) || inFolder.includes(PROJECT_FILE)) return false;
  void vscode.window.showErrorMessage(
    `Stanza: ${folderName(folder)} has a project from before Phrase was renamed to Stanza. Run "stanza migrate" in that folder first.`,
  );
  return true;
}

/** The folder of the window that gets the project: the only one, or the one that is picked. */
async function folderOfWindow(
  folders: readonly vscode.WorkspaceFolder[],
): Promise<vscode.Uri | undefined> {
  if (folders.length === 1) return folders[0]?.uri;
  const picked = await vscode.window.showQuickPick(
    folders.map(({ name, uri }) => ({ label: name, description: uri.fsPath, uri })),
    { placeHolder: 'There is no project yet. Which folder gets one?' },
  );
  return picked?.uri;
}

/** Asks once before a project is made among other files; hidden files do not count. */
async function besideOtherFiles(folder: vscode.Uri): Promise<vscode.Uri | undefined> {
  if ((await namesIn(folder)).every((name) => name.startsWith('.'))) return folder;
  const name = folderName(folder);
  const here = { label: `Make the project in ${name}`, here: true };
  const picked = await vscode.window.showQuickPick(
    [here, { label: 'Choose another folder…', here: false }],
    { placeHolder: `There is no project in ${name} yet, and the folder has other files.` },
  );
  if (picked === undefined) return undefined;
  return picked.here ? folder : pickFolder();
}

/**
 * The folder for a new project, or undefined when a question is cancelled or the folder is refused.
 * A folder that is picked and turns out to have a project is used as it is.
 */
export async function placeForProject(): Promise<ProjectPlace | undefined> {
  const folders = vscode.workspace.workspaceFolders ?? [];
  let root: vscode.Uri | undefined;
  if (folders.length === 0) {
    root = await pickFolder();
  } else {
    const folder = await folderOfWindow(folders);
    if (folder === undefined || (await refuseOldProject(folder))) return undefined;
    root = await besideOtherFiles(folder);
  }
  if (root === undefined || (await refuseOldProject(root))) return undefined;
  return { root, isNew: !(await namesIn(root)).includes(PROJECT_FILE) };
}

/** Says which files kept a project from being written. */
export const existingFilesMessage = (existing: readonly string[]): string =>
  `Stanza: nothing was written, because the folder has ${existing.join(', ')} already.`;

/** Says so when the folder kept its own AGENTS.md (ADR 0061). */
export function tellAgentInstructions(agentInstructions: 'written' | 'exists'): void {
  if (agentInstructions === 'written') return;
  void vscode.window.showInformationMessage(
    'Stanza: the folder has an AGENTS.md already, so the instructions for agents were not written.',
  );
}
