import * as vscode from 'vscode';

/**
 * Author comments (ADR 0192): the commands "Stanza: Add Author Comment" and "Stanza: Show or Hide
 * Author Comments", and whether this person has hidden them. That is kept in the workspace state,
 * and never in the files of the project.
 */

export const ADD_AUTHOR_COMMENT_COMMAND = 'stanza.addAuthorComment';
export const TOGGLE_AUTHOR_COMMENTS_COMMAND = 'stanza.toggleAuthorComments';

const STATE_KEY = 'stanza.hideAuthorComments';

/** Whether this person has hidden the author comments. */
export const authorCommentsHidden = (state: vscode.Memento): boolean =>
  state.get(STATE_KEY) === true;

/** Keeps whether this person wants the author comments shown. */
export async function keepAuthorCommentsShown(
  state: vscode.Memento,
  shown: boolean,
): Promise<void> {
  await state.update(STATE_KEY, shown ? undefined : true);
}

/** What the commands ask of the document editor in front; whether there was one. */
export interface AuthorCommentEditors {
  addAuthorCommentInActive(): boolean;
  toggleAuthorCommentsInActive(): boolean;
}

export function registerAuthorComments(editors: AuthorCommentEditors): vscode.Disposable[] {
  const register = (command: string, ask: () => boolean): vscode.Disposable =>
    vscode.commands.registerCommand(command, async () => {
      if (ask()) return;
      await vscode.window.showInformationMessage(
        'Stanza: open a document in the Stanza editor first.',
      );
    });
  return [
    register(ADD_AUTHOR_COMMENT_COMMAND, () => editors.addAuthorCommentInActive()),
    register(TOGGLE_AUTHOR_COMMENTS_COMMAND, () => editors.toggleAuthorCommentsInActive()),
  ];
}
