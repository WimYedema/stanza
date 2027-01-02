/**
 * The Review tab of one document editor on the side of the host (ADRs 0088, 0211): where the round
 * of the document stands, the documents of the project in review, and what the buttons ask for.
 */
import * as vscode from 'vscode';
import type { LoadedProject } from '@stanza/project';
import type { HostMessage, InReviewView, WebviewMessage } from '../shared/protocol.js';
import {
  getAll,
  projectReview,
  pullDocument,
  pushDocument,
  roundStatus,
  type GotAll,
  type ProjectReview,
} from './review-round.js';
import {
  addReviewLink,
  allowBrowserComments,
  chooseProjectFolder,
  fileIn,
  folderOf,
  isThere,
  projectFolder,
  rememberSent,
} from './review-folder.js';
import { detailOf, reasonOf } from './errors.js';
import { uriInProject } from './project-files.js';
import { watchFiles } from './watch-files.js';

/** The section of the guide on review, which is not part of the extension. */
const GUIDE =
  'https://github.com/WimYedema/stanza/blob/master/packages/vscode/GUIDE.md#review-through-sharepoint';

/** OneDrive writes several files at once; the list is made again when nothing came for this long. */
const LIST_DELAY_MS = 500;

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
  {
    type:
      'review-push' | 'review-pull' | 'open-review-folder' | 'review-action' | 'review-document';
  }
>;

interface Watch {
  readonly key: string;
  readonly disposable: vscode.Disposable;
}

/** The lines of the list "Documents in review", with what was found when the comments were got. */
function linesOf(review: ProjectReview | GotAll): InReviewView[] {
  const { documents, unreadable } = review.content;
  const several = (path: string): boolean =>
    documents.filter((entry) => entry.document === path).length > 1;
  return [
    ...documents.map((entry, index): InReviewView => {
      const got = 'results' in review ? review.results[index]?.got : undefined;
      return {
        path: entry.document,
        title: entry.title,
        // The name of the file only says something when the document has more than one.
        ...(several(entry.document) ? { file: entry.file.name } : {}),
        state:
          got === undefined
            ? entry.status
            : got.kind === 'got'
              ? { kind: 'got', comments: got.comments, changes: got.changes }
              : got.kind === 'failed'
                ? { kind: 'unreadable', message: got.message }
                : got,
      };
    }),
    ...unreadable.map(({ file, message }): InReviewView => ({
      title: file.name,
      state: { kind: 'unreadable', message },
    })),
    ...review.gone.map(({ path, title }): InReviewView => ({
      path,
      title,
      state: { kind: 'gone' },
    })),
  ];
}

export class ReviewRoundView implements vscode.Disposable {
  /** The status sent last, as JSON. */
  private sentKey: string | undefined;
  /** The project as last loaded, for the status between refreshes. */
  private loaded: LoadedProject | undefined;
  /** The watcher of the file in the review folder, by that file. */
  private fileWatch: Watch | undefined;
  /** The watcher of the whole folder, once the list of documents in review was asked for. */
  private folderWatch: Watch | undefined;
  private listed = false;
  private listTimer: ReturnType<typeof setTimeout> | undefined;
  /** Counts the lists that were started, so that an older one that is late is not shown. */
  private lists = 0;

  constructor(private readonly host: RoundHost) {}

  dispose(): void {
    this.fileWatch?.disposable.dispose();
    this.folderWatch?.disposable.dispose();
    clearTimeout(this.listTimer);
  }

  private get state(): vscode.Memento {
    return this.host.context.workspaceState;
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
    const document = this.host.document.uri;
    const folder = folderOf(this.state, where.root, document);
    const file =
      folder === undefined ? undefined : await fileIn(folder, where.root, document, project);
    const status = await roundStatus(file, project, where.own, this.host.text());
    const link = project.settings?.reviewFolder;
    const missing =
      folder !== undefined && status.kind === 'not-pushed' && !(await isThere(folder));
    const message: HostMessage = {
      type: 'review-round',
      status,
      ...(folder !== undefined ? { folder: vscode.workspace.asRelativePath(folder) } : {}),
      ...(missing ? { missing: true } : {}),
      ...(file !== undefined && status.kind !== 'not-pushed'
        ? { file: file.path.split('/').pop() ?? '' }
        : {}),
      ...(link !== undefined ? { link } : {}),
      ...(project.settings?.reviewProtection === 'comments' ? { protected: true } : {}),
    };
    if (this.host.isDisposed()) return;
    this.fileWatch = this.watch(this.fileWatch, file, () => {
      this.host.enqueue(() => this.post(undefined, false));
    });
    const key = JSON.stringify(message);
    if (!force && key === this.sentKey) return;
    this.sentKey = key;
    await this.host.post(message);
  }

