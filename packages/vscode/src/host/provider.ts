import * as vscode from 'vscode';
import type {
  SectionActionView,
  StyleFamilyView,
  StylesShownView,
  ZoomRequestView,
} from '../shared/protocol.js';
import type { StylesheetSaves } from './declare-variant.js';
import { EditorSession, type MeasuredActions } from './editor-session.js';
import { followReference, type Place } from './follow-reference.js';
import type { ProjectDiagnostics } from './project-diagnostics.js';
import { OpenTimer, type OpenDurations, type RecordMark } from './startup-times.js';
import { ZoomStatus, type ZoomShown, type ZoomTarget } from './zoom-status.js';
import type { StyleTarget } from './style-commands.js';

/** Opens `*.k.md` in the visual editor, bound to the text of the file (ADR 0025). */
export class StanzaEditorProvider
  implements vscode.CustomTextEditorProvider, ZoomTarget, StyleTarget, vscode.Disposable
{
  static readonly viewType = 'stanza.editor';

  /** The editor in front, if it is a Stanza editor; the status bar shows its zoom (ADR 0106). */
  private active: EditorSession | undefined;
  private readonly zoomStatus = new ZoomStatus();

  /** The open editors by document, to tell one of them to scroll. */
  private readonly sessions = new Map<string, EditorSession>();
  /** Blocks to scroll to in documents whose editor is about to open. */
  private readonly waiting = new Map<string, Place>();
  /** Who waits for the next editor of a document to be editable, by its URI (ADR 0101). */
  private readonly openWaiters = new Map<string, (durations: OpenDurations) => void>();

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly diagnostics: ProjectDiagnostics,
    private readonly log: vscode.OutputChannel,
    private readonly saves: StylesheetSaves,
    /** Set only when a measurement script asked for the timing file (ADR 0101). */
    private readonly record?: RecordMark,
  ) {}

  dispose(): void {
    this.zoomStatus.dispose();
  }

  zoomShown(): ZoomShown | undefined {
    return this.active?.zoomShown;
  }

  zoom(request: ZoomRequestView): void {
    this.active?.zoom(request);
  }

  /** Asks the document editor in front to show its Properties tab; whether there was one. */
  showPropertiesInActive(): boolean {
    return this.active?.showProperties() ?? false;
  }

  /** Asks the document editor in front to unlock or lock its view; whether there was one. */
  toggleViewLockInActive(): boolean {
    return this.active?.toggleViewLock() ?? false;
  }

  /** Asks the document editor in front for a new author comment (ADR 0192). */
  addAuthorCommentInActive(): boolean {
    return this.active?.addAuthorComment() ?? false;
  }

  /** Asks the document editor in front to show or hide the author comments. */
  toggleAuthorCommentsInActive(): boolean {
    return this.active?.toggleAuthorComments() ?? false;
  }

  stylesShown(): StylesShownView | undefined {
    return this.active?.stylesShown;
  }

  applyStyle(family: StyleFamilyView, style: string): void {
    this.active?.applyStyle(family, style);
  }

  /** Scrolls the editor of a document to a top-level block, if that document has one open. */
  reveal(uri: vscode.Uri, block: number): void {
    this.sessions.get(uri.toString())?.reveal({ block });
  }

  /** Opens the list of what a link can go to in the editor of a document, if it has one open. */
  makeReference(uri: vscode.Uri): void {
    this.sessions.get(uri.toString())?.makeReference();
  }

  /** Tells the tutorial, if it is open, that its Word file was opened (ADR 0222). */
  tutorialChanged(uri: vscode.Uri): void {
    void this.sessions.get(uri.toString())?.postTutorial();
  }

  /** Pastes text as it is in the editor of a document, if it has one open (B-543). */
  pasteText(uri: vscode.Uri, text: string): void {
    this.sessions.get(uri.toString())?.pasteText(text);
  }

  /** Makes the selected text a new term in the editor of a document, if it has one open. */
  defineTerm(uri: vscode.Uri): void {
    this.sessions.get(uri.toString())?.defineTerm();
  }

  /** Collapses or expands sections in the editor of a document, if it has one open (ADR 0125). */
  sections(uri: vscode.Uri, action: SectionActionView): void {
    this.sessions.get(uri.toString())?.sections(action);
  }

  /**
   * Asks the document editor in front to open the style editor at the style of the block at its
   * cursor (ADR 0107), and says whether there was one to ask.
   */
  editStylesFromActive(): boolean {
    return this.active?.editStyles() ?? false;
  }

  /**
   * Shows a document in the Stanza editor, in front, and scrolls to a block when one is given. The
   * editor may not be open yet, so the block is kept until it is.
   */
  async open(uri: vscode.Uri, block?: number, row?: number): Promise<void> {
    const key = uri.toString();
    if (block !== undefined) {
      const place: Place = { block, ...(row !== undefined ? { row } : {}) };
      const session = this.sessions.get(key);
      if (session === undefined) this.waiting.set(key, place);
      else session.reveal(place);
    }
    await vscode.commands.executeCommand('vscode.openWith', uri, StanzaEditorProvider.viewType);
  }

  /** Follows a link of a document (ADR 0121 for rows). */
  followReference(source: vscode.Uri, target: string): Promise<void> {
    return followReference(this.diagnostics, source, target, (uri, block, row) =>
      this.open(uri, block, row),
    );
  }

  /** Who waits for any editor to be editable (ADR 0101). */
  private readonly anyWaiters: ((uri: vscode.Uri) => void)[] = [];

  /** Resolves with the document of the next editor that has been painted editable. */
  anyOpen(): Promise<vscode.Uri> {
    return new Promise((done) => {
      this.anyWaiters.push(done);
    });
  }

  /** Resolves when the next editor of this document has been painted editable (ADR 0101). */
  nextOpen(uri: vscode.Uri): Promise<OpenDurations> {
    return new Promise((done) => {
      this.openWaiters.set(uri.toString(), done);
    });
  }

  /** Times actions in the open editor of a document, which then sends no changes (ADR 0101). */
  measureActions(uri: vscode.Uri, runs: number): Promise<MeasuredActions> | undefined {
    return this.sessions.get(uri.toString())?.measureActions(runs);
  }

  resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel): void {
    const key = document.uri.toString();
    const timer = new OpenTimer(
      document.fileName,
      (line) => {
        this.log.appendLine(line);
      },
      this.record,
    );
    timer.onDone = (durations) => {
      const waiter = this.openWaiters.get(key);
      this.openWaiters.delete(key);
      waiter?.(durations);
      for (const done of this.anyWaiters.splice(0)) done(document.uri);
    };
    const session = new EditorSession(
      this.context,
      this.diagnostics,
      this.log,
      this.saves,
      document,
      panel,
      (target) => this.followReference(document.uri, target),
      timer,
      this.record !== undefined,
    );
    this.sessions.set(key, session);
    const place = this.waiting.get(key);
    if (place !== undefined) {
      this.waiting.delete(key);
      session.reveal(place);
    }
    const track = (): void => {
      if (panel.active) this.active = session;
      else if (this.active === session) this.active = undefined;
      this.zoomStatus.show(this.zoomShown());
    };
    session.onZoomShown = track;
    panel.onDidChangeViewState(track);
    panel.onDidDispose(() => {
      this.sessions.delete(key);
      if (this.active === session) this.active = undefined;
      this.zoomStatus.show(this.zoomShown());
      session.dispose();
    });
    track();
    session.start();
  }
}
