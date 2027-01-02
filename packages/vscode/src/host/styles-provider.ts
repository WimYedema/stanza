import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import { chunkUris } from './webview-chunks.js';
import {
  BUILT_IN_BREAK_STYLE,
  DEFAULT_BREAK_STYLE,
  breakStyles,
  noteStyles,
  noteStylesOfKinds,
  BUILT_IN_NOTE_STYLE,
  DEFAULT_NOTE_STYLE,
  HARDCODED_FIELD_NAMES,
  defaultLabel,
  isStyleName,
  withBuiltInStyles,
  type CheckLevel,
  type ProjectSettings,
  type StyleFamily,
  type StyleName,
  type Stylesheet,
  type VariantMark,
  type ColorValue,
} from '@stanza/core';
import {
  copyPart,
  renamePart,
  applyCoverPreset,
  placeTitle,
  paragraphStyleValue,
  newerFormatIn,
  parseStylesheet,
  setBlock,
  setProperty,
  stylesheetChangeCount,
  unsetProperty,
  type StylesheetEdit,
} from '@stanza/format';
import {
  layoutRemovalBlocker,
  layoutUses,
  loadProject,
  projectImages,
  styleSamples,
  cellStyleUses,
  styleUsage,
  type CellStyleUse,
  useText,
  type LoadedDocument,
  type StyleUse,
  type StyleUsage,
} from '@stanza/project';
import {
  parseStylesWebviewMessage,
  type LayoutsView,
  type NewColor,
  type NewProperty,
  type ProjectProperties,
  type StyleKind,
  type StyleUseCount,
  type StylesHostMessage,
  type StylesWebviewMessage,
  type UseView,
} from '../shared/styles-protocol.js';
import { imageDataUrls } from './cover-images.js';
import { lineEdit } from './line-diff.js';
import { findRoot, storageOf } from './project-files.js';
import { restoreProjectFiles, writeProjectFilesKept, type WrittenFile } from './record-setup.js';
import { normalized } from './review.js';
import { removalBlockers } from './style-removal.js';
import { buildStylesHtml } from './styles-html.js';
import { locateStylesheet } from './styles-project.js';
import { LayoutRename, planLayoutRename } from './page-layouts.js';
import { FollowedEdit } from './undone-files.js';
import { WorkQueue } from './work-queue.js';
import { watchFiles } from './watch-files.js';

const FAMILY: Record<StyleKind, StyleFamily> = {
  'paragraph-style': 'paragraph',
  'character-style': 'character',
  'table-style': 'table',
  'break-style': 'break',
  'note-style': 'note',
  'cell-style': 'cell',
};

/** A style to select in the style editor of a stylesheet (ADR 0054). */
export interface StyleSelection {
  readonly kind: StyleKind;
  readonly name: string;
  /** A mark of a paragraph style, whose cell the marks grid selects (ADR 0107). */
  readonly mark?: VariantMark;
  /** The text of the block the person came from, which the sample of the style shows. */
  readonly text?: string;
}

/** Opens a document in the Stanza editor at a top-level block. */
export type OpenDocument = (uri: vscode.Uri, block: number) => Promise<void>;

/** The view type of the document editor, whose tab Back to document looks for. */
const DOCUMENT_VIEW_TYPE = 'stanza.editor';

const SELECTION_LIFETIME_MS = 10_000;

/** The open editors by the URI of their stylesheet, and the selections that wait for one. */
const sessions = new Map<string, StylesSession>();
const requested = new Map<string, StyleSelection>();

/** The page layout of a document that the style editor was opened from (ADR 0096). */
export interface DocumentLayout {
  readonly name: string;
  /** The file name of the document; absent for a layout that was just imported. */
  readonly document?: string;
  /** The document, relative to the project root, whose text the samples show first (ADR 0107). */
  readonly path?: string;
  /** Shows the layout, in place of only starting on it once its view is opened (ADR 0207). */
  readonly open?: boolean;
}

/**
 * The scheme of the saved version of a stylesheet, for Diff in the top bar (ADR 0107): the query of
 * the URI is the URI of the file, and the text is what is on disk.
 */
export const SAVED_SCHEME = 'stanza-saved';

export function savedVersionProvider(): vscode.TextDocumentContentProvider {
  return {
    async provideTextDocumentContent(uri) {
      const bytes = await vscode.workspace.fs.readFile(vscode.Uri.parse(uri.query));
      return new TextDecoder().decode(bytes);
    },
  };
}

/**
 * The uses of a style as the Uses in project view lists them (ADR 0107): one line per block and
 * kind of use, in the order of the documents, with the text of the block.
 */
