/** The review threads of one document editor (ADR 0086): sent to its webview, opened and changed. */
import { posix } from 'node:path';
import * as vscode from 'vscode';
import { isNodeId, type NodeId } from '@stanza/core';
import { parseDocument } from '@stanza/format';
import {
  latestThreads,
  placeSentence,
  reviewThreads,
  threadPlaceEdit,
  threadStatusEdit,
  type LineChange,
  type LoadedProject,
  type ReviewThread,
} from '@stanza/project';
import type { HostMessage, ReviewThreadView, ThreadPlaceView } from '../shared/protocol.js';
import { applyLineEdit } from './line-diff.js';
import { applyOwnEdit } from './own-edits.js';
import { uriInProject } from './project-files.js';
import { normalized } from './review.js';

/** What the review threads of a document editor need of its session. */
export interface ThreadsHost {
  /** The root of the project and the path of the document in it, once the project is known. */
  where(): { readonly root: vscode.Uri; readonly own: string } | undefined;
  post(message: HostMessage): Promise<void>;
  followReference(target: string): Promise<void>;
  /** Checks the project again soon, as after a change of its files. */
  scheduleRefresh(): void;
}

/** How a thread is changed, for the messages around the change. */
interface ThreadChange {
  /** The verb of the messages, and its past form. */
  readonly verb: string;
  readonly done: string;
  readonly button: string;
  readonly change: (text: string, headingId: NodeId, review: string) => LineChange | undefined;
  /** Whether no change is needed, so that finding none is not an error. */
  readonly unchanged: (now: ReviewThread) => boolean;
}

/**
 * The review threads of one document editor (ADR 0086): sent to the webview when they change, and
 * opened, resolved, reopened or reattached when the webview asks.
 */
export class ReviewThreads {
  /** The threads sent last, as JSON, to send them only when they change. */
  private sentKey: string | undefined;
  /** Those threads by key, to open or change one that the webview names. */
  private sent = new Map<string, ReviewThreadView>();

  constructor(private readonly host: ThreadsHost) {}

  /**
   * Sends the threads of the review documents of this document: every document of the project
   * whose `reviews` field names it, read back by the layout of ADR 0084.
   */
  async post(loaded: LoadedProject, own: string, force: boolean): Promise<void> {
    // A Word comment pulled more than once is shown once, by its latest copy.
    const threads: ReviewThreadView[] = latestThreads(
      loaded.documents
        .filter((entry) => entry.document.meta.reviews === own)
        .flatMap((entry) =>
          reviewThreads(entry.path, entry.document).map((thread, index) => ({
            ...thread,
            key: `${thread.review}#${thread.headingId ?? String(index)}`,
          })),
        ),
    );
    const key = JSON.stringify(threads);
    if (!force && key === this.sentKey) return;
    // A webview that was never sent threads has none, so an empty list need not be sent.
    const unchangedEmpty = threads.length === 0 && (this.sentKey ?? '[]') === '[]';
    this.sentKey = key;
    this.sent = new Map(threads.map((thread) => [thread.key, thread]));
    if (unchangedEmpty) return;
    await this.host.post({ type: 'review-threads', threads });
  }

  /** Opens the review document of a thread in the Stanza editor, at the heading of the thread. */
  async open(key: string): Promise<void> {
    const thread = this.sent.get(key);
    const where = this.host.where();
    if (thread === undefined || where === undefined) {
      await vscode.window.showErrorMessage('Stanza: that review thread is not known any more.');
      return;
    }
    const file = posix.relative(posix.dirname(where.own), thread.review);
    await this.host.followReference(
      thread.headingId === undefined ? file : `${file}#${thread.headingId}`,
    );
  }

