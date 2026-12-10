import {
  BREAK_REPEATED_NOTICE,
  NOT_SEARCHED,
  createStanzaEditor,
  type StanzaEditor,
} from '@stanza/editor';
import { ownData } from './data-sections.js';
import { parseDocument, parseStylesheet, referableRows, serializeDocument } from '@stanza/format';
import {
  DEFAULT_PAGE_TEMPLATE_NAME,
  diagramImageKey,
  isDiagram,
  isNodeId,
  mermaidConfig,
  resolveDiagramTheme,
  type Diagnostic,
  type FieldDeclaration,
  type RecordType,
  type StyleName,
  type Stylesheet,
} from '@stanza/core';
import {
  droppedImagesText,
  parseHostMessage,
  MAX_TEXT_LENGTH,
  type DataSetView,
  type DroppedImage,
  type HostMessage,
  type InlineFix,
  type MetadataField,
  type Reason,
  type RecordsView,
  type StartupStep,
  type WebviewMessage,
} from '../../shared/protocol.js';
import { measureActions } from './measure.js';
import { createChangesBar } from './changes.js';
import { createNotices } from './notices.js';
import { createMetadataPanel } from './metadata.js';
import { createFigurePrompt } from './figure-prompt.js';
import { createDiagramDrawer, svgDataUrl } from './diagram-drawer.js';
import { createDiagramPictures } from './diagram-pictures.js';
import { createDiagramSource } from './diagram-source.js';
import { createNumberList } from './number-list.js';
import { createLinkPrompt } from './link-prompt.js';
import { createReferencePicker } from './reference-picker.js';
import { installReferenceNavigation } from './reference-navigation.js';
import { revealBlock } from './reveal.js';
import { createReviewTab } from './review-tab.js';
import { createProblemsTab } from './problems-tab.js';
import { createReviewRoundBar } from './review-round-bar.js';
import { createSheet } from '../shared/sheet.js';
import { createPathBar, isPathBarKey } from './path-bar.js';
import { createInspector, parseInspectorState, type InspectorState } from '../shared/inspector.js';
import { createObjectTab } from './object-tab.js';
import { viewDrawer } from './views.js';
import { buildToolbar } from './toolbar.js';
import { editorRecords } from './records.js';
import { createZoom, parseSections, parseViewState, type ViewState } from './view.js';
import { showRefused } from '../shared/views.js';

/**
 * The webview of the editor (ADR 0025). It gets the text of the document and of the stylesheet from
 * the extension host, parses them, and runs the editor. A change is serialized and sent back as the
 * whole text, and the host applies only the lines that differ.
 */

const api = acquireVsCodeApi();
const send = (message: WebviewMessage): void => {
  api.postMessage(message);
};

function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (found === null) throw new Error(`The page has no #${id}.`);
  return found;
}

const editing = element('editing');
const refused = element('refused');
const notices = element('notices');
const nonce =
  document.querySelector('meta[name="stanza-nonce"]')?.getAttribute('content') ?? undefined;

/** Typing is sent after a pause, so that it is one step of the history and not one for a letter. */
const CHANGE_DELAY_MS = 300;

let editor: StanzaEditor | undefined;
let usedIds = new Set<string>();
/** The images of the figures of the document by `src`, as the host sent them last (ADR 0102). */
let figureImages: ReadonlyMap<string, string> = new Map();
/**
 * Drawings of diagrams that the host has not stored yet, by `diagramImageKey`: the preview of a
 * source being edited, and a picture just drawn (item 268). They are shown over the stored ones.
 */
const previews = new Map<string, string>();
/** What the checks of the project say about this document, shown on the blocks. */
let inline: readonly Diagnostic[] = [];
/** The quick fixes of the diagnostics, as the host sent them, for the Problems tab (item 255). */
let fixes = new WeakMap<Diagnostic, InlineFix>();
/** Places the threads of the reviews in the text, and shows them in the Review tab (item 254). */
function showThreads(): void {
  reviewTab.place();
}
/** What the editor holds, as text. What was sent last is the same, unless a send is waiting. */
let lastText = '';
let waiting: ReturnType<typeof setTimeout> | undefined;
/** How many blocks that were removed by changes from outside are not yet dismissed. */
let removedFromOutside = 0;
/** The stages of startup whose paint was reported to the host (ADR 0101). */
const painted = new Set<'visible' | 'editable'>();
/** Actions are being measured; from then on no change goes to the host, until the editor closes. */
let measuring = false;
/** How many changes of the document the editor has had, to check that a measured action did one. */
let documentChanges = 0;
let ready = false;
let metadataPending = false;

const fieldMap = (
  fields: readonly MetadataField[] | undefined,
): ReadonlyMap<string, FieldDeclaration> | undefined =>
  fields === undefined ? undefined : new Map(fields.map(({ name, ...field }) => [name, field]));