export function useViews(
  uses: readonly StyleUse[],
  documents: readonly LoadedDocument[],
): UseView[] {
  const byPath = new Map(documents.map((each) => [each.path, each.document]));
  const seen = new Set<string>();
  const views: UseView[] = [];
  for (const use of uses) {
    const key = [use.file, use.path, use.kind, use.via ?? ''].join('\u0000');
    const block = /^blocks\[(\d+)\]/.exec(use.path)?.[1];
    if (seen.has(key) || block === undefined) continue;
    seen.add(key);
    const document = byPath.get(use.file);
    views.push({
      file: use.file,
      block: Number(block),
      kind: use.kind,
      ...(use.via === undefined ? {} : { via: use.via }),
      text: document === undefined ? '' : useText(document, use.path),
    });
  }
  return views;
}

/**
 * How much each style is used, for the inspector (ADR 0107): the blocks that use it themselves or
 * by default, the documents they are in, and the blocks that use it through a style based on it.
 */
export function useCounts(
  uses: ReadonlyMap<StyleName, readonly StyleUse[]>,
): Record<string, StyleUseCount> {
  const counts: Record<string, StyleUseCount> = {};
  for (const [name, list] of uses) {
    const own = new Set<string>();
    const documents = new Set<string>();
    const through = new Set<string>();
    for (const use of list) {
      const place = `${use.file}\n${use.path}`;
      if (use.kind === 'inherited') through.add(place);
      else {
        own.add(place);
        documents.add(use.file);
      }
    }
    for (const place of own) through.delete(place);
    counts[name] = { blocks: own.size, documents: documents.size, inherited: through.size };
  }
  return counts;
}

/**
 * The stylesheet with the built-in style of notes written into it. Its colors go into the tokens,
 * since a style names a token: one that has the color already, else a new one.
 */
function withNoteWritten(text: string, sheet: Stylesheet): string {
  let next = text;
  const taken = new Map(sheet.tokens.colors);
  const token = (color: ColorValue | undefined, wanted: string): string => {
    if (color?.kind !== 'hex') return color?.name ?? wanted;
    const same = [...taken].find(([, hex]) => hex.toUpperCase() === color.hex.toUpperCase());
    if (same !== undefined) return same[0];
    let name = wanted;
    for (let count = 2; taken.has(name); count += 1) name = `${wanted}-${String(count)}`;
    taken.set(name, color.hex);
    const added = setProperty(next, ['tokens', 'colors', name], color.hex);
    if (added.ok) next = added.text;
    return name;
  };
  const { border, background, paddingPt, spaceAfterPt } = BUILT_IN_NOTE_STYLE;
  const value = {
    border: { width: border?.widthPt ?? 1, color: token(border?.color, 'note') },
    background: token(background, 'note-surface'),
    padding: paddingPt ?? 0,
    'space-after': spaceAfterPt ?? 0,
  };
  const written = setProperty(next, ['note-styles', String(DEFAULT_NOTE_STYLE)], value);
  return written.ok ? written.text : text;
}

/**
 * A change to a built-in style that the file leaves out (ADR 0102, ADR 0103) first writes the whole
 * built-in style into the file, so that it looks as before apart from the change (ADR 0107).
 */
export function withBuiltInWritten(text: string, path: readonly string[]): string {
  const [section, name] = path;
  if (name === undefined || path.length < 3) return text;
  if (section === 'break-styles') {
    // The built-in break (ADR 0117), which the file has once anything of it changes.
    if (name !== DEFAULT_BREAK_STYLE) return text;
    if (parseStylesheet(text).stylesheet.breakStyles?.has(DEFAULT_BREAK_STYLE) === true)
      return text;
    const written = setProperty(text, ['break-styles', name], {
      text: BUILT_IN_BREAK_STYLE.text ?? '',
    });
    return written.ok ? written.text : text;
  }
  if (section === 'note-styles') {
    // A kind of note without a style of its own (B-435) is drawn as `note`, and so starts there.
    const sheet = parseStylesheet(text).stylesheet;
    if (!isStyleName(name) || sheet.noteStyles?.has(name) === true) return text;
    const style = noteStylesOfKinds(sheet).get(name);
    if (style === undefined) return text;
    if (name === DEFAULT_NOTE_STYLE) return withNoteWritten(text, sheet);
    const value = { label: style.label ?? name, 'based-on': String(DEFAULT_NOTE_STYLE) };
    const written = setProperty(text, ['note-styles', name], value);
    return written.ok ? written.text : text;
  }
  if (section !== 'paragraph-styles') return text;
  const parsed = parseStylesheet(text);
  if (!isStyleName(name) || parsed.stylesheet.paragraphStyles.has(name)) return text;
  const builtIn = withBuiltInStyles(parsed.stylesheet).paragraphStyles.get(name);
  if (builtIn === undefined) return text;
  const written = setProperty(text, ['paragraph-styles', name], paragraphStyleValue(builtIn));
  return written.ok ? written.text : text;
}

/**
 * A change after the new color that it names is in the theme, as one edit, so that Undo takes both
 * back (ADR 0205). A color of that name that is there already is not given another value.
 */
