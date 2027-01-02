import {
  BREAK_REPEATED_NOTICE,
  NOT_SEARCHED,
  columnAlignCss,
  createStanzaEditor,
  type EditorCommand,
  type EditorHint,
  type StanzaEditor,
} from '@stanza/editor';
import { ownData, type DataTarget } from './data-sections.js';
import {
  parseDocument,
  parseStylesheet,
  offerSectionData,
  planTableData,
  referableRows,
  serializeDocument,
  type ColumnChoice,
  type TableDataPlan,
} from '@stanza/format';
import {
  DEFAULT_PAGE_TEMPLATE_NAME,
  TERM_FIELD,
  applyDefaults,
  diagramImageKey,
  nodeIdFromRandomBytes,
  hasTitleMatter,
  inlineText,
  type Diagnostic,
  type DocumentMeta,
  type Document,
  type FieldDeclaration,
  defaultLabel,
  type ProjectDefaults,
  type StyleName,
  type Stylesheet,
  type TitleHintContext,
  type TitleProperty,
  type Table,
  isNodeId,
} from '@stanza/core';
import {
  droppedImagesText,
  parseHostMessage,
  MAX_TEXT_LENGTH,
  type DroppedImage,
  type HostMessage,
  type RecordFormView,
  type InlineFix,
  type MetadataField,
  type OtherDocumentHeadings as HostOtherHeadings,
  type Reason,
  type WebviewMessage,
} from '../../shared/protocol.js';
import { measureActions } from './measure.js';
import { FigureImages } from './figure-images.js';
import { ProjectRecords } from './project-records.js';
import { StartupTiming } from './startup-timing.js';
import { mergedText } from './merged-text.js';
import { OutgoingText } from './outgoing-text.js';
import { chosenStyle, editStylesMessage } from './style-at-cursor.js';
import { inlineDiagnostics } from './inline-diagnostics.js';
import { createChangesBar } from './changes.js';
import { createTutorialBar } from './tutorial-bar.js';
import { createNotices } from './notices.js';
import { createMetadataPanel } from './metadata.js';
import { createTitleMatterFields, withProperty, type PropertyKey } from './title-matter.js';
import { createColumnMenu } from './column-menu.js';
import { createPropertyMenu, newPropertyOf } from './property-menu.js';
import { viewByHand, type ViewByHandHost } from './view-by-hand.js';
import { UnlockedViews } from './unlocked-views.js';
import { catalogued } from './views.js';
import { viewAction } from './view-buttons.js';
import { createFilterPanel } from '../shared/column-heads.js';
import { createFigurePrompt } from './figure-prompt.js';
import { chooseDocumentAroundText } from './around-text.js';
import { createDiagrams } from './diagrams.js';
import { createNoteList } from './note-list.js';
import { createNumberList } from './number-list.js';
import { createAuthorComments } from './author-comments.js';
import { createTermPrompt } from './term-prompt.js';
import { createHintMenu, reachedText } from './hint-menu.js';
import { rowKeysOf, sameRowKeys } from './row-keys.js';
import { createReferencePicker } from './reference-picker.js';
import { installReferenceNavigation } from './reference-navigation.js';
import { revealBlock } from './reveal.js';
import { createReviewTab } from './review-tab.js';
import { createHintsTab } from './hints-tab.js';
import { createProblemsTab } from './problems-tab.js';
import { createReviewDocuments } from './review-documents.js';
import { createReviewRoundBar } from './review-round-bar.js';
import { createSheet, templateOf } from '../shared/sheet.js';
import { createPathBar, isPathBarKey } from './path-bar.js';
import { createInspector, parseInspectorState, type InspectorState } from '../shared/inspector.js';
import { keepFocus } from '../shared/keep-focus.js';
import { documentProperties, type DocumentProperties, type OtherDocument } from './properties.js';
import { SET_UP_CONTROL, createObjectTab } from './object-tab.js';
import { buildToolbar, parseTextParts, type BarPart } from './toolbar.js';
import {
  anchoredScroll,
  createZoom,
  parseSections,
  parseViewState,
  PINCH_SETTLE_MS,
  wheelZoom,
  distance,
  type ViewState,
} from './view.js';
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

// The rules for the alignment of the columns of tables (ADR 0154), which the editor names by class.
{
  const aligned = document.createElement('style');
  if (nonce !== undefined) aligned.setAttribute('nonce', nonce);
  aligned.textContent = columnAlignCss();
  document.head.append(aligned);
}

let editor: StanzaEditor | undefined;
let usedIds = new Set<string>();
/** The headings of the other documents of the project, for the list of references (B-125). */
let otherDocuments: readonly OtherDocument[] = [];
/** The headings as the host sent them, whose IDs the parser of the message checked. */
const asOtherHeadings = (
  documents: readonly HostOtherHeadings[] | undefined,
): readonly OtherDocument[] => (documents ?? []) as readonly OtherDocument[];
/** The images of the figures, and the drawings of diagrams not stored yet (ADR 0102, item 268). */
const figureImages = new FigureImages((images) => {
  editor?.setFigureImages(images);
});
/** What the checks of the project say about this document, shown on the blocks. */
let inline: readonly Diagnostic[] = [];
/** The quick fixes of the diagnostics, as the host sent them, for the Problems tab (item 255). */
let fixes = new WeakMap<Diagnostic, InlineFix>();
/** Places the threads of the reviews in the text, and shows them in the Review tab (item 254). */
function showThreads(): void {
  reviewTab.place();
}
/** The records and data of the project, as the host last sent them (ADRs 0111, 0113, 0118). */
const project = new ProjectRecords(() => shownStylesheet);
/** The text of the document on its way to the host, after a pause in typing. */
const outgoing = new OutgoingText((text) => {
  send({ type: 'change', text });
});
/** How many blocks that were removed by changes from outside are not yet dismissed. */
let removedFromOutside = 0;
/** How many changes of the document the editor has had, to check that a measured action did one. */
let documentChanges = 0;
let ready = false;
let metadataPending = false;
/** Where the properties edit that waits came from: the Properties tab, or a field on the page. */
let metadataFrom: 'panel' | 'fields' = 'panel';
/** The declarations of the project's fields, for the labels of the fields on the page. */
let projectFields: ReadonlyMap<string, FieldDeclaration> | undefined;
/** The stylesheet and the project's defaults as last received, for the hints of title matter. */
let shownStylesheet: Stylesheet | undefined;
let projectDefaults: ProjectDefaults = {};

const fieldMap = (
  fields: readonly MetadataField[] | undefined,
): ReadonlyMap<string, FieldDeclaration> | undefined =>
  fields === undefined ? undefined : new Map(fields.map(({ name, ...field }) => [name, field]));
const templateNames = (sheet: Stylesheet): readonly string[] => [
  ...new Set([DEFAULT_PAGE_TEMPLATE_NAME, ...sheet.pageTemplates.keys()]),
];

/** The timing of the first start (ADR 0101). */
const timing = new StartupTiming(send);
const step = (name: string): void => {
  timing.step(name);
};

function projectReady(ready: boolean): void {
  setReady(ready);
  element('startup-status').textContent = ready
    ? ''
    : 'Checking project... This preview is read-only.';
  if (ready) {
    element('editor').removeAttribute('aria-busy');
    timing.paint('editable');
  } else element('editor').setAttribute('aria-busy', 'true');
}

function setReady(value: boolean): void {
  ready = value;
  editor?.setEditable(ready && !metadataPending);
  toolbar.setEditable(ready && !metadataPending);
  metadata.update({ editable: ready });
  titleMatter.refresh();
}

const {
  say,
  tell,
  offer,
  answered: answeredAtCursor,
  addContentsStyles,
  declared,
} = createNotices(notices, send, (command) => editor?.run(command), {
  root: element('variant-note'),
  at: () => editor?.selectionBox(),
  styleLabel: (style) => editor?.getContext().labels.paragraph.get(style as StyleName) ?? style,
  focusText: () => {
    editor?.focus();
  },
});
/**
 * Shows what a command answered (ADR 0026). A refused mark also opens More in the Properties tab,
 * where its line and Declare variant are (ADR 0167).
 */