const templateNames = (sheet: Stylesheet): readonly string[] => [
  ...new Set([DEFAULT_PAGE_TEMPLATE_NAME, ...sheet.pageTemplates.keys()]),
];

/** When the script of the webview had run, from the start of the webview (ADR 0101). */
let scriptReady = 0;
/** The parts of the first start, until the read-only document is painted. */
const steps: StartupStep[] = [];
let stepAt = 0;
/** Ends a part of the first start; later starts, after a change from outside, are not timed. */
function step(name: string): void {
  if (painted.has('visible')) return;
  const now = performance.now();
  steps.push({ name, ms: now - stepAt });
  stepAt = now;
}

/**
 * The time until the script had run, from the start of the webview: until the last script file had
 * arrived, and then running them, when the browser says when its files arrived (ADR 0101).
 */
function scriptSteps(): StartupStep[] {
  const fetched = Math.max(
    0,
    ...performance
      .getEntriesByType('resource')
      .filter((entry) => entry.name.endsWith('.js'))
      .map((entry) => (entry as PerformanceResourceTiming).responseEnd),
  );
  return fetched > 0 && fetched <= scriptReady
    ? [
        { name: 'page and script files', ms: fetched },
        { name: 'running the script', ms: scriptReady - fetched },
      ]
    : [{ name: 'script', ms: scriptReady }];
}

/** Tells the host, once per stage, two frames after the content was put in the page. */
function measurePaint(stage: 'visible' | 'editable'): void {
  if (painted.has(stage)) return;
  painted.add(stage);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (stage === 'visible') {
        const now = performance.now();
        steps.push({ name: 'layout and paint', ms: now - stepAt });
        send({
          type: 'painted',
          stage,
          at: performance.timeOrigin + now,
          steps: [...scriptSteps(), ...steps],
        });
      } else send({ type: 'painted', stage, at: performance.timeOrigin + performance.now() });
    });
  });
}

function projectReady(ready: boolean): void {
  setReady(ready);
  element('startup-status').textContent = ready
    ? ''
    : 'Checking project... This preview is read-only.';
  if (ready) {
    element('editor').removeAttribute('aria-busy');
    measurePaint('editable');
  } else element('editor').setAttribute('aria-busy', 'true');
}

function setReady(value: boolean): void {
  ready = value;
  editor?.setEditable(ready && !metadataPending);
  toolbar.setEditable(ready && !metadataPending);
  metadata.update({ editable: ready });
}

const { say, tell, answered, declared } = createNotices(
  notices,
  send,
  (command) => editor?.run(command),
  {
    root: element('variant-note'),
    at: () => editor?.selectionBox(),
    styleLabel: (style) => editor?.getContext().labels.paragraph.get(style as StyleName) ?? style,
    focusText: () => {
      editor?.focus();
    },
  },
);
const navigation = installReferenceNavigation(
  element('editor'),
  (target) => {
    flush();
    send({ type: 'follow-reference', target });
  },
  (message) => {
    element('navigation-status').textContent = message;
  },
);
const references = createReferencePicker(element('references'), {
  editor: () => editor,
  answered,
  // The rows of its tables of record types, from the document as it is in the editor (item 322).
  rows: (document) => referableRows(document, recordTypes),
});
const links = createLinkPrompt(element('links'), { editor: () => editor, answered });
// Typing "Figure " or "Table " offers references to the numbered blocks (item 220).
const numbers = createNumberList(element('numbers'), (index) => {
  editor?.acceptNumberSuggestion(index);
});
const figures = createFigurePrompt(element('figures'), {
  editor: () => editor,
  answered,
  diagramInserted: () => {
    editDiagram();
  },
});

/** The images of the figures as the editor shows them: the stored ones, and the previews. */
function shownFigureImages(): ReadonlyMap<string, string> {
  return previews.size === 0 ? figureImages : new Map([...figureImages, ...previews]);
}
function showFigureImages(): void {
  editor?.setFigureImages(shownFigureImages());
}
function setPreview(id: string, url: string | undefined): void {
  if (url === undefined) previews.delete(diagramImageKey(id));
  else previews.set(diagramImageKey(id), url);
  showFigureImages();
}

/** Mermaid, loaded from the extension the first time a diagram is drawn (item 268). */
const drawer = createDiagramDrawer(
  document.querySelector('meta[name="stanza-mermaid"]')?.getAttribute('content') ?? '',
  nonce,
);
/** The configuration Mermaid draws with: the look of the stylesheet (ADR 0104). */
const diagramConfig = (): Readonly<Record<string, unknown>> | undefined =>
  editor === undefined ? undefined : mermaidConfig(resolveDiagramTheme(editor.getStylesheet()));