export function withColorAdded(
  text: string,
  color: NewColor | undefined,
  change: (text: string) => StylesheetEdit,
): StylesheetEdit {
  if (color === undefined) return change(text);
  const { colors } = parseStylesheet(text).stylesheet.tokens;
  if (colors.has(color.name)) {
    return {
      ok: false,
      code: 'invalid-value',
      message: `There is a color ${color.name} in the theme already.`,
    };
  }
  const added = setProperty(text, ['tokens', 'colors', color.name], color.hex);
  return added.ok ? change(added.text) : added;
}

/**
 * The properties of documents that a project declares: those of every document, and those of the
 * record types of its document types, each by its label (ADR 0206).
 */
export function projectProperties(settings: ProjectSettings | undefined): ProjectProperties {
  const fields = new Map<string, string>();
  for (const [name, { label }] of settings?.fields ?? []) {
    fields.set(name, label ?? defaultLabel(name).replaceAll('-', ' '));
  }
  for (const { record } of settings?.documentTypes ?? []) {
    const type = settings?.recordTypes?.find((each) => each.name === record);
    for (const { name, label } of type?.fields ?? []) {
      if (!fields.has(name) && !HARDCODED_FIELD_NAMES.includes(name)) fields.set(name, label);
    }
  }
  return {
    listed: settings?.fields !== undefined,
    fields: [...fields].map(([name, label]) => ({ name, label })),
  };
}

const layouts = new Map<string, DocumentLayout>();
const origins = new Map<string, { readonly uri: vscode.Uri | undefined }>();

/**
 * Tells the style editor of a stylesheet which document editor it was opened from, for Back to
 * document, or that it was opened another way (ADR 0107).
 */
export function requestOrigin(uri: vscode.Uri, origin: vscode.Uri | undefined): void {
  const key = uri.toString();
  const request = { uri: origin };
  origins.set(key, request);
  setTimeout(() => {
    if (origins.get(key) === request) origins.delete(key);
  }, SELECTION_LIFETIME_MS);
  sessions.get(key)?.deliverSelection();
}

/**
 * Tells the style editor of a stylesheet which page layout the document it is opened from uses, at
 * once if it is open, else when it has started; dropped as a selection is when nothing takes it up.
 */
export function requestDocumentLayout(uri: vscode.Uri, layout: DocumentLayout): void {
  const key = uri.toString();
  layouts.set(key, layout);
  setTimeout(() => {
    if (layouts.get(key) === layout) layouts.delete(key);
  }, SELECTION_LIFETIME_MS);
  sessions.get(key)?.deliverSelection();
}

/**
 * Asks the style editor of a stylesheet to select a style: at once if it is open, else when it has
 * started. A request that nothing took up is dropped, so a later start does not jump to a style.
 */
export function requestStyleSelection(uri: vscode.Uri, selection: StyleSelection): void {
  const key = uri.toString();
  requested.set(key, selection);
  setTimeout(() => {
    if (requested.get(key) === selection) requested.delete(key);
  }, SELECTION_LIFETIME_MS);
  sessions.get(key)?.deliverSelection();
}

/** The styles of a kind; the break and note styles with the built-in one, which a new style can be based on. */
function stylesOf(sheet: Stylesheet, kind: StyleKind): ReadonlyMap<StyleName, unknown> {
  switch (kind) {
    case 'paragraph-style':
      return sheet.paragraphStyles;
    case 'character-style':
      return sheet.characterStyles;
    case 'table-style':
      return sheet.tableStyles;
    case 'break-style':
      return breakStyles(sheet);
    case 'note-style':
      return noteStyles(sheet);
    case 'cell-style':
      return sheet.cellStyles ?? new Map();
  }
}

/** The values that have each cell style, as the inspector lists them: `risk › status: high`. */
function cellValues(uses: readonly CellStyleUse[]): Record<string, readonly string[]> {
  const values = new Map<string, string[]>();
  for (const { style, recordType, field, value } of uses) {
    values.set(style, [...(values.get(style) ?? []), `${recordType} › ${field}: ${value}`]);
  }
  return Object.fromEntries(values);
}

/** The uses of the styles of a family. */
function usesOfFamily(
  usage: StyleUsage,
  family: StyleFamily,
): ReadonlyMap<StyleName, readonly StyleUse[]> {
  switch (family) {
    case 'paragraph':
      return usage.paragraphStyles;
    case 'character':
      return usage.characterStyles;
    case 'table':
      return usage.tableStyles;
    case 'break':
      return usage.breakStyles;
    case 'note':
      return usage.noteStyles;
    // The values of choices name a cell style, not the documents (ADR 0181).
    case 'cell':
      return new Map();
  }
}

/**
 * Opens the stylesheet of a project in the style editor, bound to the text of the file (ADR 0036).
 * It is opened on purpose, with "Open With" or a command, and never by default.
 */
export class StylesEditorProvider implements vscode.CustomTextEditorProvider {
  static readonly viewType = 'stanza.styles';

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly log: vscode.OutputChannel,
    private readonly openDocument: OpenDocument = () => Promise.resolve(),
  ) {}

  resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel): void {
    const session = new StylesSession(this.context, this.log, document, panel, this.openDocument);
    panel.onDidDispose(() => {
      session.dispose();
    });
    session.start();
  }
}

