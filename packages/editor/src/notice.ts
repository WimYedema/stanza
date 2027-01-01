import type { CommandResult, EditorCommand } from './commands.js';

/** Something the person editing should be told: content dropped on paste, a refused key. */
export interface Notice {
  readonly code: string;
  readonly message: string;
  /**
   * For a key that ran a command and was refused: the command and its answer, so that the refusal
   * is shown as that of any other way of giving the command, with its note and its offer.
   */
  readonly answer?: { readonly command: EditorCommand; readonly result: CommandResult };
}
