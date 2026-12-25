import type * as vscode from 'vscode';

/**
 * The sections folded in the Properties tab of the document editor, by kind (ADR 0167). They are
 * this person's, for every document, kept in the workspace state and never in the files of the
 * project: the state of the webview goes when its document is closed (B-481).
 */

const STATE_KEY = 'stanza.foldedSections';

/** The sections this person has folded. */
export function foldedSections(state: vscode.Memento): readonly string[] {
  const kept: unknown = state.get(STATE_KEY);
  return Array.isArray(kept) ? kept.filter((kind): kind is string => typeof kind === 'string') : [];
}

/** Keeps which sections this person has folded. */
export async function keepFoldedSections(
  state: vscode.Memento,
  kinds: readonly string[],
): Promise<void> {
  await state.update(STATE_KEY, kinds.length === 0 ? undefined : [...kinds]);
}