const diagramPictures = createDiagramPictures({
  drawer,
  config: diagramConfig,
  send,
  drawn: (id, drawn) => {
    setPreview(id, svgDataUrl(drawn));
  },
  failed: (id, message) => {
    say(`The diagram ${id} could not be drawn: ${message.split('\n')[0] ?? ''}`);
  },
});
const diagramSource = createDiagramSource({
  editor: () => editor,
  draw: (id, source) => {
    const config = diagramConfig();
    return config === undefined ? Promise.resolve(undefined) : drawer.draw(id, source, config);
  },
  preview: (id, drawn) => {
    setPreview(id, drawn === undefined ? undefined : svgDataUrl(drawn));
  },
  store: (id, source) => {
    diagramPictures.store(id, source);
  },
  answered,
});

/** Opens the source of the selected diagram under its drawing (item 268). */
function editDiagram(): void {
  const figure = editor?.getContext().figure;
  if (figure?.mermaid === undefined || figure.id === undefined) return;
  diagramSource.open(figure.id, figure.mermaid);
}

/** The checks that say a diagram needs drawing (ADR 0104). */
const STALE_DIAGRAM = new Set([
  'diagram-missing',
  'diagram-out-of-date',
  'diagram-picture-invalid',
]);

/**
 * Draws the diagrams whose stored pictures the checks say are missing or out of date, from their
 * source in the editor (ADR 0104): when a document opens, and when the look of diagrams changed.
 */
function drawStale(diagnostics: readonly Diagnostic[]): void {
  const stale = new Set(diagnostics.filter((d) => STALE_DIAGRAM.has(d.code)).map((d) => d.nodeId));
  if (editor === undefined || stale.size === 0) return;
  for (const block of editor.getDocument().document?.blocks ?? []) {
    if (block.type !== 'figure' || !isDiagram(block) || block.id === undefined) continue;
    // A source that is open is drawn when it is put in the document.
    if (stale.has(block.id) && block.id !== diagramSource.editing()) {
      diagramPictures.store(block.id, block.mermaid);
    }
  }
}
const toolbar = buildToolbar(element('toolbar'), {
  editor: () => editor,
  answered,
  makeReference: () => {
    references.open();
  },
  editLink: () => {
    links.open();
  },
  figure: () => {
    if (editor?.getContext().figure !== undefined) showFigure();
    else send({ type: 'pick-figure-image', purpose: 'insert' });
  },
  diagram: () => {
    if (editor?.getContext().figure?.mermaid !== undefined) editDiagram();
    else figures.openDiagram();
  },
  exportDocx: () => {
    // The host exports what is open, so what is typed goes first.
    flush();
    send({ type: 'export-docx' });
  },
  editStyles: () => {
    editStylesAtCursor();
  },
  editData: () => {
    send({ type: 'open-data-editor', ...ownData(editor?.getRecords() ?? [], dataSets ?? []) });
  },
  recordTypes: () => recordTypes,
  records: () => currentRecords(),
});
// A double click on a figure shows it in the inspector, and on a diagram opens its source; the
// click before it has selected it. A double click in the source is the field's own.
element('editor').addEventListener('dblclick', (event) => {
  if (!(event.target instanceof Element) || event.target.closest('.diagram-source') !== null) {
    return;
  }
  if (event.target.closest('.stanza-figure') === null) return;
  if (editor?.getContext().figure?.mermaid !== undefined) editDiagram();
  else showFigure();
});
/** The properties of the document, in the Properties tab when the document is chosen (item 257). */
const metadataPanel = document.createElement('section');
const metadata = createMetadataPanel(metadataPanel, {
  apply: (meta) => {
    const result = editor?.getDocument();
    if (!ready || result?.document === undefined) {
      metadata.complete({ ok: false, message: 'The document is not ready for a properties edit.' });
      return;
    }
    const text = serializeDocument({ ...result.document, meta });
    if (lastText.length > MAX_TEXT_LENGTH || text.length > MAX_TEXT_LENGTH) {
      metadata.complete({
        ok: false,
        message: `Properties cannot be applied: the document exceeds ${String(MAX_TEXT_LENGTH)} characters.`,
      });
      return;
    }
    flush();
    metadataPending = true;
    setReady(ready);
    send({ type: 'metadata-change', before: lastText, text });
  },
  openProject: () => {
    send({ type: 'open-project' });
  },
});
/** Push and Pull, and where the review round stands (ADR 0088), at the top of the Review tab. */
const reviewRound = createReviewRoundBar(send);
/** The path of the selection under the top bar (ADR 0105). */
const pathBar = createPathBar(element('path'), () => editor);
/**
 * What the webview keeps between openings: the view of the desk, the inspector, and the collapsed
 * sections by heading ID (ADR 0125).
 */
