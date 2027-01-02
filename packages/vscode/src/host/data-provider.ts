import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import { collectBlockIds, nodeIdFromRandomBytes, parseDataSource } from '@stanza/core';
import {
  dataFileFormat,
  editProjectFiles,
  newerFormatIn,
  type DataStep,
  type ProjectFiles,
} from '@stanza/format';
import {
  addRecord,
  changeRecord,
  loadProject,
  moveRecord,
  PROJECT_FILE,
  recordChangeCount,
  removeRecord,
  TYPES_FOLDER,
  type LoadedProject,
  type OwnedFile,
  type ProjectStorage,
  type RecordAnswer,
  type RecordEdit,
  type RecordMove,
} from '@stanza/project';
import {
  parseDataWebviewMessage,
  type DataHostMessage,
  type DataSelection,
  type DataWebviewMessage,
  type FieldDraft,
  type NewSet,
  type SectionChange,
  type SourcePlace,
} from '../shared/data-protocol.js';
import type { ProjectChange } from '../shared/project-settings.js';
import { buildDataHtml } from './data-html.js';
import { dataChangeCount, dataModel, placedViews, recordSets } from './data-model.js';
import { moveInDocument } from './record-moves.js';
import { fieldEffect, fieldSteps } from './field-change.js';
import { lineEdit } from './line-diff.js';
import { sectionEffect, sectionSteps } from './section-change.js';
import { projectEffect, projectSteps, reasonAtField, stylesheetsOf } from './project-settings.js';
import { changedFiles, readProjectFiles } from './record-setup.js';
import { findRoot, storageOf, uriInProject } from './project-files.js';
import { normalized } from './review.js';
import { SAVED_SCHEME, type OpenDocument } from './styles-provider.js';
import { chunkUris } from './webview-chunks.js';
import { WorkQueue } from './work-queue.js';
import { watchFiles } from './watch-files.js';

/** The view type of the document editor, whose tab Back to document looks for. */
const DOCUMENT_VIEW_TYPE = 'stanza.editor';
const REQUEST_LIFETIME_MS = 10_000;

/** A file this editor changed: a data file that Stanza owns, or the file of a record type. */
interface ChangedFile {
  readonly path: string;
  /** For a data file, what is needed to count the records changed. */
  readonly owned?: OwnedFile;
}

/** The new text of an owned file, or none when it stays as it is, and the place of the record. */
type Edit =
  | { readonly ok: true; readonly text: string | undefined; readonly place: number }
  | { readonly ok: false; readonly message: string };

/**
 * An answer of the project as an edit of the one owned file. A value that does not fit is written
 * too: the author sees it marked in the editor, where it is mended (ADR 0114).
 */
const editOf = (answer: RecordAnswer): Edit =>
  answer.outcome === 'refused'
    ? { ok: false, message: answer.message }
    : {
        ok: true,
        text: answer.files.find((file) => file.path === answer.path)?.text,
        place: answer.place,
      };

const sessions = new Map<string, DataSession>();
const selections = new Map<string, DataSelection>();
const origins = new Map<string, { readonly uri: vscode.Uri | undefined }>();

/** Keeps a request for the editor of a project file until it takes it up, or for a while. */
function request<T>(map: Map<string, T>, uri: vscode.Uri, value: T): void {
  const key = uri.toString();
  map.set(key, value);
  setTimeout(() => {
    if (map.get(key) === value) map.delete(key);
  }, REQUEST_LIFETIME_MS);
  sessions.get(key)?.deliver();
}

/**
 * Saves the data editor in front: its project file, as VS Code saves it, and the data files it
 * changed (ADR 0114). Bound to Ctrl+S in the data editor, since VS Code may not save a project
 * file that has no changes of its own.
 */
export async function saveActiveDataEditor(): Promise<void> {
  const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
  const session =
    input instanceof vscode.TabInputCustom && input.viewType === DataEditorProvider.viewType
      ? sessions.get(input.uri.toString())
      : undefined;
  await session?.settled();
  await vscode.commands.executeCommand('workbench.action.files.save');
  await session?.saveDataFiles();
}