  /** Does what a button of the Review tab asks for. */
  async act(message: RoundAction): Promise<void> {
    const where = this.host.shownIn();
    try {
      if (where !== undefined) await this.perform(message, where.root);
    } catch (error) {
      this.host.log.appendLine(detailOf(error));
      void vscode.window.showErrorMessage(`Stanza: that did not work. ${reasonOf(error)}`);
    } finally {
      if (!this.host.isDisposed()) {
        // Only what made the buttons wait ends the waiting.
        if (
          message.type === 'review-push' ||
          message.type === 'review-pull' ||
          (message.type === 'review-action' && message.action === 'get-all')
        ) {
          await this.host.post({ type: 'review-done' });
        }
        this.host.enqueue(() => this.post(undefined, true));
      }
    }
  }

  private async perform(message: RoundAction, root: vscode.Uri): Promise<void> {
    const document = this.host.document.uri;
    switch (message.type) {
      case 'review-push':
        if (await pushDocument(this.state, document, message.mode)) await this.list(root);
        return;
      case 'review-pull':
        if (await pullDocument(this.state, document, this.host.log)) await this.list(root);
        return;
      case 'open-review-folder':
        await showFolder(this.state, root, document, this.loaded ?? (await this.host.load(root)));
        return;
      case 'review-document':
        if (message.action === 'forget') {
          await rememberSent(this.state, root, message.path, false);
          await this.list(root);
        } else if (this.loaded?.documents.some((entry) => entry.path === message.path) === true) {
          const uri = uriInProject(root, message.path);
          await vscode.commands.executeCommand('vscode.openWith', uri, 'stanza.editor');
        }
        return;
      case 'review-action':
        break;
    }
    switch (message.action) {
      case 'change-folder':
        if ((await chooseProjectFolder(this.state, root)) !== undefined) await this.list(root);
        return;
      case 'add-link':
        await addReviewLink(root, this.loaded?.settings?.reviewFolder);
        // The project file was written, so what was loaded before is old.
        this.loaded = undefined;
        return;
      case 'allow-browser':
        if (await allowBrowserComments(root)) this.loaded = undefined;
        return;
      case 'open-link': {
        const link = this.loaded?.settings?.reviewFolder;
        if (link !== undefined) await openInBrowser(link);
        return;
      }
      case 'help':
        await openInBrowser(GUIDE);
        return;
      case 'list':
        this.listed = true;
        await this.list(root);
        return;
      case 'get-all': {
        this.listed = true;
        const all = await getAll(this.state, root, this.host.log);
        this.loaded = undefined;
        await this.sendList(++this.lists, all, all.summary);
      }
    }
  }

  /** Makes the list of documents in review again, when the webview shows it. */
  private async list(root: vscode.Uri): Promise<void> {
    if (!this.listed || this.host.isDisposed()) return;
    const number = ++this.lists;
    const review = await projectReview(this.state, root);
    await this.sendList(number, review);
    const folder = projectFolder(this.state, root);
    const all = folder === undefined ? undefined : vscode.Uri.joinPath(folder, '*.docx');
    this.folderWatch = this.watch(this.folderWatch, all, () => {
      clearTimeout(this.listTimer);
      this.listTimer = setTimeout(() => {
        this.list(root).catch((error: unknown) => {
          this.host.log.appendLine(detailOf(error));
        });
      }, LIST_DELAY_MS);
    });
  }

  private async sendList(
    number: number,
    review: ProjectReview | GotAll,
    summary?: string,
  ): Promise<void> {
    if (number !== this.lists || this.host.isDisposed()) return;
    await this.host.post({
      type: 'review-documents',
      documents: linesOf(review),
      foreign: review.content.foreign,
      ...(summary !== undefined ? { summary } : {}),
    });
  }

  /** Watches one file or pattern, and no other: the watcher that was there stays when it is that. */
  private watch(
    current: Watch | undefined,
    target: vscode.Uri | undefined,
    changed: () => void,
  ): Watch | undefined {
    const key = target?.toString();
    if (key === current?.key) return current;
    current?.disposable.dispose();
    if (target === undefined || key === undefined || this.host.isDisposed()) return undefined;
    const slash = target.path.lastIndexOf('/');
    const pattern = new vscode.RelativePattern(
      target.with({ path: target.path.slice(0, slash) }),
      target.path.slice(slash + 1),
    );
    return { key, disposable: watchFiles(pattern, changed) };
  }
}

async function openInBrowser(link: string): Promise<void> {
  if (!(await vscode.env.openExternal(vscode.Uri.parse(link)))) {
    void vscode.window.showErrorMessage(`Stanza: the browser could not open ${link}.`);
  }
}

/** Shows the file of the document in the file manager, or its folder when it is not there. */
async function showFolder(
  state: vscode.Memento,
  root: vscode.Uri,
  document: vscode.Uri,
  loaded: LoadedProject,
): Promise<void> {
  const folder = folderOf(state, root, document);
  if (folder === undefined) {
    void vscode.window.showInformationMessage(
      'Stanza: this project has no review folder on this computer yet. Send a document for review first.',
    );
    return;
  }
  const file = await fileIn(folder, root, document, loaded);
  await vscode.commands.executeCommand('revealFileInOS', (await isThere(file)) ? file : folder);
}