let kept: { view: ViewState; inspector: InspectorState; sections: readonly string[] } = {
  view: parseViewState(api.getState()),
  inspector: parseInspectorState(
    (api.getState() as { inspector?: unknown } | undefined)?.inspector,
  ),
  sections: parseSections((api.getState() as { sections?: unknown } | undefined)?.sections),
};
const keepState = (): void => {
  api.setState({ ...kept.view, inspector: kept.inspector, sections: kept.sections });
};
/** The inspector on the right (ADR 0105), with its Properties tab. */
const objectPanel = document.createElement('div');
const inspector = createInspector({
  root: element('inspector'),
  top: element('top'),
  initial: kept.inspector,
  keep: (state) => {
    kept = { ...kept, inspector: state };
    keepState();
  },
  changed: () => {
    objectTab.refresh();
    problemsTab.refresh();
  },
});
/** The project's sets of data, as the host last sent them, for the views (ADR 0111). */
let dataSets: readonly DataSetView[] | undefined;
/** The record types of the project, for its forms (ADR 0113). */
let recordTypes: readonly RecordType[] = [];
/** The document types with records in their sections, and the type of this document (ADR 0118). */
let recordsViews: readonly RecordsView[] = [];
let documentType: string | undefined;
const currentRecords = () => editorRecords(recordsViews, recordTypes, documentType);
/** Draws the records again, after their rule, their record type or the document's type changed. */
const refreshRecords = (): void => {
  editor?.setRecords(currentRecords());
  toolbar.refresh();
};
const drawViews = () =>
  dataSets === undefined ? undefined : viewDrawer(dataSets, () => editor?.getStylesheet());

const objectTab = createObjectTab(objectPanel, {
  editor: () => editor,
  dataSets: () => dataSets ?? [],
  recordTypes: () => recordTypes,
  stylesheet: () => editor?.getStylesheet(),
  answered,
  declareVariant: (style, mark) => {
    say(`Declaring ${mark} in the style ${style}...`);
    send({ type: 'declare-variant', style, mark });
  },
  editStyle: (kind, name, mark) => {
    const text = chosenStyle()?.text;
    send({
      type: 'edit-styles',
      style: { kind, name },
      ...(mark === undefined ? {} : { mark }),
      ...(text === undefined ? {} : { text }),
    });
  },
  openData: (target) => {
    send({ type: 'open-data-editor', ...target });
  },
  addField: (field) => {
    send({ type: 'add-record-field', ...field });
  },
  createDataSet: (setup) => {
    send({ type: 'create-data-set', ...setup });
  },
  replaceImage: () => {
    send({ type: 'pick-figure-image', purpose: 'replace' });
  },
  editDiagram,
  followLink: (target) => {
    // As Ctrl+click on the link does (ADR 0063).
    flush();
    send({ type: 'follow-reference', target });
  },
  copy: (text, html) => {
    const done = (): void => {
      say(`Copied ${text}`);
    };
    const failed = (): void => {
      say(`Could not copy; the reference is ${text}`);
    };
    try {
      const item = new ClipboardItem({
        'text/plain': new Blob([text], { type: 'text/plain' }),
        'text/html': new Blob([html], { type: 'text/html' }),
      });
      navigator.clipboard.write([item]).then(done, failed);
    } catch {
      navigator.clipboard.writeText(text).then(done, failed);
    }
  },
  visible: () => inspector.visible('object'),
  documentPanel: () => metadataPanel,
});
/** The Problems tab (ADR 0105, item 255). */
const problemsPanel = document.createElement('div');
const problemsTab = createProblemsTab(problemsPanel, {
  editor: () => editor,
  fixOf: (diagnostic) => fixes.get(diagnostic),
  declareVariant: (style, mark) => {
    say(`Declaring ${mark} in the style ${style}...`);
    send({ type: 'declare-variant', style, mark });
  },
  fixReferencePath: (href) => {
    send({ type: 'fix-reference-path', href });
  },
  count: (count) => {
    inspector.setCount('problems', count);
  },
  visible: () => inspector.visible('problems'),
});
// Named Properties by the product owner on 2026-12-03 (ADR 0105 called it Object); its ID stays.
inspector.addTab('object', 'Properties', objectPanel, 'ⓘ');
/** The Review tab (ADR 0105, item 254). */
const reviewPanel = document.createElement('div');
inspector.addTab('review', 'Review', reviewPanel, '✎');
inspector.addTab('problems', 'Problems', problemsPanel, '⚠');

/**
 * Shows the properties of the document in the Properties tab (item 257), as when the document is
 * chosen in the path bar; with `title`, the focus goes to its title, or to Add Title.
 */