/** Asks the data editor of a project file to show a set or a record type (ADR 0114). */
export function requestDataSelection(uri: vscode.Uri, selection: DataSelection): void {
  request(selections, uri, selection);
}

/** Tells the data editor which document editor it was opened from, for Back to document. */
export function requestDataOrigin(uri: vscode.Uri, origin: vscode.Uri | undefined): void {
  request(origins, uri, { uri: origin });
}

/** The top-level block of a document that holds a block, by its ID. */
function topBlockOf(project: LoadedProject, path: string, nodeId: string): number | undefined {
  const document = project.documents.find((each) => each.path === path)?.document;
  if (document === undefined) return undefined;
  const found = collectBlockIds(document).find((each) => each.id === nodeId);
  const index = found === undefined ? undefined : /^blocks\[(\d+)\]/.exec(found.path)?.[1];
  return index === undefined ? undefined : Number(index);
}

/** The value of a new set in the catalogue, as `keimeno.yaml` writes it (ADR 0108). */
const setValue = (set: NewSet): Record<string, string> => ({
  ...(set.source !== undefined ? { source: set.source } : {}),
  ...(set.documents !== undefined ? { documents: set.documents } : {}),
  ...(set.type !== undefined ? { type: set.type } : {}),
});

/**
 * The data editor (ADR 0114): a custom editor of the data part of `keimeno.yaml`, bound to the text
 * of the file. Every change is a text edit of the file that keeps its comments (ADR 0035), so it is
 * saved, undone and shown in Diff as any edit. It is opened on purpose, never by default.
 */
export class DataEditorProvider implements vscode.CustomTextEditorProvider {
  static readonly viewType = 'stanza.data';

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly log: vscode.OutputChannel,
    private readonly openDocument: OpenDocument = () => Promise.resolve(),
  ) {}

  resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel): void {
    const session = new DataSession(this.context, this.log, document, panel, this.openDocument);
    panel.onDidDispose(() => {
      session.dispose();
    });
    session.start();
  }
}

