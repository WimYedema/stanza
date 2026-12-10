/** The review round of one document editor (ADR 0088): its status in the webview and its buttons. */
import * as vscode from 'vscode';
import type { LoadedProject } from '@stanza/project';
import type { HostMessage, WebviewMessage } from '../shared/protocol.js';
import {
  pullDocument,
  pushDocument,
  pushedFile,
  rememberedFolder,
  roundStatus,
} from './review-round.js';
import { detailOf } from './errors.js';
import { watchFiles } from './watch-files.js';

/** What the review round of a document editor needs of its session. */
export interface RoundHost {
  readonly context: vscode.ExtensionContext;
  readonly document: vscode.TextDocument;
  readonly log: vscode.OutputChannel;
  /** The root of the project and the path of the document in it, while the editor is shown. */
  shownIn(): { readonly root: vscode.Uri; readonly own: string } | undefined;
  isDisposed(): boolean;
  /** The text of the document with `\n`. */
  text(): string;
  post(message: HostMessage): Promise<void>;
  enqueue(work: () => Promise<void>): void;
  load(root: vscode.Uri): Promise<LoadedProject>;
}

export type RoundAction = Extract<
  WebviewMessage,
  { type: 'review-push' | 'review-pull' | 'open-review-folder' }
>;

/**
 * The review round of one document editor (ADR 0088): where it stands, sent to the webview when
 * that is new or asked for, and the push, pull and review folder buttons.
 */
export class ReviewRoundView implements vscode.Disposable {
  /** The status sent last, as JSON. */
  private sentKey: string | undefined;
  /** The project as last loaded, for the status between refreshes. */
  private loaded: LoadedProject | undefined;
  /** The watcher of the file in the review folder, by that file. */
  private pushedWatch: { readonly key: string; readonly disposable: vscode.Disposable } | undefined;

  constructor(private readonly host: RoundHost) {}

  dispose(): void {
    this.pushedWatch?.disposable.dispose();
  }

  /**
   * Tells the webview where the review round stands, when that is new or asked for, and watches
   * the file in the review folder, which OneDrive changes when reviewers save it.
   */
  async post(loaded: LoadedProject | undefined, force: boolean): Promise<void> {
    const where = this.host.shownIn();
    if (where === undefined) return;
    const project = loaded ?? this.loaded ?? (await this.host.load(where.root));
    this.loaded = project;
    const state = this.host.context.workspaceState;
    const uri = this.host.document.uri;
    const status = await roundStatus(state, uri, project, where.own, this.host.text());
    const folder = rememberedFolder(state, uri);
    const message: HostMessage = {
      type: 'review-round',
      status,
      ...(folder !== undefined ? { folder: vscode.workspace.asRelativePath(folder) } : {}),
    };
    this.watchPushed(pushedFile(state, uri));
    const key = JSON.stringify(message);
    if (!force && key === this.sentKey) return;
    this.sentKey = key;
    await this.host.post(message);
  }

  /** Pushes, pulls or shows the review folder, for the review buttons. */
  async act(message: RoundAction): Promise<void> {
    const state = this.host.context.workspaceState;
    const uri = this.host.document.uri;
    try {
      if (message.type === 'review-push') {
        await pushDocument(state, uri, message.mode);
      } else if (message.type === 'review-pull') {
        await pullDocument(state, uri, this.host.log);
      } else {
        await showFolder(pushedFile(state, uri), rememberedFolder(state, uri));
      }
    } catch (error) {
      this.host.log.appendLine(detailOf(error));
    } finally {
      if (!this.host.isDisposed()) {
        await this.host.post({ type: 'review-done' });
        this.host.enqueue(() => this.post(undefined, true));
      }
    }
  }

  /** Watches the pushed file of the document, and no other, for the status of the round. */
  private watchPushed(file: vscode.Uri | undefined): void {
    const key = file?.toString();
    if (key === this.pushedWatch?.key) return;
    this.pushedWatch?.disposable.dispose();
    this.pushedWatch = undefined;
    if (file === undefined || key === undefined) return;
    const slash = file.path.lastIndexOf('/');
    const pattern = new vscode.RelativePattern(
      file.with({ path: file.path.slice(0, slash) }),
      file.path.slice(slash + 1),
    );
    this.pushedWatch = {
      key,
      disposable: watchFiles(pattern, () => {
        this.host.enqueue(() => this.post(undefined, false));
      }),
    };
  }
}

/** Shows the pushed file in the file manager, or its folder when the file is gone. */
async function showFolder(
  target: vscode.Uri | undefined,
  folder: vscode.Uri | undefined,
): Promise<void> {
  if (folder === undefined) {
    void vscode.window.showInformationMessage(
      'Stanza: this document has no review folder yet. Push it first.',
    );
    return;
  }
  const exists = await vscode.workspace.fs.stat(target ?? folder).then(
    () => true,
    () => false,
  );
  await vscode.commands.executeCommand('revealFileInOS', exists ? target : folder);
}