class StylesSession {
  private readonly disposables: vscode.Disposable[] = [];
  /** Everything that happens goes through one queue, in order. */
  private readonly queue = new WorkQueue((line) => {
    this.log.appendLine(line);
  });
  /** The file has been shown to be the stylesheet of its project, so it may be edited. */
  private accepted = false;
  /** The images sent last, to send them only when they change; the page starts with none. */
  private imagesKey = JSON.stringify({});
  /** The document the editor was opened from, relative to the project root (ADR 0107). */
  private origin: string | undefined;
  /** The count of changes sent last. */
  private changes = 0;
  /** The document editor the style editor was opened from, while it is open (ADR 0107). */
  private originUri: vscode.Uri | undefined;
  /** The style whose uses the Uses in project view shows, sent again when documents change. */
  private usesShown: { readonly kind: StyleKind; readonly name: string } | undefined;
  /** Whether the project is to be read again, after a file of it was saved. */
  private samplesWait = false;
  /** Which documents use which layout, as last sent to the page, as JSON. */
  private sentLayouts: string | undefined;
  /** The properties of the project last sent to the page, as JSON. */
  private sentProperties: string | undefined;
  /** The edits that the project file was written with, to follow Undo (ADR 0206). */
  private readonly filed: (FollowedEdit | LayoutRename)[] = [];
  /** The text of the stylesheet before its last change, once an edit is followed. */
  private latest = '';
  /** The levels of the checks last sent to the page, as JSON; it starts with none. */
  private sentLevels = '{}';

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
    webview.html = buildStylesHtml({
      scriptUri: webview.asWebviewUri(vscode.Uri.joinPath(dist, 'styles.js')).toString(),
      nonce: randomBytes(16).toString('base64'),
      cspSource: webview.cspSource,
      preloadUris: chunkUris(webview, dist),
    });
    this.disposables.push(
      webview.onDidReceiveMessage((raw: unknown) => {
        this.enqueue(() => this.onMessage(parseStylesWebviewMessage(raw)));
      }),
      vscode.workspace.onDidChangeTextDocument((event) => {
        if (event.document.uri.toString() !== this.document.uri.toString()) return;
        this.enqueue(() => this.post({ type: 'text', text: this.text() }));
        this.enqueue(() => this.sendChanges());
        if (this.filed.length > 0) {
          const was = this.latest;
          const text = this.text();
          this.latest = text;
          if (
            event.reason === vscode.TextDocumentChangeReason.Undo ||
            event.reason === vscode.TextDocumentChangeReason.Redo
          ) {
            this.enqueue(() => this.followUndo(text, was));
          }
        }
      }),
      vscode.workspace.onDidSaveTextDocument((saved) => {
        if (saved.uri.toString() === this.document.uri.toString()) {
          this.enqueue(() => this.sendChanges());
        } else if (saved.uri.path.endsWith('.k.md') || saved.uri.path.endsWith('/keimeno.yaml')) {
          // The project file holds the levels of the checks, which sendSamples sends (B-383).
          // Files that are saved together, as with the new name of a layout, are read once.
          if (this.samplesWait) return;
          this.samplesWait = true;
          this.enqueue(() => {
            this.samplesWait = false;
            return this.sendSamples();
          });
        }
      }),
    );
    this.disposables.push(
      watchFiles('**/*.{png,jpg,jpeg}', () => {
        this.enqueue(() => this.sendImages());
      }),
    );
    // Back to document goes once the document editor it leads to is closed (ADR 0107).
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

  /** Whether a document editor is open on a file, in any group. */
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

  /** Sends the origin, or that there is none once its document editor is closed. */
  private async checkOrigin(): Promise<void> {
    if (this.originUri === undefined || StylesSession.documentEditorOpen(this.originUri)) return;
    this.originUri = undefined;
    await this.post({ type: 'origin' });
  }

  dispose(): void {
    if (sessions.get(this.document.uri.toString()) === this) {
      sessions.delete(this.document.uri.toString());
    }
    for (const disposable of this.disposables) disposable.dispose();
  }

  /** Tells the page to select the style that was asked for, once the editor has started. */
  deliverSelection(): void {
    this.enqueue(() => this.sendSelection());
  }

  private async sendSelection(): Promise<void> {
    const key = this.document.uri.toString();
    if (!this.accepted) return;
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
    const layout = layouts.get(key);
    if (layout !== undefined) {
      layouts.delete(key);
      await this.post({
        type: 'document-layout',
        name: layout.name,
        ...(layout.document === undefined ? {} : { document: layout.document }),
        ...(layout.open === true ? { open: true } : {}),
      });
      if (layout.path !== undefined && layout.path !== this.origin) {
        this.origin = layout.path;
        await this.sendSamples();
      }
    }
    const selection = requested.get(key);
    if (selection === undefined) return;
    requested.delete(key);
    await this.post({
      type: 'select-style',
      kind: selection.kind,
      name: selection.name,
      ...(selection.mark === undefined ? {} : { mark: selection.mark }),
      ...(selection.text === undefined ? {} : { text: selection.text }),
    });
  }

