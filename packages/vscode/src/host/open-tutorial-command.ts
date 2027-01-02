/** "Stanza: Open Tutorial", and what the buttons of its bar ask for (ADR 0222). */
import { homedir } from 'node:os';
import * as vscode from 'vscode';
import { reasonOf } from './errors.js';
import { NEW_PROJECT_COMMAND } from './new-project-command.js';
import { openNewDocument } from './open-new-document.js';
import { pickFolder } from './project-place.js';
import {
  FIRST_PART,
  isTutorial,
  startAgain,
  tutorialIn,
  usualPlace,
  writeTutorial,
} from './tutorial.js';

export const OPEN_TUTORIAL_COMMAND = 'stanza.openTutorial';

/** Where the tutorial was written last, so that it is found again in a folder that was chosen. */
const PLACE = 'stanza.tutorialFolder';
const OPEN = 'Open the tutorial';
const OTHER = 'Choose another folder…';
const GO_ON = 'Go on';
const AGAIN = 'Start again';

type Context = Pick<
  vscode.ExtensionContext,
  'extensionUri' | 'extension' | 'workspaceState' | 'globalState'
>;

/** A folder as the person knows it: from their home folder, when it is in there. */
function shownPath(folder: vscode.Uri): string {
  const home = `${vscode.Uri.file(homedir()).path}/`;
  return folder.path.startsWith(home) ? folder.path.slice(home.length) : folder.fsPath;
}

/** The folder with the tutorial that was opened last, if it is still there. */
async function known(state: vscode.Memento): Promise<vscode.Uri | undefined> {
  const kept = state.get<string>(PLACE);
  const folder = kept === undefined ? undefined : vscode.Uri.parse(kept);
  return folder !== undefined && (await isTutorial(folder)) ? folder : undefined;
}

/** Asks, and puts the files back; whether it was done. */
async function askStartAgain(
  context: Context,
  folder: vscode.Uri,
  document?: string,
): Promise<boolean> {
  const first = document === FIRST_PART;
  const question =
    document === undefined
      ? 'Put the tutorial back as it was? Its documents and the stylesheet are replaced; the ones you have now go to the recycle bin.'
      : first
        ? 'Put the tutorial back as it was? The document and the stylesheet are replaced; the ones you have now go to the recycle bin.'
        : 'Put this part of the tutorial back as it was? The document is replaced, and its comments are taken out; what you have now goes to the recycle bin. The file in the review folder stays.';
  const answer = await vscode.window.showWarningMessage(question, { modal: true }, AGAIN);
  if (answer !== AGAIN) return false;
  const left = await startAgain(context, folder, document);
  if (left !== undefined) {
    void vscode.window.showInformationMessage(
      `Stanza: there is no recycle bin here. What the tutorial held before is in ${shownPath(left)}.`,
    );
  }
  return true;
}

/** The folder to open, with the tutorial in it, or undefined when a question is cancelled. */
async function place(context: Context): Promise<vscode.Uri | undefined> {
  let folder = (await known(context.globalState)) ?? (await tutorialIn(await usualPlace()));
  for (;;) {
    if (await isTutorial(folder)) {
      const answer = await vscode.window.showInformationMessage(
        'You have the tutorial already.',
        { modal: true, detail: shownPath(folder) },
        GO_ON,
        AGAIN,
      );
      if (answer === AGAIN && !(await askStartAgain(context, folder))) return undefined;
      return answer === undefined ? undefined : folder;
    }
    const answer = await vscode.window.showInformationMessage(
      `Stanza makes a small project for the tutorial, in ${shownPath(folder)}. Your own files are not touched. If VS Code asks whether you trust the folder, answer yes: Stanza does not run without it.`,
      { modal: true },
      OPEN,
      OTHER,
    );
    if (answer === OPEN) return folder;
    if (answer !== OTHER) return undefined;
    const parent = await pickFolder('Use this folder', 'Choose a folder for the tutorial');
    if (parent === undefined) return undefined;
    folder = await tutorialIn(parent);
  }
}

/**
 * Writes the tutorial into a folder of its own and opens it. A tutorial that is there is gone on
 * with, or started again.
 */
export function registerOpenTutorial(context: Context): vscode.Disposable {
  return vscode.commands.registerCommand(OPEN_TUTORIAL_COMMAND, async () => {
    try {
      const folder = await place(context);
      if (folder === undefined) return;
      await writeTutorial(context.extensionUri, folder);
      await context.globalState.update(PLACE, folder.toString());
      await openNewDocument(context.globalState, { folder, document: FIRST_PART });
    } catch (error) {
      void vscode.window.showErrorMessage(
        `Stanza: the tutorial could not be written. ${reasonOf(error)}`,
      );
    }
  });
}

/** The form for what was unclear, with the version of Stanza filled in and nothing else. */
export const feedbackAddress = (version: string): string =>
  `https://github.com/WimYedema/stanza/issues/new?template=tutorial.yml&version=${encodeURIComponent(version)}`;

/** Does what a button of the bar asks for, in the tutorial with this root and document. */
export async function tutorialAction(
  context: Context,
  action: 'start-again' | 'new-project' | 'feedback',
  root: vscode.Uri,
  document: string,
): Promise<void> {
  if (action === 'new-project') {
    await vscode.commands.executeCommand(NEW_PROJECT_COMMAND);
    return;
  }
  if (action === 'feedback') {
    const { version } = context.extension.packageJSON as { readonly version: string };
    await vscode.env.openExternal(vscode.Uri.parse(feedbackAddress(version)));
    return;
  }
  // A copy of its text in another project is not the tutorial, and no file is replaced there.
  if (!(await isTutorial(root))) {
    await vscode.commands.executeCommand(OPEN_TUTORIAL_COMMAND);
    return;
  }
  try {
    await askStartAgain(context, root, document);
  } catch (error) {
    void vscode.window.showErrorMessage(`Stanza: that did not work. ${reasonOf(error)}`);
  }
}