function showDocumentProperties(title: boolean): void {
  const level = editor?.getSelectionPath()[0];
  if (editor === undefined || level?.kind !== 'document') return;
  editor.choosePathLevel(level);
  pathBar.refresh();
  inspector.show('object');
  objectTab.refresh();
  problemsTab.refresh();
  if (title) {
    metadataPanel
      .querySelector<HTMLElement>('[aria-label="Title"], [data-field="title"] button')
      ?.focus();
  }
}

/**
 * A click on what is around the text chooses the document (item 257): the desk around the sheet,
 * as in other design tools, and the cover, title block, header and footer, which show its
 * properties. A drag that started in the text and ended outside it chooses nothing.
 */
const AROUND_TEXT = '#cover, #title-block, #header, #footer';
const isAroundText = (target: EventTarget | null): 'background' | 'fields' | undefined => {
  if (!(target instanceof Element)) return undefined;
  if (target.closest('button, a, input, select, textarea, #editor, #markers') !== null) {
    return undefined;
  }
  if (target.closest(AROUND_TEXT) !== null) return 'fields';
  return target.id === 'desk' || target.id === 'sheets' ? 'background' : undefined;
};
let downAroundText = false;
element('desk').addEventListener('mousedown', (event) => {
  downAroundText = isAroundText(event.target) !== undefined;
});
element('desk').addEventListener('click', (event) => {
  const where = isAroundText(event.target);
  if (!downAroundText || where === undefined) return;
  showDocumentProperties(where === 'fields');
});
for (const id of ['cover', 'title-block', 'header', 'footer']) {
  element(id).title = 'Click to show the properties of the document';
}

/** Shows the selected figure in the Properties tab, with the focus on its alt text. */
function showFigure(): void {
  inspector.show('object');
  objectTab.refresh();
  problemsTab.refresh();
  objectPanel.querySelector<HTMLInputElement>('input[type="text"]:not(:disabled), input')?.focus();
}
const changes = createChangesBar(element('changes'), {
  next: () => {
    if (editor === undefined) return;
    const marked = editor.changedBlocks();
    const here = editor.getPosition().block;
    const target = marked.find((block) => block > here) ?? marked[0];
    if (target !== undefined) revealBlock(editor, target, element('top'));
  },
  dismiss: () => {
    editor?.clearChanges();
    removedFromOutside = 0;
    showChanges();
  },
});
const pages = createSheet({
  cover: element('cover'),
  titleBlock: element('title-block'),
  header: element('header'),
  footer: element('footer'),
  ...(nonce !== undefined ? { nonce } : {}),
});
/**
 * The zoom of the page, chosen in VS Code's status bar (ADR 0106). The webview keeps it and tells
 * the host what it shows, for the status bar.
 */
const zoom = createZoom(element('desk'), element('page'), kept.view, (state, percent) => {
  kept = { ...kept, view: state };
  keepState();
  send({ type: 'zoom-shown', zoom: state.zoom, percent });
});
const reviewTab = createReviewTab({
  panel: reviewPanel,
  round: reviewRound.element,
  page: element('page'),
  markers: element('markers'),
  bar: element('top'),
  editor: () => editor,
  zoom: () => zoom.factor(),
  send,
  showTab: () => {
    inspector.show('review');
  },
});

const reasonOf = (diagnostic: Diagnostic): Reason => ({
  message: `${diagnostic.message}${diagnostic.path === undefined ? '' : ` [${diagnostic.path}]`}`,
  ...(diagnostic.line !== undefined ? { line: diagnostic.line } : {}),
});

function showChanges(): void {
  changes.show(editor?.changedBlocks().length ?? 0, removedFromOutside);
}

function flush(): void {
  if (waiting === undefined) return;
  clearTimeout(waiting);
  waiting = undefined;
  // Measured actions are never sent, so the document stays as it is (ADR 0101).
  if (measuring) return;
  send({ type: 'change', text: lastText });
}

function refuse(title: string, reasons: readonly Reason[], canFormat: boolean): void {
  element('startup-status').textContent = '';
  clearTimeout(waiting);
  waiting = undefined;
  metadataPending = false;
  ready = false;
  editor?.destroy();
  editor = undefined;
  pathBar.refresh();
  showThreads();
  references.close();
  links.close();
  figures.close();
  diagramSource.close(false);
  previews.clear();
  numbers.show(undefined);
  removedFromOutside = 0;
  showChanges();
  objectTab.refresh();
  problemsTab.refresh();
  editing.hidden = true;
  refused.hidden = false;
  showRefused(refused, title, reasons, canFormat, {
    format: () => {
      send({ type: 'format' });
    },
    openAsText: () => {
      send({ type: 'open-as-text' });
    },
  });
}

function onChange(result: ReturnType<StanzaEditor['getDocument']>): void {
  documentChanges += 1;
  if (result.document === undefined) {
    say(`The content cannot be saved: ${result.diagnostics.map((d) => d.message).join(' ')}`);
    return;
  }
  const text = serializeDocument(result.document);
  if (text === lastText) return;
  lastText = text;
  pages.update({ document: result.document });
  clearTimeout(waiting);
  waiting = setTimeout(flush, CHANGE_DELAY_MS);
}