const answered: typeof answeredAtCursor = (command, result) => {
  answeredAtCursor(command, result);
  if (!result.ok && result.reason === 'mark-not-allowed') objectTab.openMore();
};
const navigation = installReferenceNavigation(
  element('editor'),
  (target) => {
    outgoing.flush();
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
  rows: (document) => referableRows(document, project.recordTypes),
  otherHeadings: () => otherDocuments,
  styled: (document) => project.styled(document),
  terms: () => project.terms(),
  properties: () => properties?.own ?? [],
  defineTerm: () => {
    defineTerm();
  },
});
const termPrompt = createTermPrompt(element('term-prompt'), { editor: () => editor });
/** On a Mac, Ctrl+. is Cmd+. (ADR 0132). */
const mac = /Mac/i.test(navigator.userAgent);
/** The list of what the + at the properties of a section adds (ADR 0204). */
const propertyMenu = createPropertyMenu(element('property-menu'), () => {
  editor?.focus();
});
/** The menu of a column of a table without a type (ADR 0145). */
const columnMenu = createColumnMenu(element('column-menu'), {
  table: (id) => tableOf(id)?.table,
  recordTypes: () => project.recordTypes,
  choose: (request, choice) => {
    makeTableData(request.table, choice);
  },
  setUp: (request) => {
    showTableSetUp(request.table);
  },
  back: () => {
    editor?.focus();
  },
  align: (request, align) => {
    if (editor === undefined) return;
    const command = {
      type: 'set-column-align',
      table: request.table,
      column: request.column,
      align,
    } as const;
    answered(command, editor.run(command));
    editor.focus();
  },
  fill: (request, byHand) => {
    if (editor === undefined) return;
    const command = {
      type: 'set-column-fill',
      table: request.table,
      column: request.column,
      byHand,
    } as const;
    answered(command, editor.run(command));
    editor.focus();
  },
  move: (request, direction) => {
    if (editor === undefined) return;
    const command = {
      type: 'move-column',
      table: request.table,
      column: request.column,
      direction,
    } as const;
    answered(command, editor.run(command));
    editor.focus();
  },
});

/** Sorting and filtering the views on the page by hand (ADR 0195). */
const handViews: ViewByHandHost = {
  sets: () => catalogued(project.dataSets ?? []),
  panel: createFilterPanel(),
  heard: (text) => {
    element('heard').textContent = text;
  },
  back: () => {
    editor?.focus();
  },
};

/** The views that are unlocked, whose cells change the data they show (ADR 0191). */
const unlocked = new UnlockedViews({
  sets: () => catalogued(project.dataSets ?? []),
  allSets: () => project.dataSets ?? [],
  // Its block is in this document: a table or a heading.
  isOwn: ({ nodeId }) => nodeId !== undefined && editor?.positionOf(nodeId) !== undefined,
  editable: () => ready && !metadataPending && editor !== undefined,
  send: (message) => {
    // What was typed in the document goes first, since the host may write in it.
    outgoing.flush();
    send(message);
  },
  heard: (text) => {
    element('heard').textContent = text;
  },
  say: (text) => {
    say(text);
  },
  offer: (text, label, title, act) => {
    offer(text, label, title, act);
  },
  back: () => {
    editor?.focus();
  },
  changed: () => {
    objectTab.refresh();
    toolbar.refresh();
  },
});
/** What draws the views of the document, with the rows of the unlocked ones in their places. */
const viewsDrawn = (): ReturnType<typeof project.drawViews> =>
  project.drawViews((id, text) => unlocked.heldRows(id, text));

/** A top-level table of the document as the editor holds it, with the heading above it. */
function tableOf(id: string): { table: Table; index: number; heading?: string } | undefined {
  const blocks = editor?.getDocument().document?.blocks ?? [];
  const index = blocks.findIndex((block) => block.type === 'table' && block.id === id);
  const table = blocks[index];
  if (table?.type !== 'table') return undefined;
  const above = blocks
    .slice(0, index)
    .reverse()
    .find((block) => block.type === 'heading');
  const heading =
    above?.type === 'heading' ? above.content.map(inlineText).join('').trim() : undefined;
  return { table, index, ...(heading !== undefined && heading !== '' ? { heading } : {}) };
}

/** The names that the project's record types and sets have, which a new one must not take. */
/**
 * The names a new type cannot take: those of the sets, and of the types that a set, another type or
 * a table of this document uses. A type that nothing uses, as Ctrl+Z after a table became data
 * leaves it, can be written again; the host checks the rest of the project (B-441).
 */
function takenNames(): ReadonlySet<string> {
  const sets = project.dataSets ?? [];
  const used = new Set([...sets.map((set) => set.name), ...sets.map((set) => set.type.name)]);
  for (const type of project.recordTypes) {
    for (const field of type.fields) {
      const value = field.type.kind === 'list' ? field.type.of : field.type;
      if (value.kind === 'reference') used.add(value.to);
    }
  }
  for (const block of editor?.getDocument().document?.blocks ?? []) {
    if (block.type === 'heading' && block.records !== undefined) used.add(block.records.type);
    if (block.type !== 'table') continue;
    if (block.recordType !== undefined) used.add(block.recordType);
    if (block.form !== undefined) used.add(block.form);
  }
  return used;
}

/**
 * Makes a table data (ADR 0145): the plan with the choice made, or as it was set up in the
 * Properties tab, sent to the host, which writes `keimeno.yaml` and the table's annotation.
 */
function makeTableData(id: string, choice?: ColumnChoice, given?: TableDataPlan): void {
  const found = tableOf(id);
  if (found === undefined || editor === undefined || !ready) return;
  const plan =
    given ??
    planTableData(
      found.table,
      { ...(found.heading !== undefined ? { heading: found.heading } : {}), taken: takenNames() },
      choice,
    );
  if ('refused' in plan) {
    say(plan.refused);
    return;
  }
  outgoing.flush();
  send({
    type: 'make-table-data',
    table: id,
    name: plan.name,
    label: plan.label,
    fields: plan.fields,
    ...(plan.key !== undefined ? { key: plan.key } : {}),
  });
  settingUp = true;
  say(`Setting up ${plan.label}…`);
}

/**
 * Set column types for a table (ADR 0145): the cursor goes into the table, and the Properties tab
 * shows its columns, with the focus on the first choice of type.
 */
/** A new ID for a block or a key, not one the project or the document has. */
function freshId(): string {
  for (;;) {
    const id = nodeIdFromRandomBytes(crypto.getRandomValues(new Uint8Array(10)));
    if (!usedIds.has(id) && tableOf(id) === undefined) return id;
  }
}

/**
 * The property that the author added to a section (ADR 0177), whose value they go on to write once
 * the host has written the type and the document: then the section is a record that has it.
 */
let propertyAsked:
  { readonly heading: string; readonly field: string; readonly at: number } | undefined;
/**
 * The host was asked to make a table data or to give sections properties, and the page says so till
 * the document changes.
 */
let settingUp = false;
/** After this long, the author is doing something else, or the host refused. */
const PROPERTY_WAIT_MS = 10_000;

function writeAskedProperty(): void {
  if (propertyAsked === undefined || editor === undefined) return;
  const late = performance.now() - propertyAsked.at > PROPERTY_WAIT_MS;
  if (late || editor.fillField(propertyAsked)) propertyAsked = undefined;
}

/** Whether the project is read, which giving sections properties needs; says so when it is not. */
/** What Turn into sections… or Turn into a table… would change, as the host last said. */
let recordFormPlan: RecordFormView | undefined;

