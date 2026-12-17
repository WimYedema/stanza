import type * as vscode from 'vscode';

/**
 * Show keys (ADR 0145): whether the editor draws the own keys of the rows of tables of data in the
 * margin. It is this person's, kept in the workspace state, and never in the files of the project.
 */

const STATE_KEY = 'stanza.showKeys';

/** Whether this person has Show keys on. */
export const keysShown = (state: vscode.Memento): boolean => state.get(STATE_KEY) === true;

/** Keeps whether this person has Show keys on. */
export async function keepKeysShown(state: vscode.Memento, shown: boolean): Promise<void> {
  await state.update(STATE_KEY, shown ? true : undefined);
}