function start(message: Extract<HostMessage, { type: 'init' }>): void {
  // Only the start that paints is reported: the parts of starts that were refused before it go, and
  // the wait for this document counts from the script being ready.
  if (!painted.has('visible')) {
    steps.length = 0;
    stepAt = scriptReady;
  }
  step('until the document arrived');
  if (message.dataSets !== undefined) dataSets = message.dataSets;
  recordTypes = message.recordTypes ?? [];
  recordsViews = message.records ?? [];
  const sheet = parseStylesheet(message.stylesheetText);
  step('stylesheet');
  const errors = sheet.diagnostics.filter((d) => d.severity === 'error');
  if (errors.length > 0) {
    refuse('The stylesheet has errors', errors.map(reasonOf), false);
    return;
  }
  const parsed = parseDocument(message.documentText);
  step('parse document');
  if (parsed.diagnostics.length > 0) {
    refuse('This file cannot be edited visually', parsed.diagnostics.map(reasonOf), false);
    return;
  }
  documentType = parsed.document.meta.type;
  const records = currentRecords();
  diagramSource.close(false);
  previews.clear();
  editor?.destroy();
  element('editor').replaceChildren();
  usedIds = new Set(message.usedIds);
  removedFromOutside = 0;
  lastText = serializeDocument(parsed.document);
  metadataPending = false;
  metadata.complete({ ok: true, meta: parsed.document.meta });
  metadata.update({
    defaults: message.defaults,
    fields: fieldMap(message.fields),
    templates: templateNames(sheet.stylesheet),
  });
  say('');
  refused.hidden = true;
  editing.hidden = false;
  step('properties');
  editor = createStanzaEditor({
    element: element('editor'),
    stylesheet: sheet.stylesheet,
    document: parsed.document,
    ...(message.linkSchemes !== undefined ? { linkSchemes: message.linkSchemes } : {}),
    onChange,
    // The typed characters of a shortcut are an edit of their own, which Undo leaves (ADR 0128).
    onShortcutTyped: flush,
    onNotice: (notice) => {
      // A refused key is answered as a refused button is: a mark left off or not offered gets its note.
      if (notice.answer !== undefined) answered(notice.answer.command, notice.answer.result);
      // A third Enter is told at the cursor (ADR 0117).
      else if (notice.code === BREAK_REPEATED_NOTICE) tell(notice.message);
      else say(`${notice.code}: ${notice.message}`);
    },
    onReferenceTrigger: () => {
      references.open({ replaces: '@' });
    },
    usedIds: () => usedIds,
    figureImages: shownFigureImages(),
    ...(dataSets !== undefined
      ? { drawView: viewDrawer(dataSets, () => editor?.getStylesheet()) }
      : {}),
    recordTypes,
    ...(records !== undefined ? { records } : {}),
    onOpenRecord: (source) => {
      send({ type: 'open-record', ...source });
    },
    onNumberSuggestions: (suggestions) => {
      numbers.show(suggestions);
    },
    onCollapsedSections: (ids) => {
      kept = { ...kept, sections: ids };
      keepState();
    },
    editable: message.projectReady,
    onContextChange: () => {
      // The diagram whose source is open went, as by an undo.
      const open = diagramSource.editing();
      if (open !== undefined && editor?.positionOf(open) === undefined) diagramSource.close(false);
      toolbar.schedule();
      pathBar.schedule();
      objectTab.schedule();
      problemsTab.schedule();
      reviewTab.schedule();
      reviewTab.followSelection();
      showChanges();
    },
    ...(nonce !== undefined ? { styleNonce: nonce } : {}),
  });
  // The sections that were collapsed when the document was last open (ADR 0125).
  if (kept.sections.length > 0) editor.setCollapsedSections(kept.sections);
  step('editor');
  pages.update({
    stylesheet: sheet.stylesheet,
    defaults: message.defaults,
    document: parsed.document,
  });
  step('pages');
  editor.setDiagnostics(inline);
  showThreads();
  toolbar.refresh();
  pathBar.refresh();
  objectTab.refresh();
  problemsTab.refresh();
  inspector.layout();
  step('toolbar and panels');
  measurePaint('visible');
  projectReady(message.projectReady);
}

/** Says which pictures from the host failed the check and were left out; the rest are shown. */
function reportDropped(dropped: readonly DroppedImage[] | undefined): void {
  if (dropped === undefined || dropped.length === 0) return;
  const text = droppedImagesText(dropped);
  console.warn(`Stanza: ${text}`);
  say(text);
}

