import * as vscode from 'vscode';

/**
 * Stanza: Unlock or Lock Table (ADR 0191): unlocks the view at the cursor of the document editor in
 * front, to change the data it shows where it is, or locks it again.
 */

export const UNLOCK_TABLE_COMMAND = 'stanza.toggleTableLock';

export function registerUnlockTable(toggle: () => boolean): vscode.Disposable {
  return vscode.commands.registerCommand(UNLOCK_TABLE_COMMAND, async () => {
    if (toggle()) return;
    await vscode.window.showInformationMessage(
      'Stanza: open a document in the Stanza editor and select a table drawn from data to unlock it.',
    );
  });
}
