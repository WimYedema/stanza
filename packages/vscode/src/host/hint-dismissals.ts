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

/**
 * The version of Stanza that last opened a document whose new hints were said (ADR 0152), kept for
 * the person as dismissals are. A document kept before 0.7.0, which had no such record, counts as
 * opened by 0.6.0, the release before the notice came.
 */
const seenKey = (uri: vscode.Uri): string => `stanza.hintsSeen:${uri.toString()}`;
export const HINTS_SEEN_BEFORE = '0.6.0';

export function hintsSeen(state: vscode.Memento, uri: vscode.Uri): string {
  const kept: unknown = state.get(seenKey(uri));
  return typeof kept === 'string' && /^\d+\.\d+\.\d+/u.test(kept) ? kept : HINTS_SEEN_BEFORE;
}

/** Keeps that this version said the new hints of a document, so that it says them once. */
export async function keepHintsSeen(
  state: vscode.Memento,
  uri: vscode.Uri,
  version: string,
): Promise<void> {
  await state.update(seenKey(uri), version);
}