function handle(message: HostMessage): void {
  switch (message.type) {
    case 'data-sets':
      dataSets = message.sets;
      editor?.setViewDrawer(drawViews());
      objectTab.refresh();
      return;
    case 'record-types':
      recordTypes = message.types;
      editor?.setRecordTypes(recordTypes);
      editor?.setRecords(currentRecords());
      objectTab.refresh();
      toolbar.refresh();
      return;
    case 'records':
      recordsViews = message.records;
      refreshRecords();
      return;
    case 'link-schemes':
      editor?.setLinkSchemes(message.schemes);
      return;
    case 'init':
      start(message);
      return;
    case 'project-ready':
      usedIds = new Set(message.usedIds);
      if (message.dataSets !== undefined) {
        dataSets = message.dataSets;
        editor?.setViewDrawer(drawViews());
      }
      projectReady(true);
      toolbar.refresh();
      return;
    case 'external-text': {
      if (editor === undefined) return;
      const parsed = parseDocument(message.text);
      if (parsed.diagnostics.length > 0) {
        refuse('This file cannot be edited visually', parsed.diagnostics.map(reasonOf), false);
        return;
      }
      // The text that came in is newer than anything that was waiting to be sent.
      clearTimeout(waiting);
      waiting = undefined;
      const change = editor.setDocument(parsed.document, {
        cursor: 'at-change',
        markChanges: message.mark !== false,
      });
      removedFromOutside += change.removed;
      showChanges();
      showThreads();
      lastText = serializeDocument(parsed.document);
      pages.update({ document: parsed.document });
      metadata.update({ meta: parsed.document.meta }, true);
      if (parsed.document.meta.type !== documentType) {
        documentType = parsed.document.meta.type;
        refreshRecords();
      }
      return;
    }
    case 'metadata-fields':
      metadata.update({ fields: fieldMap(message.fields) });
      return;
    case 'metadata-result': {
      if (!metadataPending || editor === undefined) return;
      metadataPending = false;
      if (message.ok) {
        const parsed = parseDocument(message.text);
        if (parsed.diagnostics.length > 0) {
          refuse(
            'The properties result cannot be edited visually',
            parsed.diagnostics.map(reasonOf),
            false,
          );
          return;
        }
        editor.setMetadata(parsed.document.meta);
        if (parsed.document.meta.type !== documentType) {
          documentType = parsed.document.meta.type;
          refreshRecords();
        }
        pathBar.refresh();
        lastText = message.text;
        pages.update({ document: parsed.document });
        metadata.complete({ ok: true, meta: parsed.document.meta });
      } else metadata.complete({ ok: false, message: message.message });
      setReady(ready);
      return;
    }
    case 'stylesheet': {
      const sheet = parseStylesheet(message.text);
      const errors = sheet.diagnostics.filter((d) => d.severity === 'error');
      if (errors.length > 0) {
        say(`The stylesheet has errors: ${errors.map((d) => d.message).join(' ')}`);
        return;
      }
      const problems = editor?.setStylesheet(sheet.stylesheet) ?? [];
      say(problems.map((d) => d.message).join(' '));
      if (editor !== undefined && problems.every((d) => d.severity !== 'error')) {
        pages.update({ stylesheet: sheet.stylesheet });
        objectTab.refresh();
        problemsTab.refresh();
        metadata.update({ templates: templateNames(sheet.stylesheet) });
      }
      return;
    }
    case 'images':
      pages.update({ images: new Map(Object.entries(message.images)) });
      reportDropped(message.dropped);
      return;
    case 'figure-images': {
      figureImages = new Map(Object.entries(message.images));
      reportDropped(message.dropped);
      // The host has stored what was drawn; only the preview of a source that is open stays.
      const open = diagramSource.editing();
      for (const key of [...previews.keys()]) {
        if (open === undefined || key !== diagramImageKey(open)) previews.delete(key);
      }
      showFigureImages();
      return;
    }
    case 'defaults':
      pages.update({ defaults: message.defaults });
      metadata.update({ defaults: message.defaults });
      return;
    case 'used-ids':
      usedIds = new Set(message.ids);
      return;
    case 'reveal':
      // The host counts the blocks of the document, where a block and its caption are one.
      if (editor !== undefined) {
        revealBlock(editor, editor.editorBlock(message.block), element('top'), window, message.row);
      }
      return;
    case 'make-reference':
      references.open();
      return;
    case 'edit-styles':
      editStylesAtCursor();
      return;
    case 'zoom':
      zoom.set(message.request);
      return;
    case 'sections':
      editor?.sections(message.action);
      // ADR 0125: find does not search collapsed text, and Expand All says so.
      if (message.action === 'collapse-all') {
        say(`${NOT_SEARCHED} Expand All Sections (Ctrl+K Ctrl+J) shows them.`);
      }
      return;
    case 'measure-actions': {
      const content = element('editor').querySelector<HTMLElement>('.ProseMirror');
      if (editor === undefined || content === null || !ready || measuring) {
        // Nothing can be measured now; an answer with no runs keeps the host from waiting for one.
        send({
          type: 'action-timings',
          timings: { type: [], enter: [], style: [], strong: [] },
          applied: { type: 0, enter: 0, style: 0, strong: 0 },
        });
        return;
      }
      measuring = true;
      void measureActions(editor, content, message.runs, () => documentChanges).then((result) => {
        send({ type: 'action-timings', ...result });
      });
      return;
    }
    case 'navigation-finished':
      navigation.finish();
      return;
    case 'figure-image': {
      // The picture is shown at once; the host sends it again once the project is checked.
      figureImages = new Map([...figureImages, [message.src, message.url]]);
      showFigureImages();
      if (message.purpose === 'insert') figures.open(message.src);
      else if (editor !== undefined) {
        const command = { type: 'set-figure', src: message.src } as const;
        answered(command, editor.run(command));
        editor.focus();
      }
      return;
    }
    case 'diagnostics':
      fixes = new WeakMap();
      inline = message.diagnostics.map((entry) => {
        const diagnostic: Diagnostic = {
          severity: entry.severity,
          code: entry.code,
          message: entry.message,
          ...(entry.path !== undefined ? { path: entry.path } : {}),
          ...(entry.nodeId !== undefined && isNodeId(entry.nodeId) ? { nodeId: entry.nodeId } : {}),
        };
        if (entry.fix !== undefined) fixes.set(diagnostic, entry.fix);
        return diagnostic;
      });
      editor?.setDiagnostics(inline);
      problemsTab.refresh();
      drawStale(inline);
      return;
    case 'review-threads':
      reviewTab.setThreads(message.threads);
      return;
    case 'thread-status-done':
      reviewTab.done(message.key);
      return;
    case 'review-round':
      reviewRound.show(message.status, message.folder);
      return;
    case 'review-done':
      reviewRound.done();
      return;
    case 'declared':
      declared(message.ok, message.message);
      return;
    case 'refused':
      refuse(message.title, message.reasons, message.canFormat);
      return;
  }
}