function canSetUp(): boolean {
  if (editor !== undefined && ready && project.dataSets !== undefined) return true;
  say('The project is not read yet; try again in a moment.');
  return false;
}

/** The term that the host is adding to the list of terms kept elsewhere (ADR 0159). */
let termAsked: string | undefined;

/**
 * Define term (ADR 0158, ADR 0159): the selection becomes a term of the project's list. A list in a
 * table of this document gets a row; for a list in another document, or none yet, a short
 * definition is asked for in place (ADR 0163) and the term goes to the host, which adds it or makes
 * the terms document and answers with `term-added`; a list in sections
 * or a data file is opened, to add the term there.
 */
function defineTerm(): void {
  if (editor === undefined) return;
  if (project.dataSets === undefined) {
    say('The project is not read yet; try again in a moment.');
    return;
  }
  const set = project.termsSet();
  const source = set?.records.find((record) => record.source?.nodeId !== undefined)?.source;
  if (set !== undefined && source?.nodeId !== undefined && source.row !== undefined) {
    if (tableOf(source.nodeId)) {
      const command = {
        type: 'define-term',
        list: {
          kind: 'table',
          id: source.nodeId,
          recordType: set.type,
          ...(set.type.key === undefined ? { key: freshId() } : {}),
        },
      } as const;
      answered(command, editor.run(command));
      editor.focus();
      return;
    }
  }
  const elsewhere =
    set === undefined ||
    source === undefined ||
    (source.row !== undefined && source.path.endsWith('.k.md'));
  if (!elsewhere) {
    say(`The terms are kept in ${source.path}. Add the term there, then link to it.`);
    outgoing.flush();
    send({ type: 'open-record', ...source });
    return;
  }
  // The selection must be able to take the reference before the host adds the term.
  const check = editor.check({ type: 'define-term', list: { kind: 'reference', href: '#' } });
  if (!check.ok) {
    say(check.message);
    return;
  }
  const term = editor.getSelectedText().trim();
  // A term that is there already becomes a reference at once, with no field (ADR 0159, B-479).
  if (
    set?.type.key === TERM_FIELD &&
    set.records.some((record) => (record.key ?? record.values[TERM_FIELD]) === term)
  ) {
    termAsked = term;
    outgoing.flush();
    send({ type: 'add-term', term });
    return;
  }
  const key = set !== undefined && set.type.key === undefined ? { key: freshId() } : {};
  // A short definition, asked for in place; the author stays in the document (ADR 0163).
  termPrompt.open(term, (definition) => {
    termAsked = term;
    outgoing.flush();
    send({ type: 'add-term', term, ...key, ...(definition !== '' ? { definition } : {}) });
  });
}

/** The host added the term: the selection, when it is still on it, becomes a reference to it. */
function termAdded(term: string, href: string): void {
  if (editor === undefined || termAsked !== term) return;
  termAsked = undefined;
  if (editor.getSelectedText().trim() !== term) {
    say(`${term} is in the list of terms; select it again and link to it.`);
    return;
  }
  const command = { type: 'define-term', list: { kind: 'reference', href } } as const;
  answered(command, editor.run(command));
}

function showTableSetUp(id: string): void {
  const found = tableOf(id);
  if (editor === undefined || found === undefined) return;
  editor.setPosition({ block: found.index, offset: 0 });
  pathBar.refresh();
  inspector.show('object');
  objectTab.refresh();
  objectPanel.querySelector<HTMLElement>('select[aria-label^="Type of "]')?.focus();
}

/** The menu of a hint, and the hints dismissed in this document (ADR 0132). */
const hintMenu = createHintMenu(
  element('hint-menu'),
  {
    editor: () => editor,
    flush: () => {
      outgoing.flush();
    },
    say: (text) => {
      say(text);
    },
    keep: (keys) => {
      send({ type: 'dismissed-hints', keys });
    },
    openAction: (hint) => {
      showHintAction(hint);
    },
  },
  mac,
);
// Typing "Figure " or "Table " offers references to the numbered blocks (item 220).
const numbers = createNumberList(element('numbers'), (index) => {
  editor?.acceptNumberSuggestion(index);
});
// Typing "> " at the start of a paragraph offers the kinds of note (ADR 0157).
const noteKinds = createNoteList(element('note-kinds'), (index) => {
  editor?.acceptNoteSuggestion(index);
});
const figures = createFigurePrompt(element('figures'), {
  editor: () => editor,
  answered,
  diagramInserted: () => {
    editDiagram();
  },
});

function setPreview(id: string, url: string | undefined): void {
  figureImages.setPreview(diagramImageKey(id), url);
}

/** The diagrams: drawing, storing, editing their source, and drawing stale ones (ADR 0104). */
const diagrams = createDiagrams({
  editor: () => editor,
  mermaidUri: document.querySelector('meta[name="stanza-mermaid"]')?.getAttribute('content') ?? '',
  nonce,
  send,
  say: (text) => {
    say(text);
  },
  answered,
  preview: setPreview,
});
const diagramSource = diagrams.source;
/** Opens the source of the selected diagram under its drawing (item 268). */
function editDiagram(): void {
  diagrams.edit();
}
/** Asks for another image for the selected figure. */
function replaceImage(): void {
  send({ type: 'pick-figure-image', purpose: 'replace' });
}
/** Opens the data editor at a set or a record type. */
function openData(target: DataTarget): void {
  send({ type: 'open-data-editor', ...target });
}
/** Shows what is selected in the Properties tab, with the focus on the first control that matches. */
function showInProperties(selector: string): void {
  inspector.show('object');
  problemsTab.refresh();
  objectTab.focus(selector);
}
const toolbar = buildToolbar(element('toolbar'), {
  editor: () => editor,
  answered,
  addColumn: () => {
    // A table of data gets the column as a property of its type, which the host writes (ADR 0160).
    const place = editor?.columnPlace();
    const type = place?.recordType;
    if (place === undefined || type === undefined || place.form) return false;
    if (!project.recordTypes.some((each) => each.name === type)) return false;
    outgoing.flush();
    send({ type: 'add-table-column', table: place.table, column: place.column });
    return true;
  },
  textParts: () => kept.textParts,
  keepTextParts: (parts) => {
    kept.textParts = parts;
    keepState();
  },
  editLink: () => {
    references.open();
  },
  insertImage: () => {
    send({ type: 'pick-figure-image', purpose: 'insert' });
  },
  insertDiagram: () => {
    figures.openDiagram();
  },
  altText: () => {
    showFigure();
  },
  editDiagram,
  replaceImage,
  viewAction: (button) =>
    viewAction(button, {
      level: editor?.getSelectionPath().find((each) => each.kind === 'view'),
      sets: catalogued(project.dataSets ?? []),
      lock: (id) => unlocked.lockOf(id),
      show: showInProperties,
      openData: (set) => {
        openData({ set });
      },
    }),
  exportDocx: () => {
    // The host exports what is open, so what is typed goes first.
    outgoing.flush();
    send({ type: 'export-docx' });
  },
  editStyles: () => {
    editStylesAtCursor();
  },
  editData: () => {
    send({
      type: 'open-data-editor',
      ...ownData(editor?.getRecords() ?? [], project.dataSets ?? []),
    });
  },
  recordTypes: () => project.recordTypes,
  records: () => {
    const list = editor?.getRecordList();
    return list === undefined
      ? undefined
      : { recordType: list.recordType, records: project.current() };
  },
  // The lists a view can show (ADR 0111): those with a name, from the catalogue or of their own.
  projectLists: () =>
    (project.dataSets ?? [])
      .filter((set) => set.catalogued)
      .map((set) => ({ name: set.name, rows: set.records.length })),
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
/**
 * Sends new properties to the host as one edit of the front matter (ADR 0080): from the Properties
 * tab, or from a field of the title matter (ADR 0143). Returns why not, when it cannot.
 */
function sendMetadata(meta: DocumentMeta, from: 'panel' | 'fields'): string | undefined {
  const result = editor?.getDocument();
  if (!ready || metadataPending || result?.document === undefined) {
    return 'The document is not ready for a properties edit.';
  }
  const text = serializeDocument({ ...result.document, meta });
  if (outgoing.text.length > MAX_TEXT_LENGTH || text.length > MAX_TEXT_LENGTH) {
    return `Properties cannot be applied: the document exceeds ${String(MAX_TEXT_LENGTH)} characters.`;
  }
  outgoing.flush();
  metadataPending = true;
  metadataFrom = from;
  setReady(ready);
  send({ type: 'metadata-change', before: outgoing.text, text });
  return undefined;
}
const metadata = createMetadataPanel(metadataPanel, {
  editLayout: (layout) => {
    send({ type: 'edit-layout', layout });
  },
  apply: (meta) => {
    const refused = sendMetadata(meta, 'panel');
    if (refused !== undefined) metadata.complete({ ok: false, message: refused });
  },
  openProject: (setting) => {
    send({ type: 'open-project', ...(setting !== undefined ? { setting } : {}) });
  },
});
/** The review buttons, and where the round stands (ADR 0088), at the top of the Review tab. */
const reviewRound = createReviewRoundBar(send);
/** The documents of the project in review (ADR 0211), at the end of the Review tab. */
const reviewDocuments = createReviewDocuments(send);
/** The path of the selection under the top bar (ADR 0105). */
const pathBar = createPathBar(element('path'), () => editor);
/**
 * What the webview keeps between openings: the view of the desk, the inspector, and the collapsed
 * sections by heading ID (ADR 0125).
 */
let kept: {
  view: ViewState;
  inspector: InspectorState;
  sections: readonly string[];
  /** For what the top bar shows the buttons of text (ADR 0200). */
  textParts: readonly BarPart[];
} = {
  view: parseViewState(api.getState()),
  inspector: parseInspectorState(
    (api.getState() as { inspector?: unknown } | undefined)?.inspector,
  ),
  sections: parseSections((api.getState() as { sections?: unknown } | undefined)?.sections),
  textParts: parseTextParts((api.getState() as { textParts?: unknown } | undefined)?.textParts),
};
/** The sections folded in the Properties tab, by kind, which the host keeps (ADR 0167, B-481). */
let foldedKinds: readonly string[] = [];
const keepState = (): void => {
  api.setState({
    ...kept.view,
    inspector: kept.inspector,
    sections: kept.sections,
    textParts: kept.textParts,
  });
};
/** The inspector on the right (ADR 0105), with its Properties tab. */
const objectPanel = document.createElement('div');
/** Draws the Hints tab again, once it exists; the inspector calls it while its tabs are added. */
let refreshHintsTab = (): void => undefined;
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
    refreshHintsTab();
  },
});
/** Draws the records again, after their rule, their record type or the document's type changed. */
const refreshRecords = (): void => {
  editor?.setRecords(project.current());
  toolbar.refresh();
};

