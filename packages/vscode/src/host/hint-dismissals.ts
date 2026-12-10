import type * as vscode from 'vscode';
import { MAX_DISMISSED_HINTS, MAX_HINT_KEY_LENGTH } from '../shared/protocol.js';

/**
 * The hints dismissed in a document (ADR 0132), kept in the workspace state of the person who
 * dismissed them, by the document's URI, and never in the files of the project.
 */

const stateKey = (uri: vscode.Uri): string => `stanza.dismissedHints:${uri.toString()}`;

/** The keys of the hints dismissed in a document; none when what is kept is not a list of them. */
export function dismissedHints(state: vscode.Memento, uri: vscode.Uri): readonly string[] {
  const kept: unknown = state.get(stateKey(uri));
  if (!Array.isArray(kept)) return [];
  return kept
    .filter((key): key is string => typeof key === 'string' && key.length <= MAX_HINT_KEY_LENGTH)
    .slice(-MAX_DISMISSED_HINTS);
}

/** Keeps the keys of the hints dismissed in a document, in place of those kept before. */
export async function keepDismissedHints(
  state: vscode.Memento,
  uri: vscode.Uri,
  keys: readonly string[],
): Promise<void> {
  await state.update(stateKey(uri), keys.length === 0 ? undefined : [...keys]);
}