  /**
   * Sends the PNG and JPEG files of the project, to choose an image for a cover or a title block and
   * to show it in the preview (ADR 0091), when they differ from those sent last.
   */
  private async sendImages(): Promise<void> {
    if (!this.accepted) return;
    const root = await findRoot(this.document.uri);
    if (root === undefined) return;
    const urls = imageDataUrls(await projectImages(storageOf(root)));
    const key = JSON.stringify(urls);
    if (key === this.imagesKey) return;
    this.imagesKey = key;
    await this.post({ type: 'images', images: urls });
  }

  /**
   * Sends the text the samples show (ADR 0107), from the documents of the project as they are on
   * disk, the one the editor was opened from first.
   */
  private async sendSamples(): Promise<void> {
    if (!this.accepted) return;
    const current = this.current();
    if (typeof current === 'string') return;
    const root = await findRoot(this.document.uri);
    if (root === undefined) return;
    const loaded = await loadProject(storageOf(root));
    // The levels of the checks, when they changed: the page starts with none (B-383).
    const levels = Object.fromEntries(loaded.settings?.checks ?? new Map<string, CheckLevel>());
    if (JSON.stringify(levels) !== this.sentLevels) {
      this.sentLevels = JSON.stringify(levels);
      await this.post({ type: 'check-levels', levels });
    }
    const properties = projectProperties(loaded.settings);
    if (JSON.stringify(properties) !== this.sentProperties) {
      this.sentProperties = JSON.stringify(properties);
      await this.post({ type: 'properties', properties });
    }
    if (loaded.settings !== undefined && loaded.stylesheet !== undefined) {
      const layouts = loaded.stylesheet.pageTemplates;
      const uses = layoutUses(loaded.settings, loaded.documents);
      const counts = (of: ReadonlyMap<string, readonly string[]>): Record<string, number> =>
        Object.fromEntries([...of].map(([name, paths]) => [name, paths.length]));
      const view: LayoutsView = {
        fallback: uses.fallback,
        used: counts(uses.used),
        named: counts(uses.named),
        stays: Object.fromEntries(
          [...layouts.keys()].flatMap((name) => {
            const reason = layoutRemovalBlocker(uses, name, layouts);
            return reason === undefined ? [] : [[name, reason]];
          }),
        ),
      };
      if (JSON.stringify(view) !== this.sentLayouts) {
        this.sentLayouts = JSON.stringify(view);
        await this.post({ type: 'layouts', layouts: view });
      }
    }
    const samples = styleSamples(loaded.documents, current.sheet, this.origin);
    await this.post({
      type: 'samples',
      paragraphStyles: Object.fromEntries(samples.paragraphStyles),
      characterStyles: Object.fromEntries(samples.characterStyles),
    });
    const usage = styleUsage(loaded.documents, withBuiltInStyles(current.sheet));
    await this.post({
      type: 'usage',
      usage: {
        'paragraph-style': useCounts(usage.paragraphStyles),
        'character-style': useCounts(usage.characterStyles),
        'table-style': useCounts(usage.tableStyles),
        'break-style': useCounts(usage.breakStyles),
        'note-style': useCounts(usage.noteStyles),
        'cell-style': {},
      },
      cellValues: cellValues(cellStyleUses(loaded.settings ?? {})),
    });
    if (this.usesShown !== undefined) await this.sendUses(this.usesShown.kind, this.usesShown.name);
  }

  /** Sends every use of a style, for the Uses in project view (ADR 0107). */
  private async sendUses(kind: StyleKind, name: string): Promise<void> {
    this.usesShown = { kind, name };
    const current = this.current();
    if (typeof current === 'string' || !isStyleName(name)) return;
    const root = await findRoot(this.document.uri);
    if (root === undefined) return;
    const loaded = await loadProject(storageOf(root));
    const usage = styleUsage(loaded.documents, withBuiltInStyles(current.sheet));
    const map = usesOfFamily(usage, FAMILY[kind]);
    await this.post({
      type: 'uses',
      kind,
      name,
      uses: useViews(map.get(name) ?? [], loaded.documents),
    });
  }

  /** Opens a document of the project at a block, from the Uses in project view. */
  private async openUse(file: string, block: number): Promise<void> {
    const root = await findRoot(this.document.uri);
    if (root === undefined) return;
    await this.openDocument(vscode.Uri.joinPath(root, ...file.split('/')), block);
  }

