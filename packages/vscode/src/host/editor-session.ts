/**
 * The session of one document editor (ADR 0025): the webview's messages, the text of the document, and
 * what the webview is sent of the project, all through one queue.
 */
import { randomBytes } from 'node:crypto';
import { posix } from 'node:path';
import * as vscode from 'vscode';
import {
  DEFAULT_VALUE_FORMATS,
  formatDate,
  gitVersion,
  newHintKinds,
  type ImageAsset,
} from '@stanza/core';
import { newerFormatIn, parseDocument, serializeDocument, setNameOf } from '@stanza/format';
import { plainDataSets, recordTypeUses, type LoadedProject } from '@stanza/project';
import {
  MAX_TEXT_LENGTH,
  parseWebviewMessage,
  type ActionCounts,
  type ActionTimings,
  type FigurePurpose,
  type HostMessage,
  type RecordFormRequest,
  type RecordValueChange,
  type RecordValueOutcome,
  type SectionActionView,
  type StyleFamilyView,
  type StylesShownView,
  type WebviewMessage,
  type ZoomRequestView,
} from '../shared/protocol.js';
import { namesProperty, usesProperty } from './property-uses.js';
import { FollowedEdit, type FiledEdit, type WrittenEdit } from './undone-files.js';
import { applyOwnEdit, isOwnEdit, isSavedRows } from './own-edits.js';
import { buildHtml } from './html.js';
import { recordsViews } from './records-views.js';
import {
  addContentsStylesInProject,
  declareVariantInProject,
  parseFix,
  type DeclareOutcome,
  type StylesheetSaves,
} from './declare-variant.js';
import { FIX_REFERENCE_PATH_COMMAND } from './quick-fix.js';
import { EDIT_STYLES_COMMAND } from './edit-styles-command.js';
import { OPEN_DATA_EDITOR_COMMAND, PROJECT_SETTINGS_COMMAND } from './open-data-command.js';
import { EXPORT_DOCX_COMMAND } from './export-docx-command.js';
import type { ZoomShown } from './zoom-status.js';
import { lineEdit } from './line-diff.js';
import { figureImageUrls, imageDataUrls } from './cover-images.js';
import { pickFigureImage } from './figure-image.js';
import type { Place } from './follow-reference.js';
import { findRoot, storageOf, uriInProject } from './project-files.js';
import type { ProjectDiagnostics } from './project-diagnostics.js';
import { changeRecordForm, recordFormView } from './record-form.js';
import { normalized, reviewText, type Review } from './review.js';
import { tutorialAction } from './open-tutorial-command.js';
import { isFirstPart, wordFileOpened } from './tutorial.js';
import { ReviewRoundView } from './review-round-view.js';
import { dismissedHints, hintsSeen, keepDismissedHints, keepHintsSeen } from './hint-dismissals.js';
import { foldedSections, keepFoldedSections } from './folded-sections.js';
import { authorCommentsHidden, keepAuthorCommentsShown } from './author-comments.js';
import { keepKeysShown, keysShown } from './show-keys.js';
import { ReviewThreads } from './review-threads.js';
import { SentValues } from './sent-values.js';
import { chunkUris } from './webview-chunks.js';
import type { OpenTimer } from './startup-times.js';
import { reasonOf } from './errors.js';
import { WorkQueue } from './work-queue.js';
import { projectFilesPattern, watchFiles } from './watch-files.js';
import {
  addRecordField,
  createDataSet,
  makeSectionData,
  makeTableData,
  addTableColumn,
  storeDiagram,
  useTableType,
  type SectionTyping,
} from './project-edits.js';
import { addTerm, undoTerm, withoutLinks } from './term-edits.js';
import { otherUsesOfType } from './table-column.js';
import { changeViewValue, dataPlaces } from './view-changes.js';
import { inlineDiagnostics, metadataFields, otherHeadings, usedIds } from './project-views.js';
import { vscodeGitBuildState } from './git-revisions.js';

/** The timings of measured actions, and in how many runs each did something (ADR 0101). */
export interface MeasuredActions {
  readonly timings: ActionTimings;
  readonly applied: ActionCounts;
}

/** After a change, the project is checked again when nothing has changed for this long. */
const REFRESH_DELAY_MS = 300;

type Shown = 'nothing' | 'editor' | 'refused';

/**
 * The files that the project is made of, which can change without being saved: documents, the
 * project file and stylesheets, and data files (ADR 0112), whose views are drawn again.
 */
const isProjectFile = (fileName: string): boolean => /\.(?:k\.md|ya?ml|csv|json)$/.test(fileName);