/** The longest text of a block that the style editor's sample shows (ADR 0107). */
const STYLE_TEXT_LENGTH = 120;

/**
 * The paragraph or table style of the level chosen in the path bar, or of the block above a mark
 * that is chosen, with the text of that block for the style's sample (ADR 0107).
 */
function chosenStyle():
  | {
      readonly kind: 'paragraph-style' | 'table-style' | 'break-style';
      readonly name: string;
      readonly text?: string;
    }
  | undefined {
  if (editor === undefined) return undefined;
  const path = editor.getSelectionPath();
  const chosen = path.findIndex((level) => level.chosen);
  for (let index = chosen < 0 ? path.length - 1 : chosen; index >= 0; index -= 1) {
    const level = path[index];
    if (level === undefined || level.style === undefined) continue;
    if (level.family !== 'paragraph' && level.family !== 'table' && level.family !== 'break') {
      continue;
    }
    const kind =
      level.family === 'table'
        ? 'table-style'
        : level.family === 'break'
          ? 'break-style'
          : 'paragraph-style';
    const text =
      kind === 'paragraph-style' && level.pos !== undefined
        ? editor.textAt(level.pos).replace(/\s+/g, ' ').trim().slice(0, STYLE_TEXT_LENGTH)
        : '';
    return { kind, name: level.style, ...(text === '' ? {} : { text }) };
  }
  return undefined;
}

/** Opens the style editor at the style of the block at the cursor (ADR 0107). */
function editStylesAtCursor(): void {
  const chosen = chosenStyle();
  send(
    chosen === undefined
      ? { type: 'edit-styles' }
      : {
          type: 'edit-styles',
          style: { kind: chosen.kind, name: chosen.name },
          ...(chosen.text === undefined ? {} : { text: chosen.text }),
        },
  );
}

window.addEventListener('message', (event: MessageEvent<unknown>) => {
  const message = parseHostMessage(event.data);
  if (message !== undefined) handle(message);
});

// A webview that is hidden or closed may not get to run a timer, so what waits is sent at once.
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flush();
});

// Undo and redo belong to the history of the document in VS Code, which gets the key. The browser's
// own undo of the page must not run as well.
document.addEventListener(
  'keydown',
  (event) => {
    if (isPathBarKey(event) && editor !== undefined && !editing.hidden) {
      event.preventDefault();
      event.stopPropagation();
      pathBar.focus();
      return;
    }
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && !event.altKey && (key === 'z' || key === 'y')) {
      event.preventDefault();
    }
  },
  true,
);

scriptReady = performance.now();
stepAt = scriptReady;
send({ type: 'ready' });