const objectTab = createObjectTab(objectPanel, {
  editor: () => editor,
  dataSets: () => project.dataSets ?? [],
  viewLock: (id) => unlocked.lockOf(id),
  recordTypes: () => project.recordTypes,
  terms: () => project.terms(),
  stylesheet: () => editor?.getStylesheet(),
  answered,
  declareVariant: (style, mark) => {
    say(`Declaring ${mark} in the style ${style}...`);
    send({ type: 'declare-variant', style, mark });
  },
  addContentsStyles,
  editStyle: (kind, name, mark) => {
    const text = (editor === undefined ? undefined : chosenStyle(editor))?.text;
    send({
      type: 'edit-styles',
      style: { kind, name },
      ...(mark === undefined ? {} : { mark }),
      ...(text === undefined ? {} : { text }),
    });
  },
  openData,
  addField: (field) => {
    send({ type: 'add-record-field', ...field });
  },
  addColumn: (table) => {
    outgoing.flush();
    send({ type: 'add-table-column', table });
  },
  showKeys: (shown) => {
    editor?.setShowKeys(shown);
    send({ type: 'show-keys', shown });
  },
  styled: (document) => project.styled(document),
  referenceChoices: (target) => properties?.choices(target) ?? [],
  sectionData: (id) => {
    const document = editor?.getDocument().document;
    // A document of a type with records has them by that type alone (ADR 0176).
    if (document === undefined || project.recordsOfType() || !isNodeId(id)) return undefined;
    return offerSectionData(document, id, takenNames());
  },
  makeSectionData: (plan, setup, added) => {
    if (!canSetUp()) return;
    propertyAsked = added === undefined ? undefined : { ...added, at: performance.now() };
    outgoing.flush();
    send({
      type: 'make-section-data',
      under: plan.under,
      name: setup.name,
      label: plan.label,
      fields: setup.fields,
      ...(setup.prefix !== undefined ? { prefix: setup.prefix } : {}),
      ...(added !== undefined ? { property: added.field } : {}),
    });
    settingUp = true;
    say(`Setting up properties for "${plan.title}"…`);
  },
  useSectionType: (plan, recordType) => {
    if (!canSetUp()) return;
    outgoing.flush();
    send({ type: 'use-section-type', under: plan.under, recordType });
  },
  recordForms: {
    into: (id) => {
      if (project.dataSets === undefined || !isNodeId(id)) return undefined;
      const block = editor?.getDocument().document?.blocks.find((each) => each.id === id);
      if (block?.type === 'table' && block.recordType !== undefined) return 'sections';
      return block?.type === 'heading' && block.records !== undefined ? 'table' : undefined;
    },
    ask: (request) => {
      if (!canSetUp()) return;
      outgoing.flush();
      send({ type: 'plan-record-form', request });
    },
    planned: (id) => (recordFormPlan?.id === id ? recordFormPlan : undefined),
    change: (request) => {
      if (!canSetUp()) return;
      outgoing.flush();
      send({ type: 'change-record-form', request });
    },
  },
  tablePlan: (id) => {
    const found = tableOf(id);
    if (found === undefined) return undefined;
    const heading = found.heading !== undefined ? { heading: found.heading } : {};
    return {
      table: found.table,
      plan: planTableData(found.table, { ...heading, taken: takenNames() }),
    };
  },
  makeTableData: (id, plan) => {
    makeTableData(id, undefined, plan);
  },
  useTableType: (id, recordType, set) => {
    if (editor === undefined || !ready) return;
    // The host types the table in the text it has, so the last edits go first.
    outgoing.flush();
    send({ type: 'use-table-type', table: id, recordType, ...(set !== undefined ? { set } : {}) });
  },
  createDataSet: (setup) => {
    send({ type: 'create-data-set', ...setup });
  },
  replaceImage,
  editDiagram,
  followLink: (target) => {
    // As Ctrl+click on the link does (ADR 0063).
    outgoing.flush();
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
  folded: () => foldedKinds,
  fold: (folded) => {
    foldedKinds = folded;
    send({ type: 'folded-sections', kinds: folded });
  },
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
/** The Hints tab (ADR 0152): every hint of the document, hidden when there are none. */
const hintsPanel = document.createElement('div');
const hintsTab = createHintsTab(hintsPanel, {
  editor: () => editor,
  use: (hint) => {
    hintMenu.use(hint);
  },
  dismiss: (hint) => {
    hintMenu.dismiss(hint);
  },
  restore: (key) => {
    hintMenu.restore(key);
  },
  flush: () => {
    outgoing.flush();
  },
  say: (text) => {
    say(text);
  },
  count: (count) => {
    inspector.setCount('hints', count);
  },
  hidden: (hidden) => {
    inspector.setHidden('hints', hidden);
  },
  visible: () => inspector.visible('hints'),
  marked: (marked) => {
    inspector.setMarked('hints', marked);
  },
  seen: () => {
    send({ type: 'new-hints-seen' });
  },
});
refreshHintsTab = () => {
  hintsTab.refresh();
};
inspector.addTab('hints', 'Hints', hintsPanel, '💡');
inspector.setHidden('hints', true);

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

chooseDocumentAroundText(element('desk'), element, showDocumentProperties);

/**
 * Shows the action of a hint in the Properties tab (ADR 0134): the cursor goes into its block, and
 * the focus to the first control of Create data set or of Add field.
 */
function showHintAction(hint: EditorHint): void {
  if (editor === undefined || hint.conversion.type !== 'open') return;
  // Where the title and the other properties are, when the page shows none (ADR 0143).
  if (hint.conversion.action === 'document-properties') {
    showDocumentProperties(true);
    return;
  }
  // A table that reads as data: Set column types for it (ADR 0145).
  if (hint.conversion.action === 'set-column-types') {
    editor.selectAt(hint.from + 1);
    const table = editor.getSelectionPath().find((level) => level.kind === 'table');
    if (table?.id !== undefined) showTableSetUp(table.id);
    return;
  }
  editor.selectAt(hint.from + 1);
  pathBar.refresh();
  inspector.show('object');
  problemsTab.refresh();
  // The action may be under More, which opens for it (ADR 0167).
  objectTab.focus(
    hint.conversion.action === 'create-data-set'
      ? SET_UP_CONTROL
      : 'select[aria-label^="Type of "]',
  );
}

/**
 * Stanza: Show Properties (ADR 0167): the Properties tab, with the focus on the first control of its
 * First band. Escape there puts the focus back in the text.
 */
function showProperties(): void {
  inspector.show('object');
  problemsTab.refresh();
  objectTab.focusFirst();
}
objectPanel.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || editor === undefined) return;
  // A menu or a field of the tab that takes Escape itself keeps it.
  if (event.defaultPrevented) return;
  editor.focus();
});

