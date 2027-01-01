import * as vscode from 'vscode';

/**
 * Stanza: Show Properties, on Alt+Enter (ADR 0167): opens the inspector of the document editor in
 * front at the Properties tab, with the focus on its first control. Escape there puts the focus back
 * in the text.
 */

export const SHOW_PROPERTIES_COMMAND = 'stanza.showProperties';

export function registerShowProperties(show: () => boolean): vscode.Disposable {
  return vscode.commands.registerCommand(SHOW_PROPERTIES_COMMAND, async () => {
    if (show()) return;
    await vscode.window.showInformationMessage(
      'Stanza: open a document in the Stanza editor to show its properties.',
    );
  });
}
