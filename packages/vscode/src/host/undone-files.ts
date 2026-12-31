import type * as vscode from 'vscode';
import { restoreProjectFiles, writeAgain, type WrittenFile } from './record-setup.js';

/**
 * The project files written together with an edit of a document, such as the type of a table that
 * became data. VS Code's Undo knows only the edit, so the files follow it: Undo of the edit takes
 * them back, as the Undo of the notification does, and Redo writes them again (B-489).
 */

/** An edit of a document, and the files of the project that were written with it. */
export interface FiledEdit {
  readonly root: vscode.Uri;
  /** The text of the document before the edit, and after it. */
  readonly before: string;
  readonly after: string;
  readonly files: readonly WrittenFile[];
  /** Whether something else uses what the files hold by now, so that they stay. */
  readonly used: () => Promise<boolean>;
  /**
   * Whether the document of this text uses what the files hold while the project lacks it, so that
   * they are needed again: a text later than `after`, which an undo of the taking back gives.
   */
  readonly missing: (text: string) => Promise<boolean>;
}

/** Such an edit once it is made: the files are there, or were taken back. */
export class FollowedEdit {
  private there = true;

  constructor(private readonly edit: FiledEdit) {}

  /** Takes the files back, unless they were already; the reason when one cannot be. */
  async takeBack(): Promise<string | undefined> {
    if (!this.there) return undefined;
    this.there = false;
    return restoreProjectFiles(this.edit.root, this.edit.files);
  }

  /**
   * After an undo or a redo gave the document this text: takes the files back, or writes them
   * again, when it undid or redid this edit. Says whether it did either, and why one failed.
   */
  async follow(text: string): Promise<{ readonly reason?: string } | undefined> {
    const { root, before, after, files, used, missing } = this.edit;
    let reason: string | undefined;
    if (this.there && text === before) {
      if (await used()) return undefined;
      reason = await this.takeBack();
    } else if (!this.there && (text === after || (await missing(text)))) {
      this.there = true;
      reason = await writeAgain(root, files);
    } else return undefined;
    return reason === undefined ? {} : { reason };
  }
}