/** Shows the selected figure in the Properties tab, with the focus on its alt text. */
function showFigure(): void {
  // A picture that only decorates has no alt text; the focus is then on the box that says so.
  showInProperties('.inspector-field > input:not(:disabled), .inspector-check > input');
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
/**
 * What was typed in fields of the title matter while an edit of the properties was on its way to
 * the host: written when its answer comes, so that a quick Tab loses nothing (B-437).
 */
const queuedFields = new Map<PropertyKey, string>();
/** Writes the fields that were typed, as one edit of the front matter. */
function writeFields(): void {
  const current = editor?.getDocument().document;
  if (current === undefined || queuedFields.size === 0) return;
  let meta = current.meta;
  for (const [key, value] of queuedFields) meta = withProperty(meta, key, value, projectFields);
  queuedFields.clear();
  const refused = sendMetadata(meta, 'fields');
  if (refused !== undefined) say(refused);
}
/** The title matter written on the page (ADR 0143): the fields of the cover and the title block. */
const titleMatter = createTitleMatterFields({
  fields: () => projectFields,
  // The fields stay open while an edit is on its way; what is typed then waits for its answer.
  editable: () => ready && editor !== undefined,
  write: (key, value) => {
    queuedFields.set(key, value);
    if (!metadataPending) writeFields();
  },
  toBody: () => {
    editor?.setPosition({ block: 0, offset: 0 });
    editor?.focus();
  },
});
const pages = createSheet({
  cover: element('cover'),
  titleBlock: element('title-block'),
  header: element('header'),
  footer: element('footer'),
  fields: titleMatter,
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
// Ctrl and the mouse wheel zoom the page by steps about the pointer (ADR 0156), and not VS Code's
// window. A pinch, on a touchpad or a touchscreen, follows the fingers and settles on a step when it
// ends (ADR 0169). Outside the desk they do as before.
/** Changes the zoom, keeping the point at `x`, `y` in the window where it is on the screen. */
function zoomAbout(x: number, y: number, change: () => void): void {
  const desk = element('desk');
  const box = desk.getBoundingClientRect();
  const top = box.top + window.scrollY;
  const before = zoom.factor();
  change();
  const after = zoom.factor();
  if (after === before) return;
  window.scrollTo({ top: anchoredScroll(window.scrollY, y, top, before, after) });
  desk.scrollLeft = anchoredScroll(desk.scrollLeft, x - box.left, 0, before, after);
}
let pinchAt: { x: number; y: number } | undefined;
let settleTimer: ReturnType<typeof setTimeout> | undefined;
function settlePinch(): void {
  if (settleTimer !== undefined) clearTimeout(settleTimer);
  settleTimer = undefined;
  const at = pinchAt;
  if (at === undefined) return;
  pinchAt = undefined;
  zoomAbout(at.x, at.y, () => {
    zoom.settle();
  });
}
element('desk').addEventListener(
  'wheel',
  (event) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    const zoomed = wheelZoom(event);
    if (zoomed === undefined) return;
    if (zoomed.kind === 'step') {
      settlePinch();
      zoomAbout(event.clientX, event.clientY, () => {
        zoom.set(zoomed.direction);
      });
      return;
    }
    pinchAt = { x: event.clientX, y: event.clientY };
    zoomAbout(event.clientX, event.clientY, () => {
      zoom.follow(zoom.factor() * zoomed.scale);
    });
    if (settleTimer !== undefined) clearTimeout(settleTimer);
    settleTimer = setTimeout(settlePinch, PINCH_SETTLE_MS);
  },
  { passive: false },
);
// Two fingers on a touchscreen: the zoom follows how far apart they are, about the point between.
// One finger scrolls and selects as before. Touch events, not pointer events, so that a pan the
// browser starts cannot cancel the pinch.
let touchPinch: { distance: number; factor: number } | undefined;
const twoFingers = (
  list: TouchList,
): { a: { x: number; y: number }; b: { x: number; y: number } } | undefined => {
  const first = list.item(0);
  const second = list.item(1);
  if (list.length !== 2 || first === null || second === null) return undefined;
  return {
    a: { x: first.clientX, y: first.clientY },
    b: { x: second.clientX, y: second.clientY },
  };
};
element('desk').addEventListener(
  'touchstart',
  (event) => {
    const fingers = twoFingers(event.touches);
    if (fingers === undefined) return;
    event.preventDefault();
    touchPinch = { distance: distance(fingers.a, fingers.b), factor: zoom.factor() };
  },
  { passive: false },
);
element('desk').addEventListener(
  'touchmove',
  (event) => {
    const fingers = twoFingers(event.touches);
    if (touchPinch === undefined || fingers === undefined || touchPinch.distance <= 0) return;
    event.preventDefault();
    const wanted = (touchPinch.factor * distance(fingers.a, fingers.b)) / touchPinch.distance;
    const at = { x: (fingers.a.x + fingers.b.x) / 2, y: (fingers.a.y + fingers.b.y) / 2 };
    pinchAt = at;
    zoomAbout(at.x, at.y, () => {
      zoom.follow(wanted);
    });
  },
  { passive: false },
);
const touchEnds = (event: TouchEvent): void => {
  if (touchPinch === undefined || event.touches.length >= 2) return;
  touchPinch = undefined;
  settlePinch();
};
element('desk').addEventListener('touchend', touchEnds);
element('desk').addEventListener('touchcancel', touchEnds);
const reviewTab = createReviewTab({
  panel: reviewPanel,
  round: reviewRound.element,
  documents: reviewDocuments.element,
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

const authorComments = createAuthorComments({
  markers: element('author-comments'),
  card: element('author-comment'),
  page: element('page'),
  text: element('editor'),
  editor: () => editor,
  editable: () => ready && !metadataPending,
  zoom: () => zoom.factor(),
  saveKey: mac ? 'Cmd+Enter' : 'Ctrl+Enter',
  hasReviewMarkers: () => !element('markers').hidden,
  keepShown: (shown) => {
    send({ type: 'show-author-comments', shown });
  },
  say: (text) => {
    say(text);
  },
  flush: () => {
    outgoing.flush();
  },
});

/** The bar and the ticks of the tutorial (ADR 0222), which are there for its documents only. */
const tutorial = createTutorialBar({
  bar: element('tutorial'),
  page: element('page'),
  ticks: element('ticks'),
  heard: (text) => {
    element('heard').textContent = text;
  },
  editor: () => editor,
  zoom: () => zoom.factor(),
  goTo: (block) => {
    if (editor !== undefined) revealBlock(editor, editor.editorBlock(block), element('top'));
  },
  undo: () => {
    outgoing.flush();
    send({ type: 'history', step: 'undo' });
  },
  act: (action) => {
    outgoing.flush();
    send({ type: 'tutorial-action', action });
  },
});

const reasonOf = (diagnostic: Diagnostic): Reason => ({
  message: `${diagnostic.message}${diagnostic.path === undefined ? '' : ` [${diagnostic.path}]`}`,
  ...(diagnostic.line !== undefined ? { line: diagnostic.line } : {}),
});

function showChanges(): void {
  changes.show(editor?.changedBlocks().length ?? 0, removedFromOutside);
}

function refuse(title: string, reasons: readonly Reason[], canFormat: boolean): void {
  element('startup-status').textContent = '';
  outgoing.cancel();
  metadataPending = false;
  queuedFields.clear();
  ready = false;
  editor?.destroy();
  editor = undefined;
  tutorial.start();
  pathBar.refresh();
  showThreads();
  authorComments.close();
  authorComments.layout();
  references.close();
  hintMenu.close();
  figures.close();
  diagramSource.close(false);
  figureImages.clearPreviews();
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

/** What an edit does once its text is worked out: it goes to the host, and to the pages. */
function onChange(result: ReturnType<StanzaEditor['getDocument']>): void {
  if (result.document === undefined) {
    say(`The content cannot be saved: ${result.diagnostics.map((d) => d.message).join(' ')}`);
    return;
  }
  if (!outgoing.change(serializeDocument(result.document))) return;
  tutorial.refresh();
  pages.update({ document: result.document });
  // A hint can move typed title matter into the properties (ADR 0143): the tab shows them.
  if (result.document.meta !== shownMeta) {
    shownMeta = result.document.meta;
    refreshProperties();
    metadata.update({ meta: shownMeta }, true);
  }
  updateRowKeys(result.document);
}

/** What the references that show a property can show (ADR 0178), once the project is read. */
let properties: DocumentProperties | undefined;

/** Works out again what the references show, after the project or the metadata changed. */
function refreshProperties(): void {
  const meta = editor?.getDocument().document?.meta;
  const { dataSets } = project;
  if (editor === undefined || meta === undefined || dataSets === undefined) return;
  properties = documentProperties({
    meta,
    defaults: projectDefaults,
    fields: new Map(
      [...(projectFields ?? [])].map(([name, field]) => [name, field.label ?? defaultLabel(name)]),
    ),
    others: otherDocuments,
    sets: dataSets,
    ...(shownStylesheet?.values !== undefined ? { formats: shownStylesheet.values } : {}),
  });
  editor.setProperties(properties.read);
}

/** The metadata the Properties tab was last told of from the editor's content. */
let shownMeta: DocumentMeta | undefined;

/**
 * What the hints of title matter need (ADR 0143): whether the document's page template shows the
 * title, whether it suppresses the check of a template without one, and the properties a typed
 * label can name: the built-in ones and the project's fields, by label and by name.
 */
function titleHintContext(meta: DocumentMeta): Omit<TitleHintContext, 'title'> | undefined {
  if (shownStylesheet === undefined) return undefined;
  const template = templateOf(shownStylesheet, applyDefaults({ defaults: projectDefaults }, meta));
  const properties = new Map<string, TitleProperty>();
  for (const [name, declaration] of projectFields ?? []) {
    const property = { key: `field:${name}`, list: declaration.type === 'list' };
    properties.set(name.toLowerCase(), property);
    if (declaration.label !== undefined) properties.set(declaration.label.toLowerCase(), property);
  }
  return {
    showsTitle: hasTitleMatter(template),
    quiet: template.suppress?.has('no-title-matter') === true,
    properties,
  };
}

/** The keys of the rows of the document's tables, which typed text can name (ADR 0135). */
let rowKeys: ReadonlyMap<string, string> = new Map();

function updateRowKeys(document: Document): void {
  const keys = rowKeysOf(document, project.recordTypes);
  if (sameRowKeys(keys, rowKeys)) return;
  rowKeys = keys;
  editor?.setRowKeys(keys);
}

function start(message: Extract<HostMessage, { type: 'init' }>): void {
  timing.restart();
  step('until the document arrived');
  if (message.dataSets !== undefined) project.dataSets = message.dataSets;
  foldedKinds = message.foldedSections ?? [];
  project.recordTypes = message.recordTypes ?? [];
  project.setViews(message.records ?? []);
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
  project.setDocumentType(parsed.document.meta.type);
  const records = project.current();
  // The views are drawn while the editor is made, with the formats of values of this stylesheet.
  shownStylesheet = sheet.stylesheet;
  unlocked.clear();
  const drawView = viewsDrawn();
  const terms = project.terms();
  diagramSource.close(false);
  figureImages.clearPreviews();
  editor?.destroy();
  element('editor').replaceChildren();
  usedIds = new Set(message.usedIds);
  otherDocuments = asOtherHeadings(message.otherHeadings);
  removedFromOutside = 0;
  outgoing.text = serializeDocument(parsed.document);
  metadataPending = false;
  queuedFields.clear();
  metadata.complete({ ok: true, meta: parsed.document.meta });
  metadata.update({
    defaults: message.defaults,
    fields: (projectFields = fieldMap(message.fields)),
    templates: templateNames(sheet.stylesheet),
  });
  say('');
  refused.hidden = true;
  editing.hidden = false;
  step('properties');
  rowKeys = rowKeysOf(parsed.document, project.recordTypes);
  sendStyles(sheet.stylesheet);
  projectDefaults = message.defaults;
  editor = createStanzaEditor({
    element: element('editor'),
    stylesheet: sheet.stylesheet,
    titleMatter: titleHintContext,
    document: parsed.document,
    ...(message.linkSchemes !== undefined ? { linkSchemes: message.linkSchemes } : {}),
    // The text of an edit is worked out after the screen is drawn (item 242).
    onEdited: () => {
      documentChanges += 1;
      outgoing.later(() => {
        if (editor !== undefined) onChange(editor.getDocument());
      });
      // The Hints tab looks again a moment after the document changed (ADR 0152).
      hintsTab.schedule();
    },
    // The typed characters of a shortcut are an edit of their own, which Undo leaves (ADR 0128).
    onShortcutTyped: () => {
      outgoing.flush();
    },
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
    showKeys: message.showKeys === true,
    onRowMove: (answer) => {
      // Where a row is now is for a screen reader alone (ADR 0185).
      element('heard').textContent = answer.kind === 'heard' ? answer.text : '';
      if (answer.kind === 'told') tell(answer.text);
      if (answer.kind === 'view') {
        offer(answer.text, 'Show Sort', 'Show the sort of the view in the Properties tab', () => {
          showInProperties('.inspector-view-sort :is(select, button)');
        });
      }
    },
    onColumnMenu: (request) => {
      columnMenu.open(request);
    },
    onPropertyMenu: (request) => {
      propertyMenu.open(request);
    },
    onNewProperty: (request) => {
      const made = newPropertyOf(project.recordTypes, request);
      if ('refused' in made) return made;
      if (made.recordTypes !== undefined && editor !== undefined) {
        // What was typed before is an edit of its own, and so is the line, for Undo.
        outgoing.flush();
        // The page has the property at once, so that the author can go on in its value.
        project.recordTypes = made.recordTypes;
        editor.setRecordTypes(project.recordTypes);
        editor.setRecords(project.current());
        const { recordType, label, place } = request;
        send({
          type: 'add-record-field',
          recordType,
          name: made.field,
          label,
          guess: 'text',
          at: place,
        });
        queueMicrotask(() => {
          outgoing.flush();
        });
      }
      return { field: made.field };
    },
    // + Column under a table of data adds a property, which the host writes (ADR 0160, ADR 0166).
    onAddTableColumn: ({ table, column }) => {
      outgoing.flush();
      send({ type: 'add-table-column', table, column });
      return true;
    },
    onHintOpen: (hint) => {
      hintMenu.open(hint);
    },
    onHintReached: (hint) => {
      say(reachedText(hint, mac));
    },
    usedIds: () => usedIds,
    figureImages: figureImages.shown(),
    ...(drawView !== undefined ? { drawView } : {}),
    ...(terms !== undefined ? { terms } : {}),
    recordTypes: project.recordTypes,
    records,
    rowKeys,
    viewControls: (view) => {
      const byHand = viewByHand(view, handViews);
      const { above, below = [] } = unlocked.controls(view);
      return {
        ...(above !== undefined ? { above } : {}),
        below: byHand === undefined ? below : [...below, byHand],
      };
    },
    onViewTyping: (id) => {
      unlocked.typedOn(id);
    },
    onOpenRecord: (source) => {
      send({ type: 'open-record', ...source });
    },
    onNumberSuggestions: (suggestions) => {
      numbers.show(suggestions);
    },
    onNoteSuggestions: (suggestions) => {
      noteKinds.show(suggestions);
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
      authorComments.schedule();
      tutorial.schedule();
      showChanges();
    },
    ...(nonce !== undefined ? { styleNonce: nonce } : {}),
  });
  // The sections that were collapsed when the document was last open (ADR 0125).
  if (kept.sections.length > 0) editor.setCollapsedSections(kept.sections);
  hintMenu.start(message.dismissedHints ?? []);
  if (message.newHints !== undefined) {
    hintsTab.news(message.newHints.version, message.newHints.kinds);
  }
  refreshProperties();
  step('editor');
  pages.update({
    stylesheet: sheet.stylesheet,
    defaults: message.defaults,
    document: parsed.document,
  });
  step('pages');
  tutorial.start();
  editor.setDiagnostics(inline);
  showThreads();
  authorComments.setShown(message.hideAuthorComments !== true);
  toolbar.refresh();
  pathBar.refresh();
  objectTab.refresh();
  problemsTab.refresh();
  hintsTab.refresh();
  inspector.layout();
  step('toolbar and panels');
  timing.paint('visible');
  projectReady(message.projectReady);
}

/** Says which pictures from the host failed the check and were left out; the rest are shown. */
function reportDropped(dropped: readonly DroppedImage[] | undefined): void {
  if (dropped === undefined || dropped.length === 0) return;
  const text = droppedImagesText(dropped);
  console.warn(`Stanza: ${text}`);
  say(text);
}

/** A text from the host with the typing that it does not have yet, when both can be kept. */
function withUnsent(text: string): Document | undefined {
  const unsent = outgoing.unsent;
  if (unsent === undefined) return undefined;
  const merged = mergedText(unsent.base, unsent.text, text);
  if (merged === undefined) return undefined;
  const parsed = parseDocument(merged);
  return parsed.diagnostics.length > 0 ? undefined : parsed.document;
}

/** A new text of the document from outside: undone, redone, or changed by another editor or tool. */
function externalText(message: Extract<HostMessage, { type: 'external-text' }>): void {
  if (editor === undefined) return;
  const parsed = parseDocument(message.text);
  if (parsed.diagnostics.length > 0) {
    refuse('This file cannot be edited visually', parsed.diagnostics.map(reasonOf), false);
    return;
  }
  // What was typed and not sent yet stays, unless the text that came in changed the same lines (B-509).
  const document = withUnsent(message.text) ?? parsed.document;
  const typing = document !== parsed.document;
  outgoing.cancel();
  const change = editor.setDocument(document, {
    // A change made in an unlocked view leaves the author there (ADR 0191), as one that comes
    // while they type does, and the rows of the views that a save writes (ADR 0202).
    cursor: typing || message.cursor === 'stay' || unlocked.hasFocus() ? 'stay' : 'at-change',
    markChanges: message.mark !== false,
  });
  removedFromOutside += change.removed;
  showChanges();
  showThreads();
  authorComments.replaced();
  outgoing.text = serializeDocument(parsed.document);
  if (typing) outgoing.change(serializeDocument(document));
  pages.update({ document });
  tutorial.refresh();
  metadata.update({ meta: document.meta }, true);
  refreshProperties();
  if (project.setDocumentType(document.meta.type)) refreshRecords();
  if (settingUp) say('');
  settingUp = false;
  writeAskedProperty();
  // Text from outside, as VS Code's Undo of Apply all, can bring hints back (B-445).
  hintsTab.refresh();
}

/** The answer of the host to a properties edit: the document as it now is, or why not. */
function metadataResult(message: Extract<HostMessage, { type: 'metadata-result' }>): void {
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
    refreshProperties();
    if (project.setDocumentType(parsed.document.meta.type)) refreshRecords();
    pathBar.refresh();
    outgoing.text = message.text;
    pages.update({ document: parsed.document });
    // A field on the page leaves a draft of the Properties tab as it is.
    if (metadataFrom === 'fields') metadata.update({ meta: parsed.document.meta }, true);
    else metadata.complete({ ok: true, meta: parsed.document.meta });
  } else if (metadataFrom === 'fields') say(message.message);
  else metadata.complete({ ok: false, message: message.message });
  setReady(ready);
  writeFields();
}

/** Tells the host the styles of the stylesheet, for Apply Style… and Apply Character Style… (ADR 0168). */
function sendStyles(stylesheet: Stylesheet): void {
  const list = (styles: ReadonlyMap<string, { readonly label?: string }>) =>
    [...styles].map(([name, style]) => ({ name, label: style.label ?? name }));
  send({
    type: 'styles-shown',
    styles: {
      paragraph: list(stylesheet.paragraphStyles),
      character: list(stylesheet.characterStyles),
    },
  });
}

/**
 * Applies a style by name to the selection, as the commands ask (ADR 0168): a paragraph style as
 * the block list does, a character style as the Character style menu does, with the same answer.
 */
function applyStyle(family: 'paragraph' | 'character', style: string): void {
  if (editor === undefined) return;
  const command: EditorCommand =
    family === 'character'
      ? { type: 'toggle-character-style', style: style as StyleName }
      : { type: 'set-style', style: style as StyleName };
  answered(command, editor.run(command));
  editor.focus();
}

/** A new stylesheet: the editor, the sheet and the panels take it, unless it has errors. */
function stylesheetChanged(message: Extract<HostMessage, { type: 'stylesheet' }>): void {
  const sheet = parseStylesheet(message.text);
  const errors = sheet.diagnostics.filter((d) => d.severity === 'error');
  if (errors.length > 0) {
    say(`The stylesheet has errors: ${errors.map((d) => d.message).join(' ')}`);
    return;
  }
  // The views are drawn again with its formats of values as the editor takes it.
  const before = shownStylesheet;
  shownStylesheet = sheet.stylesheet;
  const problems = editor?.setStylesheet(sheet.stylesheet) ?? [];
  say(problems.map((d) => d.message).join(' '));
  if (editor === undefined || problems.some((d) => d.severity === 'error')) {
    shownStylesheet = before;
  } else {
    refreshProperties();
    sendStyles(sheet.stylesheet);
    pages.update({ stylesheet: sheet.stylesheet });
    tutorial.refresh();
    objectTab.refresh();
    problemsTab.refresh();
    metadata.update({ templates: templateNames(sheet.stylesheet) });
  }
}

/** Times actions in the editor for the host (ADR 0101); nothing is sent from then on. */
function measureActionsAsked(message: Extract<HostMessage, { type: 'measure-actions' }>): void {
  const content = element('editor').querySelector<HTMLElement>('.ProseMirror');
  if (editor === undefined || content === null || !ready || outgoing.measuring) {
    // Nothing can be measured now; an answer with no runs keeps the host from waiting for one.
    send({
      type: 'action-timings',
      timings: { type: [], enter: [], style: [], strong: [] },
      applied: { type: 0, enter: 0, style: 0, strong: 0 },
    });
    return;
  }
  outgoing.measuring = true;
  void measureActions(editor, content, message.runs, () => documentChanges).then((result) => {
    send({ type: 'action-timings', ...result });
  });
}

/** An image picked for a figure (ADR 0102): shown at once, then inserted or put in place. */
function figureImagePicked(message: Extract<HostMessage, { type: 'figure-image' }>): void {
  // The picture is shown at once; the host sends it again once the project is checked.
  figureImages.add(message.src, message.url);
  if (message.purpose === 'insert') figures.open(message.src);
  else if (editor !== undefined) {
    const command = { type: 'set-figure', src: message.src } as const;
    answered(command, editor.run(command));
    editor.focus();
  }
}

function handle(message: HostMessage): void {
  switch (message.type) {
    case 'data-sets':
      project.dataSets = message.sets;
      editor?.setViewDrawer(viewsDrawn());
      editor?.setTerms(project.terms());
      // The keys in reference fields link to the records as they now are (ADR 0142).
      editor?.setRecords(project.current());
      refreshProperties();
      objectTab.refresh();
      return;
    case 'record-types':
      project.recordTypes = message.types;
      editor?.setRecordTypes(project.recordTypes);
      editor?.setRecords(project.current());
      writeAskedProperty();
      if (editor !== undefined) {
        const now = editor.getDocument().document;
        if (now !== undefined) updateRowKeys(now);
      }
      objectTab.refresh();
      toolbar.refresh();
      return;
    case 'records':
      project.setViews(message.records);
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
      otherDocuments = asOtherHeadings(message.otherHeadings);
      if (message.dataSets !== undefined) {
        project.dataSets = message.dataSets;
        editor?.setViewDrawer(viewsDrawn());
        editor?.setTerms(project.terms());
        editor?.setRecords(project.current());
      }
      refreshProperties();
      projectReady(true);
      toolbar.refresh();
      return;
    case 'external-text':
      externalText(message);
      return;
    case 'metadata-fields':
      metadata.update({ fields: (projectFields = fieldMap(message.fields)) });
      refreshProperties();
      return;
    case 'metadata-result':
      metadataResult(message);
      return;
    case 'stylesheet':
      stylesheetChanged(message);
      return;
    case 'images':
      pages.update({ images: new Map(Object.entries(message.images)) });
      reportDropped(message.dropped);
      return;
    case 'figure-images': {
      reportDropped(message.dropped);
      const open = diagramSource.editing();
      figureImages.setStored(
        new Map(Object.entries(message.images)),
        open === undefined ? undefined : diagramImageKey(open),
      );
      return;
    }
    case 'defaults':
      projectDefaults = message.defaults;
      pages.update({ defaults: message.defaults });
      metadata.update({ defaults: message.defaults });
      refreshProperties();
      return;
    case 'used-ids':
      usedIds = new Set(message.ids);
      return;
    case 'other-headings':
      otherDocuments = asOtherHeadings(message.documents);
      refreshProperties();
      return;
    case 'build-values':
      pages.update({ build: message.values });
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
    case 'paste-text':
      pasteText(message.text);
      return;
    case 'define-term':
      defineTerm();
      return;
    case 'edit-styles':
      editStylesAtCursor();
      return;
    case 'zoom':
      zoom.set(message.request);
      return;
    case 'apply-style':
      applyStyle(message.family, message.style);
      return;
    case 'show-properties':
      showProperties();
      return;
    case 'sections':
      editor?.sections(message.action);
      // ADR 0125: find does not search collapsed text, and Expand All says so.
      if (message.action === 'collapse-all') {
        say(`${NOT_SEARCHED} Expand All Sections (Ctrl+K Ctrl+J) shows them.`);
      }
      return;
    case 'measure-actions':
      measureActionsAsked(message);
      return;
    case 'navigation-finished':
      navigation.finish();
      return;
    case 'record-form-plan':
      recordFormPlan = message.plan;
      objectTab.refresh();
      return;
    case 'record-value-changed':
      unlocked.answered(message.request, message.result);
      return;
    case 'data-places':
      unlocked.found(message);
      return;
    case 'toggle-view-lock': {
      const level = editor?.getSelectionPath().find((each) => each.kind === 'view');
      if (!unlocked.toggle(level?.id)) say('Select a table that is drawn from data to unlock it.');
      return;
    }
    case 'add-author-comment':
      authorComments.add();
      return;
    case 'toggle-author-comments':
      authorComments.toggle();
      return;
    case 'term-added':
      termAdded(message.term, message.href);
      return;
    case 'figure-image':
      figureImagePicked(message);
      return;
    case 'diagnostics':
      ({ diagnostics: inline, fixes } = inlineDiagnostics(message.diagnostics));
      editor?.setDiagnostics(inline);
      problemsTab.refresh();
      diagrams.drawStale(inline);
      return;
    case 'review-threads':
      reviewTab.setThreads(message.threads);
      tutorial.review({ threads: message.threads });
      reviewRound.setReviewed(message.threads.length > 0);
      authorComments.schedule();
      return;
    case 'thread-status-done':
      reviewTab.done(message.key);
      return;
    case 'review-round':
      reviewRound.show(message.status, message);
      reviewDocuments.setAvailable(message.folder !== undefined);
      tutorial.review({ round: message.status });
      return;
    case 'tutorial':
      tutorial.wordFile(message.wordFile);
      return;
    case 'review-documents':
      reviewDocuments.show(message);
      return;
    case 'review-done':
      reviewRound.done();
      reviewDocuments.done();
      return;
    case 'declared':
      declared(message.ok, message.message);
      return;
    case 'refused':
      refuse(message.title, message.reasons, message.canFormat);
      return;
  }
}

/** Pastes text as it is (B-543): in the text of the document, or in the field with the focus. */
function pasteText(text: string): void {
  const inText = document.activeElement?.classList.contains('ProseMirror') === true;
  if (inText && !unlocked.hasFocus()) editor?.pasteText(text);
  // The one way to insert text that the undo of the field knows.
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  else document.execCommand('insertText', false, text);
}

/** Opens the style editor at the style of the block at the cursor (ADR 0107). */
function editStylesAtCursor(): void {
  send(editStylesMessage(editor));
}

window.addEventListener('message', (event: MessageEvent<unknown>) => {
  const message = parseHostMessage(event.data);
  if (message !== undefined) handle(message);
});

// A webview that is hidden or closed may not get to run a timer, so what waits is sent at once.
window.addEventListener('pagehide', () => {
  outgoing.flush();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) outgoing.flush();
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
      // What was just typed is a step of its own, which the host must have before it undoes one
      // (B-509). So the key does not go to VS Code, and the host undoes after the edit it is sent.
      const inText = event.target instanceof Element && element('editor').contains(event.target);
      // The file has no empty caption, so the host has nothing to undo for one (B-542).
      const undo = key === 'z' && !event.shiftKey;
      if (undo && ready && inText && !unlocked.hasFocus() && editor?.takeBackCaption() === true) {
        event.stopPropagation();
        return;
      }
      if (ready && inText && !unlocked.hasFocus() && outgoing.unsent !== undefined) {
        event.stopPropagation();
        outgoing.flush();
        send({ type: 'history', step: undo ? 'undo' : 'redo' });
      }
    }
  },
  true,
);

keepFocus(window);
timing.scriptRan();
send({ type: 'ready' });