  /**
   * Resolves or reopens a thread: changes the word of its status line in the buffer of the review
   * document. The webview hears when it is done, whatever happened.
   */
  async setStatus(key: string, status: 'open' | 'resolved'): Promise<void> {
    await this.answering(key, () =>
      this.edit(key, {
        verb: status === 'resolved' ? 'resolve' : 'reopen',
        done: status === 'resolved' ? 'resolved' : 'reopened',
        button: status === 'resolved' ? 'Save and Resolve' : 'Save and Reopen',
        change: (text, headingId) => threadStatusEdit(text, headingId, status),
        unchanged: (now) => now.status === status,
      }),
    );
  }

  /**
   * Puts a thread whose text is gone on the passage selected in the editor (item 254): writes the
   * sentence of its place again, in the form `review pull` writes, in the buffer of the review
   * document. The webview hears when it is done, whatever happened.
   */
  async reattach(key: string, place: ThreadPlaceView): Promise<void> {
    await this.answering(key, async () => {
      const where = this.host.where();
      if (where === undefined || !isNodeId(place.anchor)) return;
      const anchor: NodeId = place.anchor;
      await this.edit(key, {
        verb: 'reattach',
        done: 'reattached',
        button: 'Save and Reattach',
        change: (text, headingId, review) =>
          threadPlaceEdit(
            text,
            headingId,
            placeSentence({ ...place, anchor }, posix.relative(posix.dirname(review), where.own)),
          ),
        unchanged: () => true,
      });
    });
  }

  private async answering(key: string, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } finally {
      await this.host.post({ type: 'thread-status-done', key });
    }
  }

  /**
   * Changes one line of the paragraphs of a thread in the buffer of its review document, as an edit
   * that can be undone, and saves it. A thread that is not as it was sent is refused; a review
   * document with unsaved changes of its own is saved only when the author says so.
   */
  private async edit(key: string, how: ThreadChange): Promise<void> {
    const sent = this.sent.get(key);
    const where = this.host.where();
    if (sent === undefined || where === undefined) {
      await vscode.window.showErrorMessage('Stanza: that review thread is not known any more.');
      return;
    }
    const { verb, done } = how;
    const headingId = sent.headingId;
    if (headingId === undefined || !isNodeId(headingId)) {
      await vscode.window.showErrorMessage(
        `Stanza: the thread "${sent.title}" has no ID in ${sent.review}, so it cannot be ${done} from here. Change it in the review document.`,
      );
      return;
    }
    const uri = uriInProject(where.root, sent.review);
    const review = await vscode.workspace.openTextDocument(uri);
    const text = normalized(review.getText());
    const now = reviewThreads(sent.review, parseDocument(text).document).find(
      (thread) => thread.headingId === headingId,
    );
    if (now === undefined || JSON.stringify({ ...now, key }) !== JSON.stringify(sent)) {
      await vscode.window.showWarningMessage(
        `Stanza: the thread "${sent.title}" in ${sent.review} changed since it was shown, so it was not ${done}. Look at it again.`,
      );
      this.host.scheduleRefresh();
      return;
    }
    const change = how.change(text, headingId, sent.review);
    if (change === undefined) {
      if (!how.unchanged(now)) {
        await vscode.window.showErrorMessage(
          `Stanza: the line to change of "${sent.title}" was not found in ${sent.review}.`,
        );
      }
      return;
    }
    if (review.isDirty) {
      const choice = await vscode.window.showWarningMessage(
        `${sent.review} has unsaved changes. Save it and ${verb} the thread?`,
        { modal: true },
        how.button,
      );
      if (choice !== how.button) return;
    }
    const edit = new vscode.WorkspaceEdit();
    edit.replace(
      uri,
      new vscode.Range(change.line, change.start, change.line, change.end),
      change.text,
    );
    const changed = applyLineEdit(text, {
      start: { line: change.line, character: change.start },
      end: { line: change.line, character: change.end },
      text: change.text,
    });
    if (!(await applyOwnEdit(uri, edit, changed))) {
      await vscode.window.showErrorMessage(`Stanza: ${sent.review} could not be changed.`);
      return;
    }
    if (!(await review.save())) {
      await vscode.window.showErrorMessage(`Stanza: ${sent.review} could not be saved.`);
    }
    this.host.scheduleRefresh();
  }
}