  /** Brings the document editor the style editor was opened from to the front (ADR 0107). */
  private async backToDocument(): Promise<void> {
    if (this.originUri === undefined) return;
    if (!StylesSession.documentEditorOpen(this.originUri)) {
      await this.checkOrigin();
      return;
    }
    // The document editor keeps its state while hidden, so its path bar shows what it did.
    await vscode.commands.executeCommand('vscode.openWith', this.originUri, DOCUMENT_VIEW_TYPE);
  }

  /** Sends how many changes the stylesheet has against the file on disk, when that changed. */
  private async sendChanges(): Promise<void> {
    if (!this.accepted) return;
    let count = 0;
    if (this.document.isDirty) {
      try {
        const saved = new TextDecoder().decode(
          await vscode.workspace.fs.readFile(this.document.uri),
        );
        count = Math.max(1, stylesheetChangeCount(normalized(saved), this.text()));
      } catch {
        count = 1;
      }
    }
    if (count === this.changes) return;
    this.changes = count;
    await this.post({ type: 'changes', count });
  }

  /** Shows the changes against the saved file in VS Code's diff (ADR 0107). */
  private async showDiff(): Promise<void> {
    const saved = vscode.Uri.from({
      scheme: SAVED_SCHEME,
      path: this.document.uri.path,
      query: this.document.uri.toString(),
    });
    const name = this.document.uri.path.slice(this.document.uri.path.lastIndexOf('/') + 1);
    await vscode.commands.executeCommand(
      'vscode.diff',
      saved,
      this.document.uri,
      `${name} (saved) ↔ changes`,
    );
  }

  private enqueue(work: () => Promise<void>): void {
    this.queue.add(work);
  }

  private async post(message: StylesHostMessage): Promise<void> {
    await this.panel.webview.postMessage(message);
  }

  /** The text of the stylesheet with `\n`, whatever line ending the file has. */
  private text(): string {
    return normalized(this.document.getText());
  }