/** One editor on one document. Everything that happens to it goes through one queue, in order. */
export class EditorSession {
  private readonly disposables: vscode.Disposable[] = [];
  private readonly queue = new WorkQueue((line) => {
    this.log.appendLine(line);
  });
  /** The text that the webview has, as it last sent or got it; undefined when that is not known. */
  private fromWebview: string | undefined;
  private shown: Shown = 'nothing';
  /** A block to scroll to once the editor is shown. */
  private revealing: Place | undefined;
  /** Whether another editor or a tool changed the document since its text was last sent. */
  private changedOutside = false;
  /** Whether a save wrote the rows of the views since the text was last sent (ADR 0202). */
  private savedRows = false;
  /** The edits of this document that project files were written with, to follow Undo (B-489). */
  private readonly filed: FollowedEdit[] = [];
  /** The text of the document as it was last, kept from the first of those edits on. */
  private latest = '';
  private root: vscode.Uri | undefined;
  private watched: string | undefined;
  /**
   * What was sent last of the stylesheet, the project's settings and data, the images and the
   * checks, to send each again only when it changes.
   */
  private readonly sent = new SentValues();
  private readonly threads: ReviewThreads;
  private readonly round: ReviewRoundView;
  private refreshTimer: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;
  /** Who waits for the timings of measured actions (ADR 0101). */
  private actionsWaiter: ((result: MeasuredActions) => void) | undefined;
  /** The zoom the page is shown at, as the webview said (ADR 0106). */
  zoomShown: ZoomShown | undefined;
  /** Called when the webview says what zoom it shows. */
  onZoomShown: (() => void) | undefined;
  /** The styles of the stylesheet, as the webview said, for Apply Style… (ADR 0168). */
  stylesShown: StylesShownView | undefined;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly diagnostics: ProjectDiagnostics,
    private readonly log: vscode.OutputChannel,
    private readonly saves: StylesheetSaves,
    private readonly document: vscode.TextDocument,
    private readonly panel: vscode.WebviewPanel,
    private readonly followReference: (target: string) => Promise<void>,
    private readonly timer: OpenTimer,
    /** A measurement script is waiting: quit VS Code once the document is editable (ADR 0101). */
    private readonly quitWhenEditable: boolean,
  ) {
    this.threads = new ReviewThreads({
      where: () => this.where(),
      post: (message) => this.post(message),
      followReference: (target) => this.followReference(target),
      scheduleRefresh: () => {
        this.scheduleRefresh();
      },
    });
    this.round = new ReviewRoundView({
      context: this.context,
      document: this.document,
      log: this.log,
      shownIn: () => (this.shown === 'editor' ? this.where() : undefined),
      isDisposed: () => this.disposed,
      text: () => this.text(),
      post: (message) => this.post(message),
      enqueue: (work) => {
        this.enqueue(work);
      },
      load: (root) => this.diagnostics.load(root),
    });
  }

  start(): void {
    const { webview } = this.panel;
    const dist = vscode.Uri.joinPath(this.context.extensionUri, 'dist');
    webview.options = { enableScripts: true, localResourceRoots: [dist] };
    webview.html = buildHtml({
      scriptUri: webview.asWebviewUri(vscode.Uri.joinPath(dist, 'webview.js')).toString(),
      nonce: randomBytes(16).toString('base64'),
      cspSource: webview.cspSource,
      preloadUris: chunkUris(webview, dist),
      mermaidUri: webview.asWebviewUri(vscode.Uri.joinPath(dist, 'mermaid.min.js')).toString(),
    });
    this.disposables.push(
      webview.onDidReceiveMessage((raw: unknown) => {
        this.enqueue(() => this.onMessage(parseWebviewMessage(raw)));
      }),
      vscode.workspace.onDidChangeTextDocument((event) => {
        if (event.document.uri.toString() === this.document.uri.toString()) {
          // What the person undoes or redoes, or Stanza writes, is not news to them (ADR 0062).
          // An event without changes tells that the file is saved or not, as one follows an undo.
          const undone =
            event.reason === vscode.TextDocumentChangeReason.Undo ||
            event.reason === vscode.TextDocumentChangeReason.Redo;
          if (event.contentChanges.length > 0 && !undone && !isOwnEdit(event.document)) {
            if (isSavedRows(event.document)) this.savedRows = true;
            else this.changedOutside = true;
          }
          this.enqueue(() => this.onDocumentChanged());
          if (this.filed.length > 0) {
            const was = this.latest;
            const text = this.text();
            this.latest = text;
            if (undone) this.enqueue(() => this.followUndo(text, was));
          }
        }
        if (isProjectFile(event.document.fileName)) this.scheduleRefresh();
      }),
    );
  }

  dispose(): void {
    this.disposed = true;
    // A measurement waiting for this editor's actions gets an answer with no runs.
    this.actionsWaiter?.({
      timings: { type: [], enter: [], style: [], strong: [] },
      applied: { type: 0, enter: 0, style: 0, strong: 0 },
    });
    this.actionsWaiter = undefined;
    clearTimeout(this.refreshTimer);
    this.round.dispose();
    for (const disposable of this.disposables) disposable.dispose();
  }

  private isDisposed(): boolean {
    return this.disposed;
  }

  /** The root of the project and the path of this document in it, once the project is known. */
  private where(): { readonly root: vscode.Uri; readonly own: string } | undefined {
    const root = this.root;
    return root === undefined
      ? undefined
      : { root, own: posix.relative(root.path, this.document.uri.path) };
  }

  /** Asks the webview to scroll to a block, or does so as soon as the editor is shown. */
  reveal(place: Place): void {
    this.enqueue(async () => {
      if (this.shown === 'editor') await this.post({ type: 'reveal', ...place });
      else if (this.shown === 'nothing') this.revealing = place;
    });
  }

  /** Asks the webview to time its actions; it sends no changes from then on (ADR 0101). */
  measureActions(runs: number): Promise<MeasuredActions> {
    return new Promise((done) => {
      this.actionsWaiter = done;
      this.enqueue(() => this.post({ type: 'measure-actions', runs }));
    });
  }

  /** Asks the webview for a zoom of the page (ADR 0106). */
  zoom(request: ZoomRequestView): void {
    this.enqueue(() => this.post({ type: 'zoom', request }));
  }

  /** Asks the webview to show its Properties tab, with the focus in it (ADR 0167). */
  showProperties(): boolean {
    if (this.shown !== 'editor') return false;
    this.enqueue(() => this.post({ type: 'show-properties' }));
    return true;
  }

  /** Asks the webview to unlock or lock the view at its cursor (ADR 0191). */
  toggleViewLock(): boolean {
    if (this.shown !== 'editor') return false;
    this.enqueue(() => this.post({ type: 'toggle-view-lock' }));
    return true;
  }

  /** Asks the webview for a new author comment on the block at its cursor (ADR 0192). */
  addAuthorComment(): boolean {
    if (this.shown !== 'editor') return false;
    this.enqueue(() => this.post({ type: 'add-author-comment' }));
    return true;
  }

  /** Asks the webview to show or hide the author comments (ADR 0192). */
  toggleAuthorComments(): boolean {
    if (this.shown !== 'editor') return false;
    this.enqueue(() => this.post({ type: 'toggle-author-comments' }));
    return true;
  }

  /** Asks the webview to apply a style by name to its selection (ADR 0168). */
  applyStyle(family: StyleFamilyView, style: string): void {
    this.enqueue(() => this.post({ type: 'apply-style', family, style }));
  }

  /** Asks the webview to open the style editor at the style at its cursor, when it is shown. */
  editStyles(): boolean {
    if (this.shown !== 'editor') return false;
    this.enqueue(() => this.post({ type: 'edit-styles' }));
    return true;
  }

  /** Asks the webview to collapse or expand sections, when the editor is shown (ADR 0125). */
  sections(action: SectionActionView): void {
    this.enqueue(async () => {
      if (this.shown === 'editor') await this.post({ type: 'sections', action });
    });
  }

  /** Asks the webview to open the list of what a link can go to, when the editor is shown. */
  makeReference(): void {
    this.enqueue(async () => {
      if (this.shown === 'editor') await this.post({ type: 'make-reference' });
    });
  }

  /** Has the webview paste text as it is, when the editor is shown (B-543). */
  pasteText(text: string): void {
    this.enqueue(async () => {
      if (this.shown === 'editor') await this.post({ type: 'paste-text', text });
    });
  }

  /** Asks the webview to make its selected text a new term, when the editor is shown (ADR 0201). */
  defineTerm(): void {
    this.enqueue(async () => {
      if (this.shown === 'editor') await this.post({ type: 'define-term' });
    });
  }

  private enqueue(work: () => Promise<void>): void {
    this.queue.add(work);
  }

  private async post(message: HostMessage): Promise<void> {
    await this.panel.webview.postMessage(message);
  }

  /** The text of the document with `\n`, whatever line ending the file has. */
  private text(): string {
    return normalized(this.document.getText());
  }

  private async onMessage(message: WebviewMessage | undefined): Promise<void> {
    switch (message?.type) {
      case 'ready':
        this.timer.webviewReady();
        await this.sendInit();
        return;
      case 'action-timings':
        this.actionsWaiter?.({ timings: message.timings, applied: message.applied });
        this.actionsWaiter = undefined;
        return;
      case 'painted':
        if (
          this.timer.painted(message.stage, message.at, message.steps) &&
          message.stage === 'editable'
        ) {
          if (this.quitWhenEditable) await vscode.commands.executeCommand('workbench.action.quit');
        }
        return;
      case 'change':
        await this.apply(message.text);
        await this.round.post(undefined, false);
        return;
      case 'history':
        await vscode.commands.executeCommand(message.step);
        return;
      case 'metadata-change':
        await this.applyMetadata(message.before, message.text);
        return;
      case 'open-project':
        if (this.root === undefined) {
          await vscode.window.showErrorMessage('Stanza: the metadata project was not found.');
        } else {
          // The data editor offers Back to document (ADR 0215).
          await vscode.commands.executeCommand(PROJECT_SETTINGS_COMMAND, {
            ...(message.setting !== undefined ? { setting: message.setting } : {}),
            from: this.document.uri.toString(),
          });
        }
        return;
      case 'format': {
        const review = reviewText(this.text());
        if (!review.ok && review.formatted !== undefined) await this.apply(review.formatted, false);
        return;
      }
      case 'open-as-text':
        await vscode.commands.executeCommand('workbench.action.reopenTextEditor');
        return;
      case 'edit-styles':
        // From a document editor: the style editor offers Back to document (ADR 0107).
        await vscode.commands.executeCommand(EDIT_STYLES_COMMAND, {
          ...(message.style === undefined
            ? {}
            : { ...message.style, mark: message.mark, text: message.text }),
          from: this.document.uri.toString(),
        });
        return;
      case 'edit-layout':
        await vscode.commands.executeCommand(EDIT_STYLES_COMMAND, {
          layout: message.layout,
          from: this.document.uri.toString(),
        });
        return;
      case 'dismissed-hints':
        await keepDismissedHints(this.context.workspaceState, this.document.uri, message.keys);
        return;
      case 'new-hints-seen':
        await keepHintsSeen(this.context.workspaceState, this.document.uri, this.version());
        return;
      case 'show-keys':
        await keepKeysShown(this.context.workspaceState, message.shown);
        return;
      case 'show-author-comments':
        await keepAuthorCommentsShown(this.context.workspaceState, message.shown);
        return;
      case 'folded-sections':
        await keepFoldedSections(this.context.workspaceState, message.kinds);
        return;
      case 'zoom-shown':
        this.zoomShown = { zoom: message.zoom, percent: message.percent };
        this.onZoomShown?.();
        return;
      case 'styles-shown':
        this.stylesShown = message.styles;
        return;
      case 'export-docx':
        // Outside the queue: the export waits for the checks of the project, and edits go on.
        void vscode.commands.executeCommand(EXPORT_DOCX_COMMAND, this.document.uri);
        return;
      case 'follow-reference':
        try {
          await this.followReference(message.target);
        } finally {
          await this.post({ type: 'navigation-finished' });
        }
        return;
      case 'open-record':
        await this.openRecord(message);
        return;
      case 'change-record-value':
        await this.changeRecordValue(message.change);
        return;
      case 'find-data-places': {
        const where = this.where();
        if (where === undefined) return;
        const { set, view } = message;
        const project = await this.diagnostics.load(where.root);
        const places = dataPlaces(project, set, where.own, view);
        await this.post({
          type: 'data-places',
          set,
          ...(view !== undefined ? { view } : {}),
          places,
        });
        return;
      }
      case 'add-record-field':
        await this.addRecordField(message);
        return;
      case 'create-data-set':
        await this.createDataSet(message.name, message.level, message.prefix);
        return;
      case 'make-table-data':
        await this.makeTableData(message);
        return;
      case 'use-table-type':
        await this.useTableType(message.table, message.recordType, message.set);
        return;
      case 'make-section-data':
      case 'use-section-type':
        await this.makeSectionData(message);
        return;
      case 'plan-record-form': {
        const where = this.where();
        if (where === undefined) return;
        const project = await this.diagnostics.load(where.root);
        const plan = recordFormView(project, where.own, this.text(), message.request);
        await this.post({ type: 'record-form-plan', plan });
        return;
      }
      case 'change-record-form':
        await this.changeRecordForm(message.request);
        return;
      case 'add-table-column':
        await this.addTableColumn(message.table, message.column);
        return;
      case 'add-term':
        await this.addTerm(message.term, message.key, message.definition ?? '');
        return;
      case 'open-data-editor':
        // From a document editor: the data editor offers Back to document (ADR 0114).
        await vscode.commands.executeCommand(OPEN_DATA_EDITOR_COMMAND, {
          ...(message.set !== undefined ? { set: message.set } : {}),
          ...(message.recordType !== undefined ? { recordType: message.recordType } : {}),
          from: this.document.uri.toString(),
        });
        return;
      case 'declare-variant':
        await this.declareVariant(message.style, message.mark);
        return;
      case 'add-contents-styles':
        await this.stylesheetChanged(
          this.root === undefined
            ? { ok: false, message: 'The styles could not be added.' }
            : await addContentsStylesInProject(this.root, message.depth),
        );
        return;
      case 'fix-reference-path':
        // The command checks again that the fix applies, as from VS Code's Problems panel.
        await vscode.commands.executeCommand(
          FIX_REFERENCE_PATH_COMMAND,
          this.document.uri,
          message.href,
        );
        return;
      case 'open-review':
        await this.threads.open(message.key);
        return;
      case 'set-thread-status':
        await this.threads.setStatus(message.key, message.status);
        return;
      case 'reattach-thread':
        await this.threads.reattach(message.key, message.place);
        return;
      case 'pick-figure-image':
        // Outside the queue, as the dialog waits for the person.
        void this.pickFigure(message.purpose);
        return;
      case 'diagram-drawn':
        await this.storeDiagram(message);
        return;
      case 'review-push':
      case 'review-pull':
      case 'open-review-folder':
      case 'review-action':
      case 'review-document':
        // Outside the queue: the dialogs of a push or a pull wait for the person, and edits that
        // come meanwhile go on.
        void this.round.act(message);
        return;
      case 'tutorial-action':
        // Outside the queue too, as it asks first, and what it replaces comes back as an edit.
        void this.tutorialAction(message.action);
        return;
      case undefined:
        return;
    }
  }

  private async tutorialAction(
    action: Extract<WebviewMessage, { type: 'tutorial-action' }>['action'],
  ): Promise<void> {
    const where = this.where();
    if (where === undefined) return;
    await tutorialAction(this.context, action, where.root, where.own);
    await this.postTutorial();
    this.scheduleRefresh();
  }

  /** Tells the first part of the tutorial whether its Word file was opened (ADR 0222). */
  async postTutorial(): Promise<void> {
    const { uri } = this.document;
    if (this.disposed || !isFirstPart(uri)) return;
    const wordFile = wordFileOpened(this.context.globalState, uri);
    await this.post({ type: 'tutorial', wordFile });
  }

  /** Stores the pictures of a diagram that the editor drew, and shows them (ADR 0104). */
  private async storeDiagram(
    message: Extract<WebviewMessage, { type: 'diagram-drawn' }>,
  ): Promise<void> {
    const root = this.root;
    if (root === undefined) return;
    const log = (line: string): void => {
      this.log.appendLine(line);
    };
    if (await storeDiagram(this.diagnostics, root, message, log)) this.scheduleRefresh();
  }

  /** Asks for the image of a figure and sends what the document can show (ADR 0102). */
  private async pickFigure(purpose: FigurePurpose): Promise<void> {
    const root = this.root;
    if (root === undefined) return;
    const answer = await pickFigureImage(root, this.document.uri, purpose);
    if (answer !== undefined && !this.isDisposed()) await this.post(answer);
  }

  /**
   * Opens where a record that a view shows is (ADR 0111): a document at the table of the record, as
   * a reference to it opens, or a data file at the record's line.
   */
  private async openRecord(source: {
    readonly path: string;
    readonly nodeId?: string;
    readonly line?: number;
  }): Promise<void> {
    const root = this.root;
    if (root === undefined) return;
    if (source.path.endsWith('.k.md')) {
      const own = posix.dirname(posix.relative(root.path, this.document.uri.path));
      const file = posix.relative(own, source.path);
      try {
        await this.followReference(
          `${file}${source.nodeId !== undefined ? `#${source.nodeId}` : ''}`,
        );
      } finally {
        await this.post({ type: 'navigation-finished' });
      }
      return;
    }
    const line = Math.max(0, (source.line ?? 1) - 1);
    try {
      await vscode.window.showTextDocument(uriInProject(root, source.path), {
        selection: new vscode.Range(line, 0, line, 0),
      });
    } catch {
      await vscode.window.showErrorMessage(`Stanza: could not open "${source.path}".`);
    }
  }

  /**
   * Writes a value changed in an unlocked view where its record is (ADR 0191). The page gets the new
   * data before the answer, so that the cell goes from what was typed to what is there.
   */
  private async changeRecordValue(change: RecordValueChange): Promise<void> {
    const where = this.where();
    if (where === undefined) return;
    const { root, own } = where;
    let result: RecordValueOutcome;
    try {
      const project = await this.diagnostics.load(root);
      result = await changeViewValue(root, project, own, change);
      if (result.outcome === 'changed' && result.own) {
        await this.onDocumentChanged();
        // The webview has this text now, so the event of the edit does not send it again.
        this.fromWebview = this.text();
      }
      if (result.outcome === 'changed' || result.stale === true) {
        await this.diagnostics.refresh(root);
        await this.refresh();
      }
    } catch (error) {
      const message = `The value was not changed: ${reasonOf(error)}`;
      this.log.appendLine(message);
      result = { outcome: 'refused', message };
    }
    await this.post({ type: 'record-value-changed', request: change.request, result });
  }

  /** Turns a table of data into sections, or sections into a table (ADR 0179). */
  private async changeRecordForm(request: RecordFormRequest): Promise<void> {
    const where = this.where();
    if (where === undefined) return;
    const { root, own } = where;
    const edited = { text: () => this.text(), apply: (text: string) => this.apply(text, false) };
    const reread = async (): Promise<void> => {
      await this.diagnostics.refresh(root);
      await this.refresh();
    };
    const project = await this.diagnostics.load(root);
    if (!(await changeRecordForm(root, project, own, edited, request, reread))) return;
    await reread();
  }

  /** Applies only the lines that differ, so the cursor, the history and Git stay sensible. */
  private async apply(text: string, fromEditor = true): Promise<boolean> {
    const edit = lineEdit(this.text(), text);
    if (edit === undefined) return true;
    const workspaceEdit = new vscode.WorkspaceEdit();
    workspaceEdit.replace(
      this.document.uri,
      new vscode.Range(edit.start.line, edit.start.character, edit.end.line, edit.end.character),
      edit.text,
    );
    // The change that comes back from VS Code for this edit is the editor's own, and is not sent on.
    this.fromWebview = fromEditor ? text : undefined;
    if (!(await applyOwnEdit(this.document.uri, workspaceEdit, text))) {
      this.fromWebview = undefined;
      this.log.appendLine('The edit of the document was not applied.');
      await this.onDocumentChanged();
      return false;
    }
    return true;
  }

  /**
   * Adds a field to a record type (ADR 0127), and checks the project again. For a new property whose
   * line follows (ADR 0204), the file of the type follows Undo of that line.
   */
  private async addRecordField(
    message: Extract<WebviewMessage, { type: 'add-record-field' }>,
  ): Promise<void> {
    const root = this.root;
    if (root === undefined) return;
    const { recordType, name } = message;
    const files = await addRecordField(root, message);
    if (files === undefined) {
      // The page has a new property already: it gets the types as they are.
      this.sent.forget('recordTypes');
    } else if (!namesProperty(this.text(), name)) {
      this.follow({
        root,
        files,
        undoes: (text, was) => namesProperty(was, name) && !namesProperty(text, name),
        needs: async (text) => {
          if (!namesProperty(text, name)) return false;
          const { settings } = await this.diagnostics.load(root);
          const type = settings?.recordTypes?.find((each) => each.name === recordType);
          return type?.fields.every((field) => field.name !== name) ?? false;
        },
        used: async () =>
          usesProperty(
            await this.diagnostics.load(root),
            recordType,
            name,
            this.where()?.own ?? '',
          ),
      });
    }
    await this.diagnostics.refresh(root);
    await this.refresh();
  }

  /** Creates a data set from this document (ADR 0127), and checks the project again. */
  private async createDataSet(name: string, level: number, prefix: string): Promise<void> {
    const root = this.root;
    if (root === undefined) return;
    const edited = { text: () => this.text(), apply: (text: string) => this.apply(text, false) };
    if (!(await createDataSet(root, edited, { name, level, prefix }))) return;
    await this.diagnostics.refresh(root);
    await this.refresh();
  }

  /**
   * Define term for a list kept outside this document (ADR 0159): the term added to the terms
   * document with the definition given in place, or that document made; the selection becomes a
   * reference to it, and the author stays in this document (ADR 0163). A message offers Undo,
   * which also takes the reference back, and Open, which shows the term in the terms document.
   */
  private async addTerm(term: string, key: string | undefined, definition: string): Promise<void> {
    const where = this.where();
    if (where === undefined) return;
    const { root, own } = where;
    const reread = async (): Promise<void> => {
      await this.diagnostics.refresh(root);
      await this.refresh();
    };
    const project = await this.diagnostics.load(root);
    const result = await addTerm(root, project, own, term, key, definition);
    if ('refused' in result) {
      void vscode.window.showWarningMessage(`Stanza: ${result.refused}`);
      if (result.open !== undefined) await this.openRecord({ path: result.open });
      return;
    }
    await this.post({ type: 'term-added', term, href: result.href });
    await reread();
    void vscode.window
      .showInformationMessage(
        `Stanza: ${result.said}`,
        ...(result.written.length > 0 ? ['Undo'] : []),
        'Open',
      )
      .then(async (chosen) => {
        if (chosen === 'Open') {
          await this.openRecord({ path: result.path, nodeId: result.target });
          return;
        }
        if (chosen !== 'Undo') return;
        const reason = await undoTerm(root, result);
        const unlinked = withoutLinks(this.text(), result.href);
        if (unlinked !== undefined) await this.apply(unlinked, false);
        await reread();
        if (reason !== undefined) await vscode.window.showWarningMessage(`Stanza: ${reason}`);
      });
  }

  /** Makes a table of this document data (ADR 0145), and checks the project again. */
  private async makeTableData(
    message: Extract<WebviewMessage, { type: 'make-table-data' }>,
  ): Promise<void> {
    const root = this.root;
    if (root === undefined) return;
    const edited = { text: () => this.text(), apply: (text: string) => this.apply(text, false) };
    const reread = async (): Promise<void> => {
      await this.diagnostics.refresh(root);
      await this.refresh();
    };
    const { table, name, label, fields, key } = message;
    const setup = { name, label, fields, ...(key !== undefined ? { key } : {}) };
    // A type of the name that nothing uses, as an undo in another session leaves it, is written
    // again rather than refused (B-441).
    const loaded = await this.diagnostics.load(root);
    const replacing =
      (loaded.settings?.recordTypes ?? []).some((type) => type.name === name) &&
      recordTypeUses(loaded, name).length === 0;
    if (
      !(await makeTableData(
        root,
        edited,
        { id: table },
        setup,
        reread,
        this.filing(root, name, table),
        replacing,
      ))
    ) {
      return;
    }
    await reread();
  }

  /** Gives the sections under a heading properties (ADR 0177), and checks the project again. */
  private async makeSectionData(
    message: Extract<WebviewMessage, { type: 'make-section-data' | 'use-section-type' }>,
  ): Promise<void> {
    const root = this.root;
    if (root === undefined) return;
    const edited = { text: () => this.text(), apply: (text: string) => this.apply(text, false) };
    const reread = async (): Promise<void> => {
      await this.diagnostics.refresh(root);
      await this.refresh();
    };
    const loaded = await this.diagnostics.load(root);
    const types = loaded.settings?.recordTypes ?? [];
    const { under } = message;
    let typing: SectionTyping;
    if (message.type === 'make-section-data') {
      const { name, label, fields, prefix, property } = message;
      typing = {
        kind: 'new',
        name,
        label,
        fields,
        ...(prefix !== undefined ? { prefix } : {}),
        ...(property !== undefined ? { property } : {}),
        replacing:
          types.some((type) => type.name === name) && recordTypeUses(loaded, name).length === 0,
      };
    } else {
      const recordType = types.find((type) => type.name === message.recordType);
      if (recordType === undefined) {
        await vscode.window.showWarningMessage(
          `Stanza: the sections were not given properties. The project has no type ${message.recordType}.`,
        );
        return;
      }
      // A set is of tables or of sections (ADR 0176): beside a set of another kind with the name
      // of the type, the sections are a set of their own.
      const same = loaded.data.find((set) => set.name === recordType.name);
      const own = same !== undefined && same.source.kind !== 'headings';
      typing = {
        kind: 'existing',
        recordType,
        ...(own
          ? {
              set: setNameOf(
                `${recordType.name}-sections`,
                new Set(loaded.data.map((set) => set.name)),
              ),
            }
          : {}),
      };
    }
    const type = typing.kind === 'new' ? typing.name : typing.recordType.name;
    const filed = this.filing(root, type);
    if (!(await makeSectionData(root, edited, under, typing, reread, filed))) return;
    await reread();
  }

  /**
   * Keeps an edit that made the type `name`, and the files written with it, to follow Undo
   * (B-489). The files stay when something but the edited table, if it is one, uses the type.
   */
  private filing(root: vscode.Uri, name: string, table = '') {
    return ({ before, after, files }: WrittenEdit): FollowedEdit =>
      this.follow({
        root,
        files,
        undoes: (text) => text === before,
        used: async () => {
          const project = await this.diagnostics.load(root);
          const path = this.where()?.own ?? '';
          const { document } = parseDocument(this.text());
          return otherUsesOfType(project, name, { path, document, table }) > 0;
        },
        needs: async (text) => {
          if (text === after) return true;
          const names = parseDocument(text).document.blocks.some(
            (block) =>
              (block.type === 'heading' && block.records?.type === name) ||
              (block.type === 'table' && (block.recordType === name || block.form === name)),
          );
          if (!names) return false;
          const { settings } = await this.diagnostics.load(root);
          return settings?.recordTypes?.every((type) => type.name !== name) ?? true;
        },
      });
  }

  /** Keeps an edit that project files were written with, to follow Undo (B-489). */
  private follow(edit: FiledEdit): FollowedEdit {
    const followed = new FollowedEdit(edit);
    if (this.filed.length === 0) this.latest = this.text();
    this.filed.push(followed);
    return followed;
  }

  /** After an undo or a redo: the project files written with the edit follow it (B-489). */
  private async followUndo(text: string, was: string): Promise<void> {
    const root = this.root;
    if (root === undefined) return;
    for (const edit of this.filed) {
      const followed = await edit.follow(text, was);
      if (followed === undefined) continue;
      await this.diagnostics.refresh(root);
      await this.refresh();
      if (followed.reason !== undefined) {
        void vscode.window.showWarningMessage(`Stanza: ${followed.reason}`);
      }
    }
  }

  /**
   * + Column on a table of data (ADR 0160): a property of its type and the column, after a
   * question when other tables or sections use the type; then checks the project again.
   */
  private async addTableColumn(table: string, column: number | undefined): Promise<void> {
    const where = this.where();
    if (where === undefined) return;
    const { root, own } = where;
    const document = parseDocument(this.text()).document;
    const found = document.blocks.find((block) => block.type === 'table' && block.id === table);
    const name = found?.type === 'table' ? found.recordType : undefined;
    const loaded = await this.diagnostics.load(root);
    const recordType = (loaded.settings?.recordTypes ?? []).find((type) => type.name === name);
    if (recordType === undefined) {
      await vscode.window.showWarningMessage(
        `Stanza: the column was not added. The project has no type ${name ?? 'for the table'}.`,
      );
      return;
    }
    const others = otherUsesOfType(loaded, recordType.name, { path: own, document, table });
    const ask =
      others === 0
        ? undefined
        : async (): Promise<boolean> => {
            const add = 'Add to the type';
            const chosen = await vscode.window.showWarningMessage(
              `Stanza: ${others === 1 ? 'one other table or section uses' : `${String(others)} other tables or sections use`} the type ${recordType.label}. A new column adds a property to the type, which they get too.`,
              { modal: true },
              add,
            );
            return chosen === add;
          };
    const edited = { text: () => this.text(), apply: (text: string) => this.apply(text, false) };
    const reread = async (): Promise<void> => {
      await this.diagnostics.refresh(root);
      await this.refresh();
    };
    const place = { table, ...(column !== undefined ? { column } : {}) };
    if (!(await addTableColumn(root, edited, place, recordType, ask, reread))) return;
    await reread();
  }

  /** Makes a table data of a record type of the project (ADR 0145), and checks it again. */
  private async useTableType(table: string, name: string, set: string | undefined): Promise<void> {
    const root = this.root;
    if (root === undefined) return;
    const { settings } = await this.diagnostics.configuration(root);
    const recordType = (settings?.recordTypes ?? []).find((type) => type.name === name);
    if (recordType === undefined) {
      await vscode.window.showWarningMessage(
        `Stanza: the table was not made data. The project has no type ${name}.`,
      );
      return;
    }
    const edited = { text: () => this.text(), apply: (text: string) => this.apply(text, false) };
    const reread = async (): Promise<void> => {
      await this.diagnostics.refresh(root);
      await this.refresh();
    };
    const use = { recordType, ...(set !== undefined ? { set } : {}) };
    if (!(await useTableType(root, edited, { id: table }, use, reread))) return;
    await reread();
  }

  private async applyMetadata(before: string, text: string): Promise<void> {
    let message = '';
    let ok = false;
    try {
      if (this.shown !== 'editor' || this.text() !== before) {
        message = 'The document changed. Reload properties before applying this draft.';
        this.fromWebview = undefined;
        await this.onDocumentChanged();
      } else if (!reviewText(text).ok || !reviewText(before).ok) {
        message =
          'Properties require valid canonical Stanza source. Open the document as text to inspect it.';
      } else {
        const previous = parseDocument(before).document;
        const next = parseDocument(text).document;
        if (serializeDocument({ ...next, meta: previous.meta }) !== before) {
          message = 'The properties edit also changes document content and was refused.';
        } else {
          ok = await this.apply(text);
          if (!ok)
            message = 'The properties edit was not applied. Inspect the document and try again.';
          else if (this.text() !== text) {
            ok = false;
            message =
              'The document changed while applying properties. Reload properties before retrying.';
            this.fromWebview = undefined;
            await this.onDocumentChanged();
          }
        }
      }
    } catch (error) {
      message = `The properties edit failed: ${reasonOf(error)}`;
      this.log.appendLine(message);
      await this.onDocumentChanged();
    }
    await this.post({ type: 'metadata-result', ok, message, text: ok ? text : this.text() });
  }

  private async onDocumentChanged(): Promise<void> {
    const text = this.text();
    const mark = this.changedOutside;
    const stay = this.savedRows && !mark;
    this.changedOutside = false;
    this.savedRows = false;
    if (text === this.fromWebview) return;
    this.fromWebview = undefined;
    const review = reviewText(text);
    if (!review.ok) {
      await this.refuseText(review);
      return;
    }
    if (this.shown === 'editor') {
      await this.post({
        type: 'external-text',
        text: review.text,
        ...(mark ? {} : { mark: false }),
        ...(stay ? { cursor: 'stay' as const } : {}),
      });
      // The webview has this text now. The event that says the file is not saved yet follows with
      // the same text, and sending it again would take back what the page did meanwhile (B-505).
      this.fromWebview = text;
      await this.round.post(undefined, false);
    } else await this.sendInit();
  }

  private async refuse(title: string, reasons: readonly { message: string }[]): Promise<void> {
    this.shown = 'refused';
    await this.post({ type: 'refused', title, reasons, canFormat: false });
  }

  /** Refuses a text that the visual editor cannot take, offering to format it when it can be. */
  private async refuseText(review: Extract<Review, { ok: false }>): Promise<void> {
    this.shown = 'refused';
    await this.post({
      type: 'refused',
      title:
        review.foreign === true
          ? 'This file is not a Stanza document'
          : review.newer === true
            ? 'This document needs a newer Stanza'
            : 'This file cannot be edited visually',
      reasons: review.reasons,
      canFormat: review.formatted !== undefined,
    });
  }

  /** Allows a mark in a style by editing the stylesheet. */
  private async declareVariant(style: string, mark: string): Promise<void> {
    const fix = parseFix(style, mark);
    await this.stylesheetChanged(
      fix === undefined || this.root === undefined
        ? { ok: false, message: 'The variant could not be declared.' }
        : await declareVariantInProject(this.root, fix.style, fix.mark),
    );
  }

  /**
   * Answers a change of the stylesheet that the webview asked for, which is saved with this document.
   * The new stylesheet is sent before the answer, so that the webview can try its command again.
   */
  private async stylesheetChanged(outcome: DeclareOutcome): Promise<void> {
    if (!outcome.ok) {
      await this.post({ type: 'declared', ok: false, message: outcome.message });
      return;
    }
    this.saves.saveWith(this.document.uri, outcome.document);
    await this.refresh();
    await this.post({ type: 'declared', ok: true, message: '' });
  }

  private async sendInit(): Promise<void> {
    const root = (this.root ??= await findRoot(this.document.uri));
    this.timer.hostStep('find project');
    if (root === undefined) {
      await this.refuse('This file is not in a Stanza project', [
        {
          message:
            'No keimeno.yaml was found in the folder of this file or in a folder above it, inside the workspace folder.',
        },
      ]);
      return;
    }
    const own = posix.relative(root.path, this.document.uri.path);
    this.watch(root);
    this.timer.hostStep('watch files');
    const configuration = await this.diagnostics.configuration(root);
    this.timer.hostStep('configuration');
    if (this.isDisposed()) return;
    if (
      configuration.settings === undefined ||
      configuration.stylesheet === undefined ||
      configuration.stylesheetText === undefined
    ) {
      await this.diagnostics.load(root);
      const reasons = configuration.diagnostics
        .filter((diagnostic) => diagnostic.severity === 'error')
        .slice(0, 10)
        .map((diagnostic) => ({ message: `${diagnostic.file}: ${diagnostic.message}` }));
      const newer = newerFormatIn(configuration.diagnostics) !== undefined;
      await this.refuse(
        newer ? 'This project needs a newer Stanza' : 'The project has errors',
        reasons,
      );
      return;
    }
    const review = reviewText(this.text());
    this.timer.hostStep('check text');
    if (!review.ok) {
      await this.refuseText(review);
      await this.diagnostics.load(root);
      return;
    }
    const { stylesheetText, settings } = configuration;
    const snapshot = this.diagnostics.current(root);
    const cached =
      snapshot?.diagnostics.some((diagnostic) => diagnostic.code === 'file-unreadable') === true
        ? undefined
        : snapshot;
    const knownIds = cached === undefined ? [] : usedIds(cached, own);
    // The headings of the other documents go with the IDs, for the list of references (B-125).
    const others = cached === undefined ? [] : otherHeadings(cached, own);
    this.timer.hostStep('used IDs');
    const fields = metadataFields(settings);
    // The record types are in the settings, so they go with the document (ADR 0113).
    const recordTypes = settings.recordTypes ?? [];
    const records = recordsViews(settings.documentTypes, cached?.data);
    // The sets of data go with the document when the project is read, else with project-ready.
    const dataSets = cached === undefined ? undefined : plainDataSets(cached.data, settings.terms);
    // What goes with init is sent; the images go after it, and the page starts with none.
    const sent = this.sent;
    sent.remember('stylesheet', stylesheetText);
    sent.remember('usedIds', knownIds);
    sent.remember('otherHeadings', others);
    sent.remember('buildValues', {});
    sent.remember('defaults', settings.defaults);
    sent.remember('fields', fields);
    sent.remember('linkSchemes', settings.linkSchemes ?? {});
    sent.remember('recordTypes', recordTypes);
    sent.remember('records', records);
    sent.remember('dataSets', dataSets);
    sent.forget('images');
    sent.remember('figureImages', { urls: {}, dropped: [] });
    const dismissed = dismissedHints(this.context.workspaceState, this.document.uri);
    const folded = foldedSections(this.context.workspaceState);
    // The kinds of hint new since this person last opened the document (ADR 0152).
    const version = this.version();
    const newKinds = newHintKinds(
      hintsSeen(this.context.workspaceState, this.document.uri),
      version,
    );
    this.shown = 'editor';
    // The page has this text, so an event with the same text, as of a save, sends nothing. Before,
    // it took back what was typed first in a document that was just opened (B-508).
    this.fromWebview = review.text;
    this.timer.initSent();
    await this.post({
      type: 'init',
      documentText: review.text,
      stylesheetText,
      defaults: settings.defaults,
      usedIds: knownIds,
      projectReady: cached !== undefined,
      ...(fields !== undefined ? { fields } : {}),
      ...(settings.linkSchemes !== undefined ? { linkSchemes: settings.linkSchemes } : {}),
      ...(dataSets !== undefined ? { dataSets } : {}),
      ...(recordTypes.length > 0 ? { recordTypes } : {}),
      ...(records.length > 0 ? { records } : {}),
      ...(dismissed.length > 0 ? { dismissedHints: dismissed } : {}),
      ...(others.length > 0 ? { otherHeadings: others } : {}),
      ...(keysShown(this.context.workspaceState) ? { showKeys: true } : {}),
      ...(authorCommentsHidden(this.context.workspaceState) ? { hideAuthorComments: true } : {}),
      ...(folded.length > 0 ? { foldedSections: folded } : {}),
      ...(newKinds.length > 0 ? { newHints: { version, kinds: [...newKinds] } } : {}),
    });
    await this.postImages(configuration.images);
    let loaded: LoadedProject;
    try {
      loaded = cached ?? (await this.diagnostics.load(root));
    } catch (error) {
      if (this.isDisposed()) return;
      const reason = reasonOf(error);
      this.log.appendLine(`The project could not be loaded: ${reason}`);
      await this.refuse('The project could not be loaded', [{ message: reason }]);
      return;
    }
    if (this.isDisposed()) return;
    if (
      this.text() !== review.text ||
      (await this.diagnostics.configuration(root)) !== configuration
    ) {
      await this.sendInit();
      return;
    }
    const unreadable = loaded.diagnostics.filter(
      (diagnostic) => diagnostic.code === 'file-unreadable',
    );
    if (unreadable.length > 0) {
      await this.refuse(
        'The project ID index is incomplete',
        unreadable.map((diagnostic) => ({
          message: `${diagnostic.file}: ${diagnostic.message}`,
        })),
      );
      return;
    }
    if (cached === undefined) {
      const ids = usedIds(loaded, own);
      const sets = plainDataSets(loaded.data, loaded.settings?.terms);
      sent.remember('usedIds', ids);
      sent.remember('dataSets', sets);
      const others = otherHeadings(loaded, own);
      sent.remember('otherHeadings', others);
      await this.post({
        type: 'project-ready',
        usedIds: ids,
        dataSets: sets,
        ...(others.length > 0 ? { otherHeadings: others } : {}),
      });
    }
    await this.postBuildValues(root, loaded);
    await this.postRecords(loaded);
    await this.postFigureImages(loaded, own);
    await this.postDiagnostics(loaded, own, true);
    await this.threads.post(loaded, own, true);
    await this.round.post(loaded, true);
    await this.postTutorial();
    if (this.revealing !== undefined) {
      await this.post({ type: 'reveal', ...this.revealing });
      this.revealing = undefined;
    }
  }

  /** Posts a message when the value it carries differs from the one sent last under its name. */
  private async postChanged(name: string, value: unknown, message: HostMessage): Promise<void> {
    if (this.sent.changed(name, value)) await this.post(message);
  }

  /** Tells the webview what the checks say about this document, when that is new or asked for. */
  private async postDiagnostics(loaded: LoadedProject, own: string, force: boolean): Promise<void> {
    const diagnostics = inlineDiagnostics(loaded, own);
    if (this.sent.changed('diagnostics', diagnostics) || force) {
      await this.post({ type: 'diagnostics', diagnostics });
    }
  }

  /** Watches the files of the project, which can change without this document changing. */
  private watch(root: vscode.Uri): void {
    if (this.watched === root.toString()) return;
    this.watched = root.toString();
    this.disposables.push(
      watchFiles(projectFilesPattern(root), () => {
        this.scheduleRefresh();
      }),
    );
  }

  private scheduleRefresh(): void {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(() => {
      this.enqueue(() => this.refresh());
    }, REFRESH_DELAY_MS);
  }

  /** Sends the images of the covers and title blocks when they differ from those sent last. */
  private async postImages(images: ReadonlyMap<string, ImageAsset>): Promise<void> {
    const urls = imageDataUrls(images);
    await this.postChanged('images', urls, { type: 'images', images: urls });
  }

  /** Sends the records in sections of the document types when they changed (ADR 0118). */
  private async postRecords(loaded: LoadedProject): Promise<void> {
    const records = recordsViews(loaded.settings?.documentTypes, loaded.data);
    await this.postChanged('records', records, { type: 'records', records });
  }

  /** Sends the images of the figures of this document when they differ from those sent last. */
  private async postFigureImages(loaded: LoadedProject, own: string): Promise<void> {
    const document = loaded.documents.find((entry) => entry.path === own)?.document;
    const { urls, dropped } = figureImageUrls(
      document,
      own,
      loaded.figureImages,
      MAX_TEXT_LENGTH,
      loaded.diagramPictures,
    );
    await this.postChanged(
      'figureImages',
      { urls, dropped },
      { type: 'figure-images', images: urls, ...(dropped.length > 0 ? { dropped } : {}) },
    );
  }

  /** The headings of the other documents, for the list of references, when they changed (B-125). */
  private async postOtherHeadings(loaded: LoadedProject, own: string): Promise<void> {
    const documents = otherHeadings(loaded, own);
    await this.postChanged('otherHeadings', documents, { type: 'other-headings', documents });
  }

  /** The version and the date a build would give, from Git, when they changed (ADR 0153). */
  private async postBuildValues(root: vscode.Uri, loaded: LoadedProject): Promise<void> {
    const state = await vscodeGitBuildState(root)();
    const pattern = (loaded.stylesheet?.values ?? DEFAULT_VALUE_FORMATS).date;
    const values =
      state === undefined
        ? {}
        : {
            version: gitVersion(state),
            ...(state.date !== undefined ? { date: formatDate(state.date, pattern) } : {}),
          };
    await this.postChanged('buildValues', values, { type: 'build-values', values });
  }

  /** The version of the extension, which the notice of new hints names (ADR 0152). */
  private version(): string {
    // The extension is there in VS Code; a host without it says no version.
    const json: unknown = (this.context.extension as vscode.Extension<unknown> | undefined)
      ?.packageJSON;
    const found =
      typeof json === 'object' && json !== null
        ? (json as Record<string, unknown>)['version']
        : undefined;
    return typeof found === 'string' ? found : '0.0.0';
  }

  /** Checks the project again, and tells the webview what changed of what it was sent. */
  private async refresh(): Promise<void> {
    const where = this.where();
    if (where === undefined) return;
    const { root, own } = where;
    const loaded = await this.diagnostics.load(root);
    const settings = loaded.settings;
    if (this.shown !== 'editor' || settings === undefined || loaded.stylesheet === undefined) {
      return;
    }
    const text = await storageOf(root).readText(settings.stylesheet);
    await this.postChanged('stylesheet', text, { type: 'stylesheet', text });
    await this.postImages(loaded.images);
    await this.postFigureImages(loaded, own);
    const ids = usedIds(loaded, own);
    await this.postChanged('usedIds', ids, { type: 'used-ids', ids });
    await this.postOtherHeadings(loaded, own);
    await this.postBuildValues(root, loaded);
    const { defaults } = settings;
    await this.postChanged('defaults', defaults, { type: 'defaults', defaults });
    const schemes = settings.linkSchemes ?? {};
    await this.postChanged('linkSchemes', schemes, { type: 'link-schemes', schemes });
    const types = settings.recordTypes ?? [];
    await this.postChanged('recordTypes', types, { type: 'record-types', types });
    await this.postRecords(loaded);
    // The views of the document draw from the sets of data (ADR 0111).
    const sets = plainDataSets(loaded.data, settings.terms);
    await this.postChanged('dataSets', sets, { type: 'data-sets', sets });
    const fields = metadataFields(settings);
    await this.postChanged('fields', fields, {
      type: 'metadata-fields',
      ...(fields !== undefined ? { fields } : {}),
    });
    await this.postDiagnostics(loaded, own, false);
    await this.threads.post(loaded, own, false);
    await this.round.post(loaded, false);
  }
}