class DataSession {
  private readonly disposables: vscode.Disposable[] = [];
  private readonly queue = new WorkQueue((line) => {
    this.log.appendLine(line);
  });
  /** The file has been shown to be the project file at its root, so it may be edited. */
  private accepted = false;
  private changes = 0;
  private originUri: vscode.Uri | undefined;
  /** The project as it was last loaded, to find where a record is. */
  private project: LoadedProject | undefined;
  /** A reload is waiting in the queue, so another is not needed. */
  private reloading = false;
  /**
   * The data files and type files (ADR 0151) this editor changed, by URI, with what is needed to
   * count their changes. They wait to be saved, and are saved with the project file.
   */
  private readonly changedFiles = new Map<string, ChangedFile>();

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly log: vscode.OutputChannel,
    private readonly document: vscode.TextDocument,
    private readonly panel: vscode.WebviewPanel,
    private readonly openDocument: OpenDocument,
  ) {}

  start(): void {
    const { webview } = this.panel;
    const dist = vscode.Uri.joinPath(this.context.extensionUri, 'dist');
    webview.options = { enableScripts: true, localResourceRoots: [dist] };
    webview.html = buildDataHtml({
      scriptUri: webview.asWebviewUri(vscode.Uri.joinPath(dist, 'data.js')).toString(),
      nonce: randomBytes(16).toString('base64'),
      cspSource: webview.cspSource,
      preloadUris: chunkUris(webview, dist),
    });
    const reload = (): void => {
      if (this.reloading) return;
      this.reloading = true;
      this.enqueue(async () => {
        this.reloading = false;
        await this.sendModel();
      });
    };
    this.disposables.push(
      webview.onDidReceiveMessage((raw: unknown) => {
        this.enqueue(() => this.onMessage(parseDataWebviewMessage(raw)));
      }),
      vscode.workspace.onDidChangeTextDocument((event) => {
        const changed = event.document.uri.toString();
        if (changed !== this.document.uri.toString() && !this.changedFiles.has(changed)) return;
        reload();
        this.enqueue(() => this.sendChanges());
      }),
      vscode.workspace.onDidSaveTextDocument((saved) => {
        if (saved.uri.toString() === this.document.uri.toString()) {
          // The data files changed here are saved with the project file, as a stylesheet changed
          // from a document is saved with the document.
          this.enqueue(() => this.saveDataFiles());
          this.enqueue(() => this.sendChanges());
        } else {
          reload();
          if (this.changedFiles.has(saved.uri.toString())) this.enqueue(() => this.sendChanges());
        }
      }),
    );
    // The data files of the catalogue change on disk, from other tools too (ADR 0112).
    this.disposables.push(watchFiles('**/*.{csv,json,yaml,yml,md}', reload));
    const tabs = vscode.window.tabGroups as vscode.TabGroups | undefined;
    if (tabs !== undefined) {
      this.disposables.push(
        tabs.onDidChangeTabs(() => {
          this.enqueue(() => this.checkOrigin());
        }),
      );
    }
    sessions.set(this.document.uri.toString(), this);
  }

  /** The data files and type files this editor changed that are not saved yet. */
  private unsavedDataFiles(): { document: vscode.TextDocument; file: ChangedFile }[] {
    return vscode.workspace.textDocuments.flatMap((document) => {
      const file = this.changedFiles.get(document.uri.toString());
      return file !== undefined && document.isDirty ? [{ document, file }] : [];
    });
  }

  /** Waits for the changes that the page sent before now, such as that of the field being left. */
  settled(): Promise<void> {
    return new Promise((resolve) => {
      this.enqueue(() => {
        resolve();
        return Promise.resolve();
      });
    });
  }

  /** Saves the data files this editor changed. */
  async saveDataFiles(): Promise<void> {
    for (const { document, file } of this.unsavedDataFiles()) {
      if (!(await document.save())) {
        await this.post({ type: 'edit-refused', message: `${file.path} was not saved.` });
      }
    }
  }

  dispose(): void {
    if (sessions.get(this.document.uri.toString()) === this) {
      sessions.delete(this.document.uri.toString());
    }
    for (const disposable of this.disposables) disposable.dispose();
  }

  /** Gives the page what was asked for it, once the editor has started. */
  deliver(): void {
    this.enqueue(() => this.sendRequests());
  }

  private enqueue(work: () => Promise<void>): void {
    this.queue.add(work);
  }

  private async post(message: DataHostMessage): Promise<void> {
    await this.panel.webview.postMessage(message);
  }

  private text(): string {
    return normalized(this.document.getText());
  }

  private static documentEditorOpen(uri: vscode.Uri): boolean {
    const tabs = vscode.window.tabGroups as vscode.TabGroups | undefined;
    if (tabs === undefined) return true;
    return tabs.all.some((group) =>
      group.tabs.some(
        (tab) =>
          tab.input instanceof vscode.TabInputCustom &&
          tab.input.viewType === DOCUMENT_VIEW_TYPE &&
          tab.input.uri.toString() === uri.toString(),
      ),
    );
  }

  private async checkOrigin(): Promise<void> {
    if (this.originUri === undefined || DataSession.documentEditorOpen(this.originUri)) return;
    this.originUri = undefined;
    await this.post({ type: 'origin' });
  }

  private async sendRequests(): Promise<void> {
    if (!this.accepted) return;
    const key = this.document.uri.toString();
    const origin = origins.get(key);
    if (origin !== undefined) {
      origins.delete(key);
      this.originUri = origin.uri;
      const path = origin.uri?.path ?? '';
      await this.post(
        origin.uri === undefined
          ? { type: 'origin' }
          : { type: 'origin', document: path.slice(path.lastIndexOf('/') + 1) },
      );
    }
    const selection = selections.get(key);
    if (selection !== undefined) {
      selections.delete(key);
      await this.post({ type: 'select', selection });
    }
  }

  /** The editor takes only the project file at the root of its project. */
  private async sendInit(): Promise<void> {
    const root = await findRoot(this.document.uri);
    if (
      root === undefined ||
      uriInProject(root, PROJECT_FILE).toString() !== this.document.uri.toString()
    ) {
      await this.post({
        type: 'refused',
        title: 'This file is not the project file of a Stanza project',
        reasons: [
          { message: `The data editor opens the ${PROJECT_FILE} at the root of a project.` },
        ],
      });
      return;
    }
    this.accepted = true;
    await this.sendModel();
    await this.sendRequests();
    await this.sendChanges();
  }

  /**
   * The files of the project as this editor has them: the project file and the data files it
   * changed as they are open, saved or not, and the others as they are on disk.
   */
  private storage(root: vscode.Uri): ProjectStorage {
    const disk = storageOf(root);
    const text = this.text();
    // A data file with changes that are not saved is read as it is open, as the project file is.
    const unsaved = new Map(
      this.unsavedDataFiles().map(({ document, file }) => [file.path, document.getText()]),
    );
    return {
      readText: (path) =>
        path === PROJECT_FILE
          ? Promise.resolve(text)
          : unsaved.has(path)
            ? Promise.resolve(unsaved.get(path) ?? '')
            : disk.readText(path),
      readBytes: (path) =>
        unsaved.has(path)
          ? Promise.resolve(new TextEncoder().encode(unsaved.get(path)))
          : disk.readBytes(path),
      list: (directory) => disk.list(directory),
      writeFile: (path, content) => disk.writeFile(path, content),
      writeText: (path, written) => disk.writeText(path, written),
    };
  }

  /**
   * Reads the project with the text of the project file as it is in the editor, saved or not, and
   * the other files as they are on disk, and sends what the editor shows.
   */
  private async sendModel(): Promise<void> {
    if (!this.accepted) return;
    const root = await findRoot(this.document.uri);
    if (root === undefined) return;
    const project = await loadProject(this.storage(root));
    this.project = project;
    if (project.settings === undefined) {
      // The record types in files of their own are part of the project file (ADR 0151).
      const errors = project.diagnostics.filter(
        (diagnostic) =>
          (diagnostic.file === PROJECT_FILE || diagnostic.file.startsWith(`${TYPES_FOLDER}/`)) &&
          diagnostic.severity === 'error',
      );
      await this.post({
        type: 'refused',
        title:
          newerFormatIn(errors) === undefined
            ? `${PROJECT_FILE} has errors`
            : 'This project needs a newer Stanza',
        reasons: errors.slice(0, 10).map((error) => {
          const file = error.file === PROJECT_FILE ? '' : `${error.file}: `;
          const path = error.path === undefined ? '' : `${error.path}: `;
          return { message: `${file}${path}${error.message}` };
        }),
      });
      return;
    }
    const stylesheets = await stylesheetsOf(this.storage(root), project.settings.stylesheet);
    await this.post({ type: 'model', model: dataModel(project, project.settings, stylesheets) });
  }

  private async sendChanges(): Promise<void> {
    if (!this.accepted) return;
    let count = 0;
    if (this.document.isDirty) {
      try {
        const saved = new TextDecoder().decode(
          await vscode.workspace.fs.readFile(this.document.uri),
        );
        count = dataChangeCount(normalized(saved), this.text());
      } catch {
        count = 1;
      }
    }
    for (const { document, file } of this.unsavedDataFiles()) {
      try {
        const saved = new TextDecoder().decode(await vscode.workspace.fs.readFile(document.uri));
        const now = normalized(document.getText());
        count +=
          file.owned === undefined
            ? Number(normalized(saved) !== now)
            : recordChangeCount(normalized(saved), now, file.owned);
      } catch {
        count += 1;
      }
    }
    if (count === this.changes) return;
    this.changes = count;
    await this.post({ type: 'changes', count });
  }

  private async onMessage(message: DataWebviewMessage | undefined): Promise<void> {
    switch (message?.type) {
      case 'ready':
        await this.sendInit();
        return;
      case 'open-as-text':
        await vscode.commands.executeCommand('workbench.action.reopenTextEditor');
        return;
      case 'diff':
        if (this.accepted) await this.showDiff();
        return;
      case 'back-to-document':
        await this.backToDocument();
        return;
      case 'open-source':
        if (this.accepted) await this.openSource(message.source);
        return;
      case 'add-set':
        if (this.accepted) {
          await this.editSteps([
            {
              part: { part: 'data-set', set: message.set.name },
              change: { kind: 'add', value: setValue(message.set) },
            },
          ]);
        }
        return;
      case 'add-choice-value':
        if (this.accepted) {
          await this.editSteps([
            {
              part: {
                part: 'choice-value',
                recordType: message.recordType,
                field: message.field,
                value: message.value,
              },
              change: { kind: 'add' },
            },
          ]);
        }
        return;
      case 'preview-field':
        if (this.accepted) await this.previewField(message.request, message);
        return;
      case 'change-field':
        if (this.accepted) await this.changeField(message);
        return;
      case 'add-field':
        if (this.accepted) {
          await this.editSteps([
            {
              part: { part: 'field', recordType: message.recordType, field: message.name },
              change: { kind: 'add', value: { type: 'text' } },
            },
          ]);
        }
        return;
      case 'move-field':
        if (this.accepted) {
          await this.editSteps([
            {
              part: { part: 'field', recordType: message.recordType, field: message.field },
              change: { kind: 'move', to: message.to },
            },
          ]);
        }
        return;
      case 'edit-record':
        if (this.accepted) {
          const { set, record, field, value } = message;
          await this.editOwnedFile(set, async (project, storage) =>
            editOf(
              await changeRecord(project, storage, { set, record, values: { [field]: value } }),
            ),
          );
        }
        return;
      case 'add-record':
        if (this.accepted) {
          const { set } = message;
          const generate = (): string => nodeIdFromRandomBytes(randomBytes(10));
          const added = await this.editOwnedFile(set, async (project, storage) =>
            editOf(await addRecord(project, storage, { set, values: {}, generate })),
          );
          if (added !== undefined) {
            await this.post({ type: 'record-added', set: message.set, place: added });
          }
        }
        return;
      case 'remove-record':
        if (this.accepted) {
          await this.editOwnedFile(message.set, async (_project, storage, file) =>
            removeRecord(await storage.readText(file.path), file, message.record),
          );
        }
        return;
      case 'move-record':
        if (this.accepted) {
          const { set, record, before } = message;
          await this.moveRecord({ set, record, ...(before !== undefined ? { before } : {}) });
        }
        return;
      case 'add-section':
        if (this.accepted) {
          const type = this.documentType(message.documentType);
          await this.editSteps([
            {
              part: {
                part: 'section',
                documentType: message.documentType,
                index: type?.sections.length ?? 0,
              },
              // Optional, so a new section breaks no document.
              change: { kind: 'add', value: { heading: message.heading, required: false } },
            },
          ]);
        }
        return;
      case 'preview-section':
        if (this.accepted) await this.previewSection(message.request, message);
        return;
      case 'change-section':
        if (this.accepted) await this.changeSection(message);
        return;
      case 'preview-project':
        if (this.accepted) await this.previewProject(message.request, message.change);
        return;
      case 'change-project':
        if (this.accepted) await this.changeProject(message.change);
        return;
      case 'edit-styles':
        await vscode.commands.executeCommand('stanza.editStyles');
        return;
      case undefined:
        return;
    }
  }

  /**
   * Moves a record among the others (ADR 0185): in an owned data file, or in the document that it is
   * a section or a row of. That document waits to be saved too, as a data file does.
   */
  private async moveRecord(move: RecordMove): Promise<void> {
    const loaded = this.project?.data.find((each) => each.name === move.set);
    if (loaded?.source.kind === 'file') {
      await this.editOwnedFile(move.set, async (project, storage) =>
        editOf(await moveRecord(project, storage, move)),
      );
      return;
    }
    const root = await findRoot(this.document.uri);
    if (root === undefined || this.project === undefined) return;
    const moved = await moveInDocument(root, this.project, move, (path, uri, dirty) => {
      // The changes of an author in the document editor are not saved with the project file.
      if (dirty && !this.changedFiles.has(uri.toString())) {
        return `${path} has changes that are not saved. Save or undo them first.`;
      }
      // Known before the edit is applied, since VS Code tells of the change while applying it.
      this.changedFiles.set(uri.toString(), { path });
      return undefined;
    });
    if ('refused' in moved) await this.post({ type: 'edit-refused', message: moved.refused });
  }

  /** The data file of a set that Stanza owns (ADR 0112), or why there is none to write. */
  private ownedFile(set: string): OwnedFile | string {
    const settings = this.project?.settings;
    const entry = settings?.data?.find((each) => each.name === set);
    const source = entry?.source === undefined ? undefined : parseDataSource(entry.source);
    if (entry?.owned !== true || source?.kind !== 'file') {
      return `The set "${set}" is not in a data file that Stanza owns, so the data editor does not write it.`;
    }
    const type = settings?.recordTypes?.find((each) => each.name === entry.type);
    const format = dataFileFormat(source.path);
    if (type === undefined || format === undefined) {
      return `The set "${set}" has no record type or no data file format that Stanza reads.`;
    }
    return { path: source.path, format, type };
  }

  /**
   * Edits an owned data file through VS Code, so that the edit can be undone in the file. It is not
   * saved: it waits, as an edit of the project file does, and is saved with it. Gives the place of
   * the record edited.
   */
  private async editOwnedFile(
    set: string,
    change: (
      project: LoadedProject,
      storage: ProjectStorage,
      file: OwnedFile,
    ) => Promise<Edit | RecordEdit>,
  ): Promise<number | undefined> {
    const root = await findRoot(this.document.uri);
    const file = this.ownedFile(set);
    const { project } = this;
    if (typeof file === 'string' || root === undefined || project === undefined) {
      if (typeof file === 'string') await this.post({ type: 'edit-refused', message: file });
      return undefined;
    }
    const uri = uriInProject(root, file.path);
    let document: vscode.TextDocument;
    try {
      document = await vscode.workspace.openTextDocument(uri);
    } catch {
      await this.post({ type: 'edit-refused', message: `${file.path} cannot be opened.` });
      return undefined;
    }
    const text = normalized(document.getText());
    // The edit is made in the text as it is open here, saved or not.
    const disk = this.storage(root);
    const result = await change(
      project,
      {
        ...disk,
        readText: (path) => (path === file.path ? Promise.resolve(text) : disk.readText(path)),
        readBytes: (path) =>
          path === file.path
            ? Promise.resolve(new TextEncoder().encode(text))
            : disk.readBytes(path),
      },
      file,
    );
    if (!result.ok) {
      await this.post({ type: 'edit-refused', message: result.message });
      return undefined;
    }
    const edit = lineEdit(text, result.text ?? text);
    if (edit !== undefined) {
      const workspaceEdit = new vscode.WorkspaceEdit();
      workspaceEdit.replace(
        uri,
        new vscode.Range(edit.start.line, edit.start.character, edit.end.line, edit.end.character),
        edit.text,
      );
      // It waits to be saved with the project file, and counts among the changes until then.
      // Known before the edit is applied, since VS Code tells of the change while applying it.
      this.changedFiles.set(uri.toString(), { path: file.path, owned: file });
      if (!(await vscode.workspace.applyEdit(workspaceEdit))) {
        await this.post({
          type: 'edit-refused',
          message: `The edit of ${file.path} was not applied.`,
        });
        return undefined;
      }
    }
    return result.place;
  }

  private documentType(name: string) {
    return this.project?.settings?.documentTypes?.find((each) => each.name === name);
  }

  /** Tells the page what a change of a section's rule would do, before it is kept (ADR 0114). */
  private async previewSection(
    request: number,
    change: { documentType: string; index: number; change: SectionChange },
  ): Promise<void> {
    const project = this.project;
    const type = this.documentType(change.documentType);
    if (project === undefined || type === undefined || change.index >= type.sections.length) {
      return;
    }
    const effect = sectionEffect(
      await this.files(),
      project.documents,
      type,
      change.index,
      change.change,
    );
    await this.post({ type: 'section-effect', request, effect });
  }

  private async changeSection(change: {
    documentType: string;
    index: number;
    change: SectionChange;
  }): Promise<void> {
    const type = this.documentType(change.documentType);
    if (type === undefined || change.index >= type.sections.length) {
      await this.post({
        type: 'edit-refused',
        message: `There is no section ${String(change.index + 1)} of the document type "${change.documentType}".`,
      });
      return;
    }
    await this.editSteps(sectionSteps(type, change.index, change.change));
  }

  /**
   * Tells the page what a change of the project would do to the documents, before it is kept (ADR
   * 0215): the project is loaded again with the change, and its problems are compared.
   */
  private async previewProject(request: number, change: ProjectChange): Promise<void> {
    const root = await findRoot(this.document.uri);
    if (root === undefined) return;
    const edit = editProjectFiles(await this.files(), projectSteps(change));
    const storage = this.storage(root);
    const effect = edit.ok
      ? projectEffect(
          await loadProject(storage),
          await loadProject({
            ...storage,
            readText: (path) =>
              path === PROJECT_FILE ? Promise.resolve(edit.project) : storage.readText(path),
          }),
        )
      : { breaks: [], fits: [], refused: reasonAtField(edit.message) };
    await this.post({ type: 'project-effect', request, effect });
  }

  /** Writes a change of the project; a setting that is refused says so at its field. */
  private async changeProject(change: ProjectChange): Promise<void> {
    const refused = await this.editSteps(projectSteps(change), change.kind !== 'setting');
    if (refused !== undefined && change.kind === 'setting') {
      await this.post({
        type: 'setting-refused',
        setting: change.setting,
        message: reasonAtField(refused),
      });
    }
  }

  private recordType(name: string) {
    return this.project?.settings?.recordTypes?.find((each) => each.name === name);
  }

  /** Tells the page what a change of a field would do, before it is kept (ADR 0114). */
  private async previewField(
    request: number,
    change: { recordType: string; field: string; draft?: FieldDraft },
  ): Promise<void> {
    const project = this.project;
    const type = this.recordType(change.recordType);
    if (project?.settings === undefined || type === undefined) return;
    const effect = fieldEffect(
      await this.files(),
      project,
      recordSets(project, project.settings),
      placedViews(project),
      type,
      change.field,
      change.draft,
    );
    await this.post({ type: 'field-effect', request, effect });
  }

  private async changeField(change: {
    recordType: string;
    field: string;
    draft?: FieldDraft;
  }): Promise<void> {
    const type = this.recordType(change.recordType);
    if (type === undefined) {
      await this.post({
        type: 'edit-refused',
        message: `There is no record type "${change.recordType}".`,
      });
      return;
    }
    await this.editSteps(fieldSteps(type, change.field, change.draft));
  }

  /** Diff of the project file, and of the data files changed here when there are any. */
  private async showDiff(): Promise<void> {
    const savedOf = (uri: vscode.Uri): vscode.Uri =>
      vscode.Uri.from({ scheme: SAVED_SCHEME, path: uri.path, query: uri.toString() });
    const data = this.unsavedDataFiles();
    if (data.length === 0) {
      await vscode.commands.executeCommand(
        'vscode.diff',
        savedOf(this.document.uri),
        this.document.uri,
        `${PROJECT_FILE} (saved) ↔ changes`,
      );
      return;
    }
    const files = [
      ...(this.document.isDirty ? [this.document.uri] : []),
      ...data.map(({ document }) => document.uri),
    ];
    await vscode.commands.executeCommand(
      'vscode.changes',
      'Data (saved) ↔ changes',
      files.map((uri) => [uri, savedOf(uri), uri]),
    );
  }

  private async backToDocument(): Promise<void> {
    if (this.originUri === undefined) return;
    if (!DataSession.documentEditorOpen(this.originUri)) {
      await this.checkOrigin();
      return;
    }
    await vscode.commands.executeCommand('vscode.openWith', this.originUri, DOCUMENT_VIEW_TYPE);
  }

  /** Opens where a record or a problem is: a document at its block, or a file at its line. */
  private async openSource(source: SourcePlace): Promise<void> {
    const root = await findRoot(this.document.uri);
    if (root === undefined) return;
    const uri = uriInProject(root, source.path);
    if (source.path.endsWith('.k.md')) {
      const block =
        source.nodeId === undefined || this.project === undefined
          ? undefined
          : topBlockOf(this.project, source.path, source.nodeId);
      await this.openDocument(uri, block ?? 0);
      return;
    }
    const line = Math.max(0, (source.line ?? 1) - 1);
    try {
      await vscode.window.showTextDocument(uri, {
        selection: new vscode.Range(line, 0, line, 0),
      });
    } catch {
      await vscode.window.showErrorMessage(`Stanza: could not open "${source.path}".`);
    }
  }

  /**
   * The project file as it is in this editor, and the type files (ADR 0151) as they are open, saved
   * or not, or else on disk.
   */
  private async files(): Promise<ProjectFiles> {
    const root = await findRoot(this.document.uri);
    if (root === undefined) return { project: this.text(), types: new Map() };
    const open = (path: string): string | undefined =>
      path === PROJECT_FILE
        ? this.text()
        : vscode.workspace.textDocuments
            .find((document) => document.uri.toString() === uriInProject(root, path).toString())
            ?.getText();
    try {
      return await readProjectFiles(root, open);
    } catch {
      return { project: this.text(), types: new Map() };
    }
  }

  /**
   * Makes the steps in the files they are about (ADR 0151): the project file in this editor, and a
   * type file of its own through VS Code, where it waits to be saved with the project file, as a
   * data file does. Only the lines that differ change. A refusal is given back, and told to the page
   * unless the caller does that.
   */
  private async editSteps(steps: readonly DataStep[], tell = true): Promise<string | undefined> {
    const refused = async (message: string): Promise<string> => {
      if (tell) await this.post({ type: 'edit-refused', message });
      return message;
    };
    const root = await findRoot(this.document.uri);
    if (root === undefined) return undefined;
    const files = await this.files();
    const result = editProjectFiles(files, steps);
    if (!result.ok) return refused(result.message);
    if (result.created.size > 0) return refused('The data editor makes no record types.');
    for (const file of changedFiles(files, result)) {
      const uri = file.path === PROJECT_FILE ? this.document.uri : uriInProject(root, file.path);
      const change = lineEdit(file.before ?? '', file.after);
      if (change === undefined) continue;
      if (file.path !== PROJECT_FILE) {
        // Opened, so that the edit can be undone in the file and is saved with the project file.
        await vscode.workspace.openTextDocument(uri);
        this.changedFiles.set(uri.toString(), { path: file.path });
      }
      const workspaceEdit = new vscode.WorkspaceEdit();
      workspaceEdit.replace(
        uri,
        new vscode.Range(
          change.start.line,
          change.start.character,
          change.end.line,
          change.end.character,
        ),
        change.text,
      );
      if (!(await vscode.workspace.applyEdit(workspaceEdit))) {
        return refused(`The edit of ${file.path} was not applied.`);
      }
    }
    return undefined;
  }
}