  private async onMessage(message: StylesWebviewMessage | undefined): Promise<void> {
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
      case 'request-uses':
        if (this.accepted) await this.sendUses(message.kind, message.name);
        return;
      case 'open-use':
        if (this.accepted) await this.openUse(message.file, message.block);
        return;
      case 'set':
        if (this.accepted) {
          await this.edit(
            withColorAdded(withBuiltInWritten(this.text(), message.path), message.color, (text) =>
              setProperty(text, message.path, message.value),
            ),
            message.property,
          );
        }
        return;
      case 'unset':
        if (this.accepted) {
          await this.edit(
            unsetProperty(withBuiltInWritten(this.text(), message.path), message.path),
          );
        }
        return;
      case 'set-block':
        if (this.accepted) {
          await this.edit(
            withColorAdded(this.text(), message.color, (text) =>
              setBlock(text, message.path, message.source ?? undefined),
            ),
            message.property,
          );
        }
        return;
      case 'add-layout':
        if (this.accepted) await this.addLayout(message.name, message.from);
        return;
      case 'import-cover':
        if (this.accepted) {
          // The dialogs take as long as the author does, and changes go on in the meantime.
          void vscode.commands.executeCommand('stanza.importCover', this.document.uri);
        }
        return;
      case 'rename-layout':
        if (this.accepted) await this.renameLayout(message.name, message.to);
        return;
      case 'remove-layout':
        if (this.accepted) await this.removeLayout(message.name);
        return;
      case 'declare-property':
        if (this.accepted) await this.declareProperty(message.property);
        return;
      case 'apply-preset':
        if (this.accepted) {
          await this.edit(applyCoverPreset(this.text(), message.template, message.preset));
        }
        return;
      case 'place-title':
        if (this.accepted) await this.edit(placeTitle(this.text(), message.template, message));
        return;
      case 'add-style':
        if (this.accepted) await this.addStyle(message.kind, message.name, message.basedOn);
        return;
      case 'delete-style':
        if (this.accepted) await this.deleteStyle(message.kind, message.name);
        return;
      case undefined:
        return;
    }
  }

  /** Declares a property in the project file, and gives what was written, or says why it was not. */
  private async declareProperty({
    name,
    label,
  }: NewProperty): Promise<{ root: vscode.Uri; files: readonly WrittenFile[] } | undefined> {
    const root = await findRoot(this.document.uri);
    if (root === undefined) {
      await this.refuse('The stylesheet is in no project, so there is no place for the property.');
      return undefined;
    }
    const written = await writeProjectFilesKept(root, () => [
      {
        part: { part: 'metadata-field', field: name },
        change: { kind: 'add', value: { type: 'string', label } },
      },
    ]);
    if ('refused' in written) {
      await this.refuse(written.refused);
      return undefined;
    }
    await this.sendSamples();
    return { root, files: written.files };
  }

  /** Keeps an edit that the project file was written with, so that Undo takes both back. */
  private follow(before: string, root: vscode.Uri, files: readonly WrittenFile[], name: string) {
    const shows = (text: string): boolean => text.includes(`(keimeno:field:${name})`);
    this.latest = this.text();
    this.filed.push(
      new FollowedEdit({
        root,
        files,
        undoes: (text) => text === before,
        needs: async (text) => {
          if (!shows(text)) return false;
          const { settings } = await loadProject(storageOf(root));
          return settings !== undefined && settings.fields?.has(name) !== true;
        },
        // A document that has a value for the property by now keeps it.
        used: async () => {
          const { documents } = await loadProject(storageOf(root));
          return documents.some(({ document }) => name in document.meta.fields);
        },
      }),
    );
  }

  private async followUndo(text: string, was: string): Promise<void> {
    for (const edit of this.filed) {
      const followed = await edit.follow(text, was);
      if (followed === undefined) continue;
      // The files of a layout are saved with its name, so the stylesheet that has it is too.
      if ('save' in followed) await this.document.save();
      await this.sendSamples();
      if (followed.reason !== undefined) {
        void vscode.window.showWarningMessage(`Stanza: ${followed.reason}`);
      }
    }
  }

  private async refuse(message: string): Promise<void> {
    await this.post({ type: 'edit-refused', message });
  }

  /** The stylesheet as it is now, or why it cannot be read. */
  private current(): { readonly text: string; readonly sheet: Stylesheet } | string {
    const text = this.text();
    const parsed = parseStylesheet(text);
    return parsed.diagnostics.some((diagnostic) => diagnostic.severity === 'error')
      ? 'The stylesheet has errors, so no style was changed.'
      : { text, sheet: parsed.stylesheet };
  }

  /** Adds an empty style (ADR 0053). */
  private async addStyle(
    kind: StyleKind,
    name: string,
    basedOn: string | undefined,
  ): Promise<void> {
    const current = this.current();
    if (typeof current === 'string') {
      await this.refuse(current);
      return;
    }
    const family = FAMILY[kind];
    const styles = stylesOf(current.sheet, kind);
    if (!isStyleName(name)) {
      await this.refuse(
        'Write a name in small letters, digits and hyphens, such as note or warning-note.',
      );
    } else if (styles.has(name)) {
      await this.refuse(`There is a ${family} style "${name}" already.`);
    } else if (basedOn !== undefined && !(isStyleName(basedOn) && styles.has(basedOn))) {
      await this.refuse(`There is no ${family} style "${basedOn}" to be based on.`);
    } else {
      const value = basedOn === undefined ? {} : { 'based-on': basedOn };
      await this.edit(setProperty(current.text, [`${kind}s`, name], value));
    }
  }

  /** Why a layout cannot have a name, or undefined when it can. */
  private nameProblem(name: string): string | undefined {
    if (!isStyleName(name)) {
      return 'Write a name in small letters, digits and hyphens, such as letter or report-cover.';
    }
    const current = this.current();
    if (typeof current === 'string') return current;
    return current.sheet.pageTemplates.has(name) ? `There is a layout ${name} already.` : undefined;
  }

  /** Adds a page layout as a copy of another (ADR 0217). */
  private async addLayout(name: string, from: string): Promise<void> {
    const problem = this.nameProblem(name);
    if (problem !== undefined) await this.refuse(problem);
    else await this.edit(copyPart(this.text(), ['page-templates', from], name));
  }

  /** Renames a page layout, with the documents and the project default that name it (ADR 0217). */
  private async renameLayout(name: string, to: string): Promise<void> {
    const root = await findRoot(this.document.uri);
    const problem =
      root === undefined ? 'The project of the stylesheet was not found.' : this.nameProblem(to);
    if (root === undefined || problem !== undefined) {
      await this.refuse(problem ?? '');
      return;
    }
    const before = this.text();
    const renamed = renamePart(before, ['page-templates', name], to);
    if (!renamed.ok) {
      await this.refuse(renamed.message);
      return;
    }
    const plan = await planLayoutRename(root, name, to);
    if ('refused' in plan) {
      await this.refuse(plan.refused);
      return;
    }
    if (this.text() !== before) {
      await this.refuse('The stylesheet changed in the meantime. Try it again.');
      return;
    }
    if (!(await this.edit(renamed))) return;
    if (plan.files.length > 0) {
      const { files } = plan;
      const followed = new LayoutRename({
        root,
        from: name,
        to,
        files,
        before,
        after: renamed.text,
      });
      const reason = await followed.make();
      // The documents are saved with the new name, so the stylesheet that has it is too.
      await this.document.save();
      this.latest = this.text();
      this.filed.push(followed);
      if (reason !== undefined) void vscode.window.showWarningMessage(`Stanza: ${reason}`);
    }
    await this.sendSamples();
  }

  /** Removes a page layout that no document uses and that is not the default (ADR 0217). */
  private async removeLayout(name: string): Promise<void> {
    const root = await findRoot(this.document.uri);
    const loaded = root === undefined ? undefined : await loadProject(storageOf(root));
    if (loaded?.settings === undefined || loaded.stylesheet === undefined) {
      await this.refuse(
        'The project has errors, so the documents that use the layout cannot be known.',
      );
      return;
    }
    const blocker = layoutRemovalBlocker(
      layoutUses(loaded.settings, loaded.documents),
      name,
      loaded.stylesheet.pageTemplates,
    );
    if (blocker !== undefined) await this.refuse(blocker);
    else await this.edit(unsetProperty(this.text(), ['page-templates', name]));
  }

  /** The uses of a style in the documents of the project, or why they cannot be known. */
  private async usesOf(
    sheet: Stylesheet,
    family: StyleFamily,
    name: StyleName,
  ): Promise<{ uses: readonly StyleUse[]; cells: readonly CellStyleUse[] } | string> {
    const root = await findRoot(this.document.uri);
    if (root === undefined) return 'The project of the stylesheet was not found.';
    const loaded = await loadProject(storageOf(root));
    if (loaded.stylesheet === undefined) {
      return 'The project has errors, so the documents that use the style cannot be known.';
    }
    const usage = styleUsage(loaded.documents, sheet);
    return {
      uses: usesOfFamily(usage, family).get(name) ?? [],
      cells: cellStyleUses(loaded.settings ?? {}),
    };
  }

  /** Deletes a style that nothing uses or refers to, after the person says yes (ADR 0053). */
  private async deleteStyle(kind: StyleKind, name: string): Promise<void> {
    const current = this.current();
    if (typeof current === 'string') {
      await this.refuse(current);
      return;
    }
    const family = FAMILY[kind];
    if (!isStyleName(name) || !stylesOf(current.sheet, kind).has(name)) {
      await this.refuse(`There is no ${family} style "${name}".`);
      return;
    }
    const found = await this.usesOf(current.sheet, family, name);
    if (typeof found === 'string') {
      await this.refuse(found);
      return;
    }
    const blockers = removalBlockers(current.sheet, family, name, found.uses, found.cells);
    if (blockers.length > 0) {
      await this.refuse(`The ${family} style "${name}" was not deleted. ${blockers.join(' ')}`);
      return;
    }
    const answer = await vscode.window.showWarningMessage(
      `Delete the ${family} style "${name}"? Nothing uses it.`,
      { modal: true },
      'Delete',
    );
    if (answer !== 'Delete') return;
    await this.edit(unsetProperty(this.text(), [`${kind}s`, name]));
  }

  /**
   * Applies a change that was worked out on the text as it is now: only the lines that differ, so
   * that the cursor, the history and Git stay sensible. A change that was refused is told to the page.
   */
  private async edit(result: StylesheetEdit, property?: NewProperty): Promise<boolean> {
    if (!result.ok) {
      await this.post({ type: 'edit-refused', message: result.message });
      return false;
    }
    const change = lineEdit(this.text(), result.text);
    if (change === undefined) return true;
    const before = this.text();
    const declared = property === undefined ? undefined : await this.declareProperty(property);
    if (property !== undefined && declared === undefined) return false;
    if (this.text() !== before) {
      // Typed in the text editor in the meantime.
      if (declared !== undefined) await restoreProjectFiles(declared.root, declared.files);
      await this.refuse('The stylesheet changed in the meantime. Try it again.');
      return false;
    }
    const workspaceEdit = new vscode.WorkspaceEdit();
    workspaceEdit.replace(
      this.document.uri,
      new vscode.Range(
        change.start.line,
        change.start.character,
        change.end.line,
        change.end.character,
      ),
      change.text,
    );
    if (!(await vscode.workspace.applyEdit(workspaceEdit))) {
      await this.post({
        type: 'edit-refused',
        message: 'The edit of the stylesheet was not applied.',
      });
      if (declared !== undefined) await restoreProjectFiles(declared.root, declared.files);
      return false;
    }
    if (property !== undefined && declared !== undefined) {
      this.follow(before, declared.root, declared.files, property.name);
    }
    return true;
  }

  /** The editor takes only the stylesheet that the project file names. */
  private async sendInit(): Promise<void> {
    const found = await locateStylesheet(this.document.uri);
    if (!found.ok) {
      await this.post({ type: 'refused', title: found.title, reasons: found.reasons });
      return;
    }
    if (found.uri.toString() !== this.document.uri.toString()) {
      await this.post({
        type: 'refused',
        title: 'This file is not the stylesheet of its project',
        reasons: [{ message: `The stylesheet of the project is ${found.path}.` }],
      });
      return;
    }
    const newer = newerFormatIn(parseStylesheet(this.text()).diagnostics);
    if (newer !== undefined) {
      await this.post({
        type: 'refused',
        title: 'This stylesheet needs a newer Stanza',
        reasons: [{ message: newer.message }],
      });
      return;
    }
    // A page that starts again, such as after the tab was hidden, knows neither.
    this.sentLevels = '{}';
    this.sentProperties = undefined;
    this.sentLayouts = undefined;
    await this.post({ type: 'init', text: this.text() });
    this.accepted = true;
    await this.sendSelection();
    await this.sendChanges();
    await this.sendImages();
    await this.sendSamples();
  }
}
