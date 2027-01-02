import * as vscode from 'vscode';

/**
 * The keys of the marks in the document editor (B-387, B-490): Ctrl+B, Ctrl+I, Ctrl+E,
 * Ctrl+Shift+, and Ctrl+Shift+. are handled in the webview, which toggles the mark, and VS Code then
 * gets the same key and would run its own command as well, such as showing or hiding the side bar. `package.json` binds them to this command while
 * the editor has the focus, and it does nothing, so the key does only what the editor did.
 */
export const MARK_KEY_COMMAND = 'stanza.markKey';

export function registerMarkKeys(): vscode.Disposable {
  return vscode.commands.registerCommand(MARK_KEY_COMMAND, () => undefined);
}
