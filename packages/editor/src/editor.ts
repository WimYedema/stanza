import { LEAD_INS_META, LeadIns } from './lead-ins.js';
import { COLUMN_ALIGNMENT_META, ColumnAlignment } from './column-align.js';
import { ColumnFill } from './column-fill.js';
import { GROUP_REST_CLASS, MarkedRows } from './marked-rows.js';
import { Notes, acceptNoteSuggestion, noteAt, type NoteAt, type NoteSuggestions } from './notes.js';
import { ColumnMenu, type ColumnMenuRequest } from './column-menu.js';
import {
  MoveRows,
  ROW_AT_CURSOR_CLASS,
  ROW_GRIP_CLASS,
  ROW_LANDING_CLASS,
  type RowMoveAnswer,
} from './move-rows.js';
import { OWN_KEY_CLASS, OwnKeys, ROW_KEY_CLASS, keysShown, setShowKeys } from './own-keys.js';
import { Editor, Extension, getMarkAttributes, type Extensions } from '@tiptap/core';
import { NodeSelection, Plugin, TextSelection } from '@tiptap/pm/state';
import type { Node as EditorNode } from '@tiptap/pm/model';
import {
  applyMetaPatch,
  nodeIdFromRandomBytes,
  withBuiltInStyles,
  type Diagnostic,
  type Document,
  type DocumentMeta,
  type Stylesheet,
  type LinkSchemes,
  type RecordSource,
  type RecordType,
  type TitleHintContext,
} from '@stanza/core';
import {
  FORM_LABEL_CLASS,
  RECORD_FIELDS_CLASS,
  RECORD_LABEL_CLASS,
  SCOPE_CLASS,
  compileStylesheetToCss,
  FILL_CELL_CLASS,
} from '@stanza/css';
import {
  Annotations,
  DIAGNOSTIC_CLASS,
  HEADING_NUMBER_CLASS,
  REFRESH_ANNOTATIONS,
  annotationsKey,
  diagnosticPlaces,
  diagnosticsAt,
  type DiagnosticPlace,
} from './annotations.js';
import {
  COLLAPSED_CLASS,
  SECTION_CONTROL_CLASS,
  SECTION_COUNT_CLASS,
  Sections,
  collapsedSections,
  sectionsAfter,
  withCollapsed,
  type SectionAction,
} from './sections.js';
import { BlockIds, type IdSource } from './block-ids.js';
import {
  CHANGED_CLASS,
  ChangeMarks,
  blockStarts,
  diffBlocks,
  markBlocks,
  markedBlocks,
} from './change-marks.js';
import { checkCommand, runCommand, type CommandResult, type EditorCommand } from './commands.js';
import { columnPlace, type ColumnPlace } from './commands/tables.js';
import {
  OFFER_SIZE,
  TableEnter,
  TABLE_OFFER_CLASS,
  type TableColumnRequest,
} from './table-enter.js';
import { editorContext, type EditorContext } from './context.js';
import {
  ContextClasses,
  NEW_PAGE_CSS,
  REFRESH_CLASSES,
  contextClassesKey,
} from './context-classes.js';
import {
  authorComments,
  findComment,
  newCommentPlace,
  writeComment,
  type AuthorComment,
  type AuthorCommentBox,
  type CommentPlace,
} from './author-comments.js';
import {
  documentAttributes,
  fromEditorContent,
  toEditorContent,
  type FromEditorResult,
} from './convert.js';
import {
  CAPTION_NUMBER_CLASS,
  CAPTION_PLACEHOLDER_CLASS,
  CaptionNumbers,
  captionPositions,
  type CaptionPositions,
  editorIndex,
  takeBackCaption,
} from './captions.js';
import {
  SELECTION_PATH_CSS,
  SelectionPath,
  choosePathLevel,
  sectionsBeside,
  type SectionBeside,
  previewPathLevel,
  referencesTo,
  selectionPath,
  type PathLevel,
  type ReferencePlace,
} from './selection-path.js';
import {
  FORM_ACTIVE_CLASS,
  FORM_CHOSEN_CLASS,
  FORM_CLASS,
  FORM_CONTROL_CLASS,
  FORM_INVALID_CLASS,
  FORM_REQUIRED_CLASS,
  Forms,
  RECORD_TYPES_META,
} from './forms.js';
import {
  RECORDS_META,
  RECORD_FIELDS_META,
  RECORD_NEW_LINE_CLASS,
  RecordSections,
  recordViewAt,
  fillField,
  recordViews,
  type EditorRecords,
  type RecordView,
} from './record-sections.js';
import {
  NewProperty,
  PROPERTY_NAME_CLASS,
  PROPERTY_PROBLEM_CLASS,
  RECORD_OFFER_CLASS,
  newPropertyLine,
  type NewPropertyAnswer,
  type NewPropertyOptions,
  type NewPropertyRequest,
  type PropertyMenuRequest,
} from './new-property.js';
import {
  PROPERTY_REF_CSS,
  PropertyRefView,
  referenceAt,
  type PropertyReader,
  type ReferenceAt,
} from './property-refs.js';
import { recordPartAt, type RecordList } from './records-source.js';
import { FIGURE_CSS, FigureView, type DiagramPanel } from './figure-view.js';
import { NUMBER_REF_CSS, NumberRefView } from './number-ref-view.js';
import {
  NumberSuggestionsPlugin,
  acceptNumberSuggestion,
  type NumberSuggestions,
} from './number-suggestions.js';
import { DRAWN_CLASS, DRAWN_WASH } from './drawn.js';
import { AFTER_NUMBER_CLASS, NUMBER_FIELDS_META, NumberFields } from './number-fields.js';
import { GapCursor } from './gap-cursor.js';
import { StanzaKeys } from './keys.js';
import { BREAK_CSS, Breaks } from './breaks.js';
import type { Notice } from './notice.js';
import { StanzaPaste, pasteLines } from './paste.js';
import {
  AT_COLUMN_BORDER_CLASS,
  COLUMN_BORDER_CLASS,
  ColumnWidthsView,
  columnWidthsAt,
  type ColumnWidths,
} from './column-widths.js';
import { TableShape } from './table-shape.js';
import { ReferenceTrigger } from './reference-trigger.js';
import { TypingShortcuts } from './typing-shortcuts.js';
import {
  HINT_ACTIVE_CLASS,
  HINT_CLASS,
  HINT_RUN_CLASS,
  HINT_TEXT_CLASS,
  Hints,
  blockHints,
  dismissHint,
  documentHints,
  type DocumentHint,
  hintAtCursor,
  keptDismissals,
  refreshHints,
  setDismissedHints,
  shownHints,
  useHint,
  type EditorHint,
  type HintsOptions,
} from './hints.js';
import {
  StanzaBlockView,
  STANZA_BLOCK_EMPTY_CLASS,
  drawnSource,
  VIEW_LOCK_CLASS,
  VIEW_PROBLEM_CLASS,
  VIEW_RECORD_CLASS,
  VIEW_SAVE_CLASS,
  ViewTyping,
  type ViewControls,
  type ViewDrawer,
} from './stanza-block-view.js';
import { termTitles, type EditorTerm } from './glossary.js';
import type { LinkTitles } from './schema.js';
import {
  changeEnd,
  editorPosition,
  moveTo,
  moveToRow,
  moveToPosition,
  moveWithText,
  type EditorPosition,
} from './position.js';
import { STANZA_BLOCK_CLASS, schemaExtensions } from './schema.js';
import {
  ReviewHighlights,
  anchorPosition,
  highlightThreads,
  highlightedThreads,
  placeThread,
  reattachPlace,
  selectThread,
  threadAtSelection,
  type Placement,
  type ReattachPlace,
  type ThreadPlace,
} from './review-threads.js';

/** Where a review thread is in the text of the editor. */
export interface PlacedThread {
  readonly key: string;
  readonly placement: Placement;
}

/** Where the text of a thread is on the screen now, in the coordinates of the window. */
export interface ThreadBox {
  readonly key: string;
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
}

/**
 * What the editor needs beyond the generated stylesheet: the look of its own parts, which are not
 * part of the document.
 */
export const EDITOR_CHROME_CSS = `.${SCOPE_CLASS} {
  outline: none;
  box-sizing: border-box;
}

.${SCOPE_CLASS} li > p:not([class]) {
  margin: 0;
}

.${SCOPE_CLASS} .${STANZA_BLOCK_CLASS} {
  margin: 6pt 0;
  padding: 4pt 8pt;
  color: #555555;
  font: 10pt sans-serif;
  user-select: none;
}

/* Drawn content (ADR 0115): one wash, which goes when it is clicked, to show it as printed. */
.${SCOPE_CLASS} .${DRAWN_CLASS}:not(td):not(th):not(.ProseMirror-selectednode) {
  background-color: ${DRAWN_WASH};
}

.${SCOPE_CLASS} span.${DRAWN_CLASS} {
  border-radius: 2px;
  cursor: default;
}

/* The decimals, padding and unit after a number (ADR 0188) stay on its line. */
.${SCOPE_CLASS} .${AFTER_NUMBER_CLASS} {
  white-space: pre;
  cursor: default;
}

.${SCOPE_CLASS} .${STANZA_BLOCK_EMPTY_CLASS} {
  color: #888888;
  font: italic 10pt sans-serif;
}

.${SCOPE_CLASS} .${STANZA_BLOCK_CLASS} table {
  width: 100%;
  border-collapse: collapse;
  color: initial;
}

.${SCOPE_CLASS} .${VIEW_RECORD_CLASS}:hover {
  outline: 1px solid #0066b8;
}

.${SCOPE_CLASS} .${VIEW_PROBLEM_CLASS} {
  margin-top: 4pt;
  color: #a1260d;
  font: 10pt sans-serif;
}

.${SCOPE_CLASS} .${FORM_LABEL_CLASS} {
  cursor: default;
}

/* A cell to fill in by hand (ADR 0172) is a light area, with no text that could be taken for the
   author's; the stylesheet's CSS gives it its height. */
.${SCOPE_CLASS} td.${FILL_CELL_CLASS} {
  background-color: color-mix(in srgb, currentColor 6%, transparent);
}

/* The cells of a group row that its first cell is drawn over (ADR 0184). */
.${SCOPE_CLASS} td.${GROUP_REST_CLASS} {
  display: none;
}

/* The labels of a form are drawn; the wash goes while the cursor is in the form, and the table
   style shows them as printed. The selector outweighs the header cells of the table style. */
.${SCOPE_CLASS} .${FORM_CLASS}:not(.${FORM_ACTIVE_CLASS}) td.${FORM_LABEL_CLASS}.${DRAWN_CLASS},
.${SCOPE_CLASS} .${FORM_CLASS}:not(.${FORM_ACTIVE_CLASS}) th.${FORM_LABEL_CLASS}.${DRAWN_CLASS} {
  background-color: ${DRAWN_WASH};
}

.${SCOPE_CLASS} .${RECORD_FIELDS_CLASS}:not(.${FORM_ACTIVE_CLASS}) .${RECORD_LABEL_CLASS}.${DRAWN_CLASS} {
  background-color: ${DRAWN_WASH};
}

.${SCOPE_CLASS} .${RECORD_LABEL_CLASS} {
  cursor: default;
  user-select: none;
}

/* The name of a new property (ADR 0204), in the column of the labels and with their look. */
.${SCOPE_CLASS} .${PROPERTY_NAME_CLASS} {
  box-sizing: border-box;
  /* As wide as the column of the labels, which does not grow with the field. */
  width: 0;
  min-width: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  cursor: text;
  user-select: text;
}

.${SCOPE_CLASS} .${RECORD_LABEL_CLASS}:has(> .${PROPERTY_NAME_CLASS}:focus) {
  outline: 1px solid #0060df;
  outline-offset: -1px;
}

.${SCOPE_CLASS} .${PROPERTY_PROBLEM_CLASS} {
  color: #a1260d;
}

.${SCOPE_CLASS} .${PROPERTY_NAME_CLASS}::placeholder {
  color: #767676;
  font-weight: normal;
}

/* The buttons at the edges of a table, a figure, a view (ADR 0199) or the properties of a section
   (ADR 0204): over the page, and placed by
   the editor, so that they take no space. */
.${SCOPE_CLASS} .${TABLE_OFFER_CLASS},
.${SCOPE_CLASS} .${RECORD_OFFER_CLASS} {
  position: absolute;
  left: 0;
  top: 0;
  margin: 0;
  font: 9pt/1.4 sans-serif;
  z-index: 3;
}

.${SCOPE_CLASS} .${TABLE_OFFER_CLASS} button,
.${SCOPE_CLASS} .${RECORD_OFFER_CLASS} button {
  position: absolute;
  box-sizing: border-box;
  font: inherit;
  padding: 1px 6px;
  border: 1px solid #c8c8c8;
  border-radius: 2px;
  background: #ffffff;
  color: #3b3b3b;
  white-space: nowrap;
  cursor: pointer;
}

.${SCOPE_CLASS} .${TABLE_OFFER_CLASS} button:not([data-place='caption']),
.${SCOPE_CLASS} .${RECORD_OFFER_CLASS} button {
  width: ${String(OFFER_SIZE)}px;
  height: ${String(OFFER_SIZE)}px;
  padding: 0;
  border-color: #8a8a8a;
  border-radius: 50%;
  font: 13px/14px sans-serif;
  text-align: center;
}

.${SCOPE_CLASS} .${TABLE_OFFER_CLASS} button:hover,
.${SCOPE_CLASS} .${RECORD_OFFER_CLASS} button:hover {
  border-color: #0060df;
  color: #0060df;
}

.${SCOPE_CLASS} .${FORM_CHOSEN_CLASS} > p {
  display: none;
}

/* Stanza's own key is no part of the document (ADR 0145); Show keys draws it in the margin. */
.${SCOPE_CLASS} .${OWN_KEY_CLASS} {
  display: none;
}

.${SCOPE_CLASS} .${ROW_KEY_CLASS} {
  position: absolute;
  transform: translateX(calc(-100% - 14px));
  font: 8pt ui-monospace, monospace;
  color: #8a8a8a;
  white-space: nowrap;
  user-select: none;
  pointer-events: none;
}

/* The handle of a row (ADR 0185): on its left edge, shown for the row under the pointer and the row
   with the cursor. */
.${SCOPE_CLASS} :is(td, th):has(> .${ROW_GRIP_CLASS}) {
  position: relative;
}

.${SCOPE_CLASS} .${ROW_GRIP_CLASS} {
  position: absolute;
  left: 0;
  top: 50%;
  transform: translate(-75%, -50%);
  width: 12px;
  height: 18px;
  border-radius: 3px;
  background: #ffffff;
  box-shadow: 0 0 0 1px #b8b8b8;
  color: #5a5a5a;
  font: 12px/18px sans-serif;
  text-align: center;
  text-indent: 0;
  cursor: grab;
  opacity: 0;
  touch-action: none;
  user-select: none;
  z-index: 2;
}

.${SCOPE_CLASS} .${ROW_GRIP_CLASS}::before {
  content: '\\283F';
}

.${SCOPE_CLASS} tr:hover > * > .${ROW_GRIP_CLASS},
.${SCOPE_CLASS} .${ROW_AT_CURSOR_CLASS} > * > .${ROW_GRIP_CLASS} {
  opacity: 1;
}

.${SCOPE_CLASS}.stanza-moving-row {
  cursor: grabbing;
}

.${ROW_LANDING_CLASS} {
  position: fixed;
  height: 3px;
  background: #0060df;
  pointer-events: none;
  z-index: 4;
}

/* The border between two columns, while the pointer is at it or drags it (ADR 0221). */
.${SCOPE_CLASS}.${AT_COLUMN_BORDER_CLASS},
.${SCOPE_CLASS}.${AT_COLUMN_BORDER_CLASS} * {
  cursor: col-resize;
}

.${COLUMN_BORDER_CLASS} {
  position: fixed;
  width: 2px;
  background: #0060df;
  pointer-events: none;
  z-index: 4;
}

.${SCOPE_CLASS} .${FORM_CONTROL_CLASS} {
  font: inherit;
  margin: 0;
}

.${SCOPE_CLASS} .${FORM_REQUIRED_CLASS} {
  box-shadow: inset 3px 0 0 #cca700;
}

.${SCOPE_CLASS} .${FORM_INVALID_CLASS} {
  box-shadow: inset 3px 0 0 #f14c4c;
}

/* What to write in an empty line of properties (ADR 0148), as a placeholder that takes no room. */
.${SCOPE_CLASS} .${RECORD_NEW_LINE_CLASS}::before {
  content: 'name: value';
  float: left;
  height: 0;
  color: #888888;
  pointer-events: none;
}

.${SCOPE_CLASS} .${SECTION_CONTROL_CLASS} {
  position: absolute;
  margin-left: -1.4em;
  width: 1.2em;
  text-align: center;
  color: #888888;
  cursor: pointer;
  opacity: 0;
  user-select: none;
}

.${SCOPE_CLASS} :hover > .${SECTION_CONTROL_CLASS},
.${SCOPE_CLASS} .${SECTION_CONTROL_CLASS}.closed {
  opacity: 1;
}

.${SCOPE_CLASS} .${SECTION_COUNT_CLASS} {
  margin-left: 0.6em;
  color: #888888;
  font-weight: normal;
  font-size: 0.75em;
  user-select: none;
}

/* A block of a collapsed section is hidden whatever its style draws: a break sets display (B-386). */
.${SCOPE_CLASS} .${COLLAPSED_CLASS} {
  display: none !important;
}

.${SCOPE_CLASS} .${HEADING_NUMBER_CLASS} {
  margin-right: 0.6em;
  user-select: none;
}

.${SCOPE_CLASS} .${DIAGNOSTIC_CLASS}-error {
  box-shadow: -8px 0 0 #f14c4c;
}

.${SCOPE_CLASS} .${DIAGNOSTIC_CLASS}-warning {
  box-shadow: -8px 0 0 #cca700;
}

.${SCOPE_CLASS} .${DIAGNOSTIC_CLASS}-info {
  box-shadow: -8px 0 0 #3794ff;
}

/* A hint (ADR 0132): blue, so that it is not taken for a problem; faint until the cursor is in its block. */
.${SCOPE_CLASS} .${HINT_CLASS} {
  position: absolute;
  margin-left: -2.6em;
  padding: 0;
  width: 1.6em;
  border: 0;
  border-radius: 3px;
  background: transparent;
  font: 12px/1.6 sans-serif;
  cursor: pointer;
  opacity: 0.35;
  user-select: none;
}

.${SCOPE_CLASS} .${HINT_CLASS}.${HINT_ACTIVE_CLASS},
.${SCOPE_CLASS} .${HINT_CLASS}:hover {
  opacity: 1;
  background: #dbeafe;
}

.${SCOPE_CLASS} .${HINT_RUN_CLASS} {
  box-shadow: -14px 0 0 -12px #3794ff;
}

/* Typed text that a hint would make a reference (ADR 0135): a faint blue underline. */
.${SCOPE_CLASS} .${HINT_TEXT_CLASS} {
  text-decoration: underline dotted #3794ff;
  text-underline-offset: 3px;
}

.${SCOPE_CLASS} .${CHANGED_CLASS} {
  background-color: #e8f1ff;
}

/* Over the colour that the table style gives the cell, or a selected group row would not show. */
.${SCOPE_CLASS} .selectedCell {
  background-color: #C8DCFF !important;
}

.${SCOPE_CLASS} .ProseMirror-gapcursor {
  display: none;
  pointer-events: none;
  position: absolute;
}

.${SCOPE_CLASS} .ProseMirror-gapcursor::after {
  content: '';
  display: block;
  position: absolute;
  top: -2px;
  width: 20px;
  border-top: 1px solid currentColor;
  animation: stanza-gapcursor-blink 1.1s steps(2, start) infinite;
}

@keyframes stanza-gapcursor-blink {
  to {
    visibility: hidden;
  }
}

.${SCOPE_CLASS}.ProseMirror-focused .ProseMirror-gapcursor {
  display: block;
}
`;

/** The number of a caption is drawn, not typed (ADR 0102). */
const CAPTION_CSS = `.${SCOPE_CLASS} .${CAPTION_NUMBER_CLASS} {
  user-select: none;
}

/* What to type in an empty caption, in the look of the empty fields of the title block. */
.${SCOPE_CLASS} .${CAPTION_PLACEHOLDER_CLASS} {
  opacity: 0.45;
  pointer-events: none;
  user-select: none;
}
`;

export interface StanzaEditorOptions {
  readonly linkSchemes?: LinkSchemes;
  /** The element that the editor is put in. */
  readonly element: HTMLElement;
  /** A stylesheet without errors. */
  readonly stylesheet: Stylesheet;
  readonly document: Document;
  /** Called after every change made in the editor, with what the editor now holds. */
  readonly onChange?: (result: FromEditorResult) => void;
  /**
   * Called after every change made in the editor, before the screen is drawn, without working out
   * what it holds, which takes long in a long document (item 242): a caller can ask
   * `getDocument` later.
   */
  readonly onEdited?: () => void;
  /** Called with things the person editing should hear: a refused key, content dropped on paste. */
  readonly onNotice?: (notice: Notice) => void;
  /** Called after any transaction: a move of the cursor, a change, or a new stylesheet. */
  readonly onContextChange?: () => void;
  /**
   * Called when the characters of a typing shortcut are in the document and are about to be
   * converted (ADR 0128): what `onChange` gave last should go to the host now, as an edit of its
   * own, so that Undo takes back the conversion and leaves the characters.
   */
  readonly onShortcutTyped?: () => void;
  /** A candidate for the ID of a new block. Random by default. */
  readonly newId?: () => string;
  /** The IDs of the other documents of the project, which new IDs must avoid. */
  readonly usedIds?: () => ReadonlySet<string>;
  /** The nonce of a content security policy, written on the style elements that the editor adds. */
  readonly styleNonce?: string;
  /** False for a view that only shows the content, such as a sample of a stylesheet. */
  readonly editable?: boolean;
  /** Called after an `@` was typed where a reference can start, to offer the headings (ADR 0071). */
  readonly onReferenceTrigger?: () => void;
  /** The images of the figures as data URLs, by the `src` of the figure (ADR 0102). */
  readonly figureImages?: ReadonlyMap<string, string>;
  /**
   * Called when typing "Figure " or "Table " offers references to numbered blocks, and again with
   * undefined when nothing is offered any more (item 220). The editor takes the keys.
   */
  readonly onNumberSuggestions?: (suggestions: NumberSuggestions | undefined) => void;
  /** Called when the kinds of note offered for a typed `> ` change (ADR 0157). */
  readonly onNoteSuggestions?: (suggestions: NoteSuggestions | undefined) => void;
  /** Told the IDs of the collapsed headings whenever they change (ADR 0125). */
  readonly onCollapsedSections?: (ids: readonly string[]) => void;
  /** Draws the views of the document from the project's data (ADR 0111). */
  readonly drawView?: ViewDrawer;
  /** Sorts and filters the views on the page by hand (ADR 0195); no controls without it. */
  readonly viewControls?: ViewControls;
  /** Text was typed on a selected view, which changes nothing in the document (ADR 0191). */
  readonly onViewTyping?: (id: string) => void;
  /** The project's terms (ADR 0158), for the glossary and the hover of their uses. */
  readonly terms?: readonly EditorTerm[];
  /** What the references that show a property show (ADR 0178), as the project was last read. */
  readonly properties?: PropertyReader;
  /** Called when a row of a view is opened with Ctrl or Cmd and a click, with its record's source. */
  readonly onOpenRecord?: (source: RecordSource) => void;
  /**
   * Opens the menu of a column of a table without a type (ADR 0145), from the button in its header
   * cell. Without it, header cells have no button.
   */
  readonly onColumnMenu?: (request: ColumnMenuRequest) => void;
  /**
   * Adds a column at the end of a table of data, as a property of its type (ADR 0160, ADR 0166),
   * from the + Column button beside the table; true when it is taken. Without it, or when it gives
   * false, the editor adds the column to the table alone.
   */
  readonly onAddTableColumn?: (request: TableColumnRequest) => boolean;
  /**
   * Makes a property of a record type, from the name typed in the row of a new property (ADR 0204),
   * and gives its field, which the editor's records have from then on. Without it, no new property
   * is offered.
   */
  readonly onNewProperty?: (request: NewPropertyRequest) => NewPropertyAnswer;
  /** Opens the list of what the + at the properties of a section adds (ADR 0204). */
  readonly onPropertyMenu?: (request: PropertyMenuRequest) => void;
  /** Told what came of moving a row by its keys or its handle, to say it (ADR 0185). */
  readonly onRowMove?: (answer: RowMoveAnswer) => void;
  /**
   * Whether the keys of Stanza's own, which tables of data do not show, are drawn in the margin
   * beside their rows (ADR 0145); kept per person.
   */
  readonly showKeys?: boolean;
  /** The record types of the project, for its forms (ADR 0113). */
  readonly recordTypes?: readonly RecordType[];
  /** What finds the records in the sections of the document (ADR 0118, ADR 0176). */
  readonly records?: EditorRecords;
  /** Called to open the menu of a hint, from its button or with Ctrl+. (ADR 0132). */
  readonly onHintOpen?: (hint: EditorHint) => void;
  /** Called the first time the cursor comes to a block with a hint, for the live region. */
  readonly onHintReached?: (hint: EditorHint) => void;
  /**
   * What the hints of title matter know of the page template and the project's properties (ADR
   * 0143), for the document's metadata; the editor adds the document's title. None when left out.
   */
  readonly titleMatter?: (meta: DocumentMeta) => Omit<TitleHintContext, 'title'> | undefined;
  /**
   * The keys of the rows of the document's typed tables, with the target of a reference to each
   * (ADR 0135); `setRowKeys` changes them.
   */
  readonly rowKeys?: ReadonlyMap<string, string>;
}

/** What a replacement of the content changed, as far as it was asked to find out (ADR 0062). */
export interface DocumentChange {
  /** Blocks of the new content that are new or different. */
  readonly changed: number;
  /** Blocks of the old content that are not in the new. */
  readonly removed: number;
}

export interface StanzaEditor {
  /** Refreshes link destinations and command/paste policy without changing source or selection. */
  setLinkSchemes(schemes: LinkSchemes): void;
  /** Draws the views again with the project's data as it is now (ADR 0111). */
  setViewDrawer(drawer: ViewDrawer | undefined): void;
  /** Takes what the references that show a property show now (ADR 0178), and draws them again. */
  setProperties(reader: PropertyReader | undefined): void;
  /** The reference at the cursor: a link to a block or row, or one with computed text. */
  getReferenceAt(): ReferenceAt | undefined;
  /** Takes the project's terms (ADR 0158): the glossaries are drawn again, and their uses say them. */
  setTerms(terms: readonly EditorTerm[] | undefined): void;
  /** Draws the forms again with the record types of the project as they are now (ADR 0113). */
  setRecordTypes(types: readonly RecordType[]): void;
  /** Turns Show keys on or off: the own keys of the rows of tables of data, in the margin. */
  setShowKeys(shown: boolean): void;
  /** Whether Show keys is on. */
  keysShown(): boolean;
  /** Draws the records in the sections again, as the project and the document's type are now. */
  setRecords(records: EditorRecords | undefined): void;
  /** The record in a section that holds the cursor, when the document's type has records. */
  getRecordAt(): RecordView | undefined;
  /**
   * The list of records that the cursor is in, where Insert record adds one: that of the document's
   * type, or that of the section with the cursor (ADR 0176).
   */
  getRecordList(): RecordList | undefined;
  /**
   * Puts the cursor in the value of a field of the record whose heading has this ID, on a new line
   * when it has none; false when there is no such record or field.
   */
  fillField(at: { readonly heading: string; readonly field: string }): boolean;
  /** Adds the row of a new property to the record at the cursor (ADR 0204). */
  addPropertyLine(): boolean;
  /** The records in the sections of the document, in order. */
  getRecords(): readonly RecordView[];
  /** Read-only previews cannot run editing commands or change the document through input. */
  setEditable(editable: boolean): void;
  /** Inserts a reference to an offered figure or table, by its place in the list (item 220). */
  acceptNumberSuggestion(index: number): boolean;
  /** Makes the paragraph of a typed `> ` a note of the kind offered at `index` (ADR 0157). */
  acceptNoteSuggestion(index: number): boolean;
  /** The note the cursor is in, for the Properties tab (ADR 0157). */
  noteAt(): NoteAt | undefined;
  /** Gives the images of the figures, by `src`, and draws the figures again with them. */
  setFigureImages(images: ReadonlyMap<string, string>): void;
  /**
   * Shows a panel under the drawing of the diagram with its ID, or none (item 268). The editor
   * leaves what happens in it alone.
   */
  setDiagramPanel(panel: DiagramPanel | undefined): void;
  /** The document the editor holds, with the metadata it was given. */
  getDocument(): FromEditorResult;
  /** Receives host-accepted metadata without changing content or selection, or calling onChange. */
  setMetadata(meta: DocumentMeta): void;
  /**
   * Replaces the content, for example after the file changed on disk. Does not call `onChange`. With
   * `cursor: 'at-change'` the cursor goes to where the content changed, as after an undo or a redo,
   * and stays where it was when nothing changed; with `cursor: 'stay'` it stays in the text it is in,
   * also when that text moved (ADR 0202). With `markChanges` the blocks that are new or
   * different are marked (ADR 0062); marks that are there already stay on the blocks that stay.
   */
  setDocument(
    document: Document,
    options?: { readonly cursor?: 'at-change' | 'stay'; readonly markChanges?: boolean },
  ): DocumentChange;
  /** The numbers of the top-level blocks that are marked as changed from outside, in order. */
  changedBlocks(): readonly number[];
  /** Takes all the marks of changes from outside off. */
  clearChanges(): void;
  /** Applies a new stylesheet. With errors it changes nothing and returns them. */
  setStylesheet(stylesheet: Stylesheet): readonly Diagnostic[];
  /** The stylesheet in force, with the styles it may leave out filled in. */
  getStylesheet(): Stylesheet;
  /**
   * Marks the blocks that diagnostics are about, by their ID or by the top-level block of their
   * path, with the messages as a tooltip (ADR 0057). Replaces the diagnostics shown before.
   */
  setDiagnostics(diagnostics: readonly Diagnostic[]): void;
  /**
   * Places the threads of the review documents in the text and highlights their ranges (ADR 0086),
   * in place of the ones before, and gives where each one is. They are placed again when the
   * document is replaced; while editing, the highlights move with the text.
   */
  setReviewThreads(threads: readonly ThreadPlace[]): readonly PlacedThread[];
  /**
   * Where the text of each placed thread is now, in the order of the document: the start of its
   * range, as it moved while editing, or else its block. An orphaned thread has none.
   */
  reviewThreadBoxes(): readonly ThreadBox[];
  /** The author comments of the document, in the order of the file (ADR 0192). */
  authorComments(): readonly AuthorComment[];
  /**
   * The author comments that are drawn, with the height of what they are about: no height, minus
   * infinity, for those about the document, and under the last block for those at the end.
   */
  authorCommentBoxes(): readonly AuthorCommentBox[];
  /** Where a new author comment on the block at the selection goes. */
  newCommentPlace(): CommentPlace | undefined;
  /** Where the comment with this text is now, after the document was replaced. */
  findComment(place: CommentPlace, text: string): CommentPlace | undefined;
  /** Adds, changes or, with an empty text, removes an author comment. */
  writeComment(place: CommentPlace, text: string): void;
  /** Marks the range of one thread as selected, or none, and gives its box to scroll to. */
  selectReviewThread(key: string | undefined): ThreadBox | undefined;
  /**
   * Where the head of the selection is on the screen, in the coordinates of the window, for a note
   * beside it (item 256); undefined without a layout.
   */
  selectionBox():
    { readonly top: number; readonly bottom: number; readonly left: number } | undefined;
  /** The thread whose highlight holds the selection, if any (ADR 0105). */
  reviewThreadAtSelection(): string | undefined;
  /**
   * The selection as a new place for a thread whose text is gone (item 254), or why it cannot be
   * one.
   */
  reattachPlace(): ReattachPlace | { readonly refused: string };
  /** Does what a command says, or refuses it and changes nothing (ADR 0023). */
  run(command: EditorCommand): CommandResult;
  /** What `run` would answer, with nothing changed. A refusal can carry a fix (ADR 0026). */
  check(command: EditorCommand): CommandResult;
  /** The state at the selection: block, styles, and marks that are on and allowed. */
  getContext(): EditorContext;
  /** Where + Column would add a column: the table at the selection and the place (ADR 0160). */
  columnPlace(): ColumnPlace | undefined;
  /**
   * The path of the selection, from the document down to the mark at the cursor, with the chosen
   * level marked (ADR 0105).
   */
  getSelectionPath(): readonly PathLevel[];
  /** The columns of the table at a position and their widths (ADR 0221), if it has two or more. */
  getColumnWidths(pos: number): ColumnWidths | undefined;
  /** Chooses a level of the path: it is outlined on the page, and the selection stays. */
  choosePathLevel(level: PathLevel): void;
  /**
   * The sections beside the one whose heading starts at a position, with it, for the menus of the
   * path bar (B-417); none when no heading of the top level starts there.
   */
  getSectionsBeside(pos: number): readonly SectionBeside[];
  /** Outlines the level that has the focus in the path bar, or stops when it is undefined. */
  previewPathLevel(level: PathLevel | undefined): void;
  /** The diagnostics of the checks about the node at a position, for the inspector (ADR 0105). */
  getDiagnosticsAt(pos: number): readonly Diagnostic[];
  /** Every diagnostic shown, with where its block starts, in the order of the document. */
  getDiagnosticPlaces(): readonly DiagnosticPlace[];
  /** The places in the document that refer to an ID. */
  referencesTo(id: string): readonly ReferencePlace[];
  /**
   * Selects the node at a position, as a whole when it is a figure or another atom, and scrolls to
   * it; else puts the cursor at that position.
   */
  selectAt(pos: number): void;
  /** Where the top-level block with an ID starts, or undefined when no block has it. */
  positionOf(id: string): number | undefined;
  /** Where the cursor is, to put it back after `setDocument`. */
  getPosition(): EditorPosition;
  /** Puts the cursor at a position, or as near to it as the document allows. */
  setPosition(position: EditorPosition): void;
  /** What the selection covers, as plain text; empty when nothing is selected. */
  getSelectedText(): string;
  /** The text of the node that starts at a position, as plain text; empty when there is none. */
  textAt(pos: number): string;
  /** Where the link at the cursor or in the selection goes, or nothing when there is none. */
  getLinkHref(): string | undefined;
  /** Collapses or expands the section at the cursor, or all of them (ADR 0125). */
  sections(action: SectionAction): void;
  /** The IDs of the collapsed headings, in document order. */
  getCollapsedSections(): readonly string[];
  /** Collapses these sections and no others, as when the view is restored. */
  setCollapsedSections(ids: readonly string[]): void;
  /** Puts the focus back in the content, as after a list that was chosen from. */
  focus(): void;
  /** Takes back an empty caption that was just added, which no history has (B-542). */
  takeBackCaption(): boolean;
  /** Pastes text at the cursor as the lines that it is (B-543). */
  pasteText(text: string): void;
  /** The element drawn for a top-level block, to scroll to it. */
  blockElement(block: number): HTMLElement | undefined;
  /**
   * Puts the cursor in the first cell of a row of the table's body at a top-level block of the
   * editor, and gives the element drawn for the row, to scroll to it (ADR 0121). Undefined, and
   * nothing moves, when there is no such row.
   */
  revealRow(block: number, row: number): HTMLElement | undefined;
  /**
   * The top-level block of the editor for a top-level block of the document, which counts a
   * figure or table and its caption as one (ADR 0102); the editor draws them as two.
   */
  editorBlock(block: number): number;
  /** The hints shown, in the order of the document (ADR 0132). */
  hints(): readonly EditorHint[];
  /** The hint at the cursor: about the text there, or else the first of its block. */
  hintAtCursor(): EditorHint | undefined;
  /** All the hints of the block of a hint, which its menu lists (ADR 0135). */
  blockHints(hint: EditorHint): readonly EditorHint[];
  /** Sets the keys of the rows of the document's typed tables, and looks for hints again. */
  setRowKeys(keys: ReadonlyMap<string, string>): void;
  /** Uses a hint: its conversion, as one change. False when it is no longer shown. */
  useHint(hint: EditorHint): boolean;
  /** Dismisses a hint: it goes, and stays gone for its block. */
  dismissHint(hint: EditorHint): void;
  /** Every hint of the document, with whether it was dismissed, for the Hints tab (ADR 0152). */
  documentHints(): readonly DocumentHint[];
  /**
   * The dismissed hints of the document, by their keys, as the host keeps them. Gives the keys whose
   * block is still in the document; the others can be dropped (ADR 0132).
   */
  setDismissedHints(keys: readonly string[]): readonly string[];
  /** Where the button of a hint is on the screen, for its menu; undefined without a layout. */
  hintBox(
    hint: EditorHint,
  ): { readonly top: number; readonly bottom: number; readonly left: number } | undefined;
  destroy(): void;
}

function compile(stylesheet: Stylesheet): { css: string; diagnostics: readonly Diagnostic[] } {
  const { css, diagnostics } = compileStylesheetToCss(stylesheet);
  return {
    css:
      css === undefined
        ? ''
        : [
            EDITOR_CHROME_CSS,
            css,
            FIGURE_CSS(SCOPE_CLASS),
            CAPTION_CSS,
            SELECTION_PATH_CSS(SCOPE_CLASS),
            NEW_PAGE_CSS(SCOPE_CLASS),
            BREAK_CSS(SCOPE_CLASS),
            NUMBER_REF_CSS(SCOPE_CLASS),
            PROPERTY_REF_CSS(SCOPE_CLASS),
          ].join('\n'),
    diagnostics,
  };
}

/** Random IDs from the Web Crypto API, and no knowledge of other documents. */
const randomIds: IdSource = {
  newId: () => nodeIdFromRandomBytes(crypto.getRandomValues(new Uint8Array(10))),
  usedIds: () => new Set<string>(),
};

/** The extensions of the editor, for the stylesheet in force and the way to give notices. */
export function stanzaExtensions(
  stylesheet: () => Stylesheet,
  notice: (notice: Notice) => void,
  ids: IdSource = randomIds,
  referenceTrigger?: () => void,
  schemes: () => LinkSchemes = () => ({}),
  figureImages: () => ReadonlyMap<string, string> = () => new Map(),
  numberSuggestions?: (suggestions: NumberSuggestions | undefined) => void,
  diagramPanel: () => DiagramPanel | undefined = () => undefined,
  views: () => ViewDrawer | undefined = () => undefined,
  openRecord?: (source: RecordSource) => void,
  recordTypes: () => readonly RecordType[] = () => [],
  replacing: () => boolean = () => false,
  records: () => EditorRecords | undefined = () => undefined,
  shortcutTyped: () => void = () => undefined,
  hints: Pick<HintsOptions, 'open' | 'reached' | 'typed'> &
    Partial<Pick<HintsOptions, 'rowKeys' | 'titleMatter'>> = {
    open: () => undefined,
    reached: () => undefined,
    typed: () => false,
    rowKeys: () => new Map(),
  },
  glossary: {
    readonly terms: () => readonly EditorTerm[] | undefined;
    readonly titles: () => LinkTitles;
  } = { terms: () => undefined, titles: () => () => undefined },
  properties: () => PropertyReader | undefined = () => undefined,
  viewControls?: ViewControls,
  viewTyping?: (id: string) => void,
): Extensions {
  return [
    ...schemaExtensions(schemes, glossary.titles),
    GapCursor,
    Annotations.configure({ stylesheet, records }),
    ChangeMarks,
    ReviewHighlights,
    BlockIds.configure({ ...ids, notice }),
    ContextClasses.configure({ stylesheet, records }),
    StanzaBlockView.configure({
      stylesheet,
      views,
      terms: glossary.terms,
      records,
      ...(openRecord !== undefined ? { openRecord } : {}),
      ...(viewControls !== undefined ? { viewControls } : {}),
    }),
    ViewTyping.configure({ typed: viewTyping }),
    FigureView.configure({ images: figureImages, panel: diagramPanel }),
    Forms.configure({ recordTypes, replacing, stylesheet }),
    RecordSections.configure({
      records,
      stylesheet,
      ...(openRecord !== undefined ? { openRecord } : {}),
    }),
    CaptionNumbers.configure({ stylesheet }),
    SelectionPath.configure({ stylesheet }),
    NumberRefView.configure({ stylesheet, records }),
    PropertyRefView.configure({ read: properties, records }),
    // Before the keys of the editor, so that Enter and Tab can take a suggestion (item 220).
    NumberSuggestionsPlugin.configure({ stylesheet, records, changed: numberSuggestions }),
    TypingShortcuts.configure({ stylesheet, notice, typed: shortcutTyped }),
    // Before the keys of the editor, so that Ctrl+. opens the hint at the cursor (ADR 0132).
    Hints.configure({ stylesheet, replacing, records, ...hints }),
    StanzaKeys.configure({ stylesheet, notice }),
    Breaks.configure({ replacing }),
    StanzaPaste.configure({ stylesheet, notice, schemes }),
    TableShape,
    ReferenceTrigger.configure({ trigger: referenceTrigger }),
  ];
}

/** Starts an editor for a document and stylesheet (ADR 0022). */
export function createStanzaEditor(options: StanzaEditorOptions): StanzaEditor {
  let threads: readonly ThreadPlace[] = [];
  // The `figure` style may be left out of the stylesheet, and is then built in (ADR 0102).
  let stylesheet = withBuiltInStyles(options.stylesheet);
  let figureImages = options.figureImages ?? new Map<string, string>();
  let diagramPanel: DiagramPanel | undefined;
  let linkSchemes = options.linkSchemes ?? {};
  let viewDrawer = options.drawView;
  let terms = options.terms;
  let { properties } = options;
  let titles = termTitles(terms);
  let recordTypes = options.recordTypes ?? [];
  let records = options.records;
  let rowKeys: ReadonlyMap<string, string> = options.rowKeys ?? new Map();
  let meta = options.document.meta;
  let editable = options.editable ?? true;
  let replacing = false;
  const newProperty: NewPropertyOptions = {
    records: () => records,
    stylesheet: () => stylesheet,
    ...(options.onNewProperty !== undefined ? { make: options.onNewProperty } : {}),
    ...(options.onPropertyMenu !== undefined ? { menu: options.onPropertyMenu } : {}),
  };
  const first = compile(stylesheet);
  if (first.css === '') {
    const reasons = first.diagnostics.map((d) => d.message).join(' ');
    throw new Error(`The stylesheet has errors. ${reasons}`);
  }

  const style = options.element.ownerDocument.createElement('style');
  if (options.styleNonce !== undefined) style.setAttribute('nonce', options.styleNonce);
  style.textContent = first.css;
  options.element.prepend(style);

  const editor = new Editor({
    element: options.element,
    extensions: [
      ...stanzaExtensions(
        () => stylesheet,
        (notice) => options.onNotice?.(notice),
        {
          newId: options.newId ?? randomIds.newId,
          usedIds: options.usedIds ?? randomIds.usedIds,
        },
        options.onReferenceTrigger,
        () => linkSchemes,
        () => figureImages,
        options.onNumberSuggestions,
        () => diagramPanel,
        () => viewDrawer,
        options.onOpenRecord,
        () => recordTypes,
        () => replacing,
        () => records,
        () => options.onShortcutTyped?.(),
        {
          open: (hint) => options.onHintOpen?.(hint),
          reached: (hint) => options.onHintReached?.(hint),
          typed: () => meta.type !== undefined,
          rowKeys: () => rowKeys,
          titleMatter: () => {
            const context = options.titleMatter?.(meta);
            if (context === undefined) return undefined;
            return meta.title === undefined ? context : { ...context, title: meta.title };
          },
        },
        { terms: () => terms, titles: () => titles },
        () => properties,
        options.viewControls,
        options.onViewTyping,
      ),
      Sections.configure({
        changed: (ids) => {
          options.onCollapsedSections?.(ids);
        },
      }),
      TableEnter.configure({
        stylesheet: () => stylesheet,
        recordTypes: () => recordTypes,
        replacing: () => replacing,
        ...(options.onAddTableColumn !== undefined ? { addColumn: options.onAddTableColumn } : {}),
      }),
      NewProperty.configure(newProperty),
      ColumnMenu.configure({
        open: options.onColumnMenu,
        editable: () => editable,
        recordTypes: () => recordTypes,
      }),
      MoveRows.configure({
        editable: () => editable,
        recordTypes: () => recordTypes,
        answered: (answer) => options.onRowMove?.(answer),
      }),
      ColumnWidthsView.configure({
        editable: () => editable,
        recordTypes: () => recordTypes,
      }),
      ColumnAlignment.configure({ recordTypes: () => recordTypes }),
      NumberFields.configure({
        recordTypes: () => recordTypes,
        records: () => records,
        stylesheet: () => stylesheet,
        replacing: () => replacing,
      }),
      LeadIns.configure({ stylesheet: () => stylesheet, records: () => records }),
      ColumnFill,
      MarkedRows,
      Notes.configure({ changed: options.onNoteSuggestions }),
      OwnKeys.configure({
        recordTypes: () => recordTypes,
        shown: options.showKeys === true,
        replacing: () => replacing,
      }),
      Extension.create({
        name: 'stanzaEditingGate',
        addProseMirrorPlugins: () => [
          new Plugin({
            filterTransaction: (transaction) =>
              !transaction.docChanged ||
              editable ||
              replacing ||
              transaction.getMeta(RECORD_FIELDS_META) === true,
          }),
        ],
      }),
    ],
    content: toEditorContent(options.document, captionPositions(stylesheet)),
    editable: options.editable ?? true,
    editorProps: { attributes: { class: SCOPE_CLASS } },
    ...(options.styleNonce !== undefined ? { injectNonce: options.styleNonce } : {}),
    onUpdate: ({ editor: current }) => {
      options.onEdited?.();
      if (options.onChange !== undefined) {
        options.onChange(fromEditorContent(current.state.doc, meta));
      }
    },
    onTransaction: () => {
      options.onContextChange?.();
    },
  });

  // The lists of the records become fields (ADR 0137); that is no edit, so it is not undone.
  if (records !== undefined)
    editor.view.dispatch(editor.state.tr.setMeta(RECORDS_META, true).setMeta(LEAD_INS_META, true));

  /** Puts another document in the editor; its comments on no block are attributes of the top. */
  const replaceContent = (document: Document, positions: CaptionPositions): void => {
    editor.commands.setContent(toEditorContent(document, positions), { emitUpdate: false });
    const { tr } = editor.state;
    for (const [name, value] of Object.entries(documentAttributes(document))) {
      if (editor.state.doc.attrs[name] !== value) tr.setDocAttribute(name, value);
    }
    if (tr.docChanged) editor.view.dispatch(tr.setMeta('preventUpdate', true));
  };

  /** Places the review threads in the current text and highlights the ranges found (ADR 0086). */
  let placed: readonly PlacedThread[] = [];
  const placeThreads = (): readonly PlacedThread[] => {
    placed = threads.map((thread) => ({
      key: thread.key,
      placement: placeThread(editor.state.doc, thread),
    }));
    const ranges = placed.flatMap(({ key, placement }) => {
      if (placement.kind !== 'range') return [];
      const label = threads.find((t) => t.key === key)?.label;
      return [
        { key, from: placement.from, to: placement.to, ...(label !== undefined ? { label } : {}) },
      ];
    });
    editor.view.dispatch(highlightThreads(editor.state, ranges));
    return placed;
  };

  /** The position of the text of each placed thread now, in the order of the document. */
  const threadPositions = (): { key: string; pos: number; block: boolean }[] => {
    const { doc } = editor.state;
    const ranges = new Map(highlightedThreads(editor.state).map((r) => [r.key, r.from]));
    const found: { key: string; pos: number; block: boolean }[] = [];
    for (const { key, placement } of placed) {
      if (placement.kind === 'orphan') continue;
      const from = placement.kind === 'range' ? ranges.get(key) : undefined;
      if (from !== undefined) {
        found.push({ key, pos: from, block: false });
        continue;
      }
      const anchor = threads.find((t) => t.key === key)?.anchor;
      const pos = anchorPosition(doc, anchor);
      if (pos !== undefined) found.push({ key, pos, block: true });
    }
    return found.sort((a, b) => a.pos - b.pos);
  };

  const boxOf = (key: string, pos: number, block: boolean): ThreadBox | undefined => {
    try {
      const dom = block ? editor.view.nodeDOM(pos) : null;
      if (dom instanceof HTMLElement) {
        const rect = dom.getBoundingClientRect();
        return { key, top: rect.top, bottom: rect.bottom, left: rect.left };
      }
      const coords = editor.view.coordsAtPos(block ? pos + 1 : pos, 1);
      return { key, top: coords.top, bottom: coords.bottom, left: coords.left };
    } catch {
      // A view without layout, as in a test, has no coordinates.
      return undefined;
    }
  };

  /** Marks the blocks that differ from the content before, and keeps the marks of blocks that stayed. */
  const markDifferences = (
    before: EditorNode,
    oldMarked: ReadonlySet<number>,
    mark: boolean,
  ): DocumentChange => {
    if (!mark && oldMarked.size === 0) return { changed: 0, removed: 0 };
    const { kept, removed } = diffBlocks(before, editor.state.doc);
    const marked = blockStarts(editor.state.doc).filter((_, index) => {
      const old = kept[index] ?? -1;
      return old < 0 ? mark : oldMarked.has(old);
    });
    editor.view.dispatch(markBlocks(editor.state, marked));
    return mark
      ? { changed: kept.filter((old) => old < 0).length, removed }
      : { changed: 0, removed: 0 };
  };

  return {
    setLinkSchemes(value) {
      linkSchemes = value;
      editor.view.dispatch(editor.state.tr.setMeta('link-schemes', true));
    },
    setViewDrawer(drawer) {
      viewDrawer = drawer;
      editor.view.dispatch(editor.state.tr.setMeta('views', true));
    },
    setProperties(reader) {
      properties = reader;
      editor.view.dispatch(editor.state.tr.setMeta('properties', true));
    },
    getReferenceAt: () => referenceAt(editor.state, stylesheet),
    setTerms(next) {
      terms = next;
      titles = termTitles(next);
      editor.view.dispatch(editor.state.tr.setMeta('views', true));
    },
    setShowKeys(shown) {
      editor.view.dispatch(setShowKeys(editor.state, shown));
    },
    keysShown: () => keysShown(editor.state),
    setRecordTypes(types) {
      recordTypes = types;
      editor.view.dispatch(
        editor.state.tr.setMeta(RECORD_TYPES_META, true).setMeta(COLUMN_ALIGNMENT_META, true),
      );
    },
    setRecords(value) {
      records = value;
      editor.view.dispatch(
        editor.state.tr.setMeta(RECORDS_META, true).setMeta(LEAD_INS_META, true),
      );
    },
    getRecordAt: () =>
      records === undefined
        ? undefined
        : recordViewAt(editor.state.doc, records, editor.state.selection.from),
    getRecordList: () =>
      recordPartAt(editor.state.doc, records, editor.state.selection.$from.index(0))?.of,
    fillField: (at) => fillField(editor.view, records, at),
    addPropertyLine: () => newPropertyLine(editor.view, newProperty),
    getRecords: () => (records === undefined ? [] : recordViews(editor.state.doc, records)),
    acceptNoteSuggestion: (index) => acceptNoteSuggestion(editor.view, index),
    noteAt: () => noteAt(editor.state),
    acceptNumberSuggestion: (index) => {
      const accepted = acceptNumberSuggestion(editor.view, stylesheet, index, records);
      if (accepted) editor.view.focus();
      return accepted;
    },
    setFigureImages(images) {
      figureImages = images;
      editor.view.dispatch(editor.state.tr.setMeta('figure-images', true));
    },
    setDiagramPanel(panel) {
      diagramPanel = panel;
      editor.view.dispatch(editor.state.tr.setMeta('figure-images', true));
    },
    setEditable(value) {
      editable = value;
      editor.setEditable(value, false);
      // The controls of forms and records are drawn once and kept while their value stays, so
      // they follow here, or one drawn while the project loaded stays disabled (B-381).
      const controls = editor.view.dom.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
        `.${FORM_CONTROL_CLASS}, .${PROPERTY_NAME_CLASS}, .${RECORD_OFFER_CLASS} button, .${TABLE_OFFER_CLASS} button, .${VIEW_SAVE_CLASS}, .${VIEW_LOCK_CLASS}:not([aria-disabled])`,
      );
      for (const control of controls) {
        control.disabled = !value;
      }
    },
    getDocument: () => fromEditorContent(editor.state.doc, meta),
    setMetadata(value) {
      meta = value;
    },
    setDocument(document, options) {
      meta = document.meta;
      const before = editor.state.doc;
      const oldMarked = new Set(markedBlocks(editor.state));
      const position = editorPosition(editor.state);
      const { selection } = editor.state;
      replacing = true;
      try {
        replaceContent(document, captionPositions(stylesheet));
      } finally {
        replacing = false;
      }
      const change = markDifferences(before, oldMarked, options?.markChanges === true);
      if (threads.length > 0) placeThreads();
      if (options?.cursor === 'stay') {
        editor.view.dispatch(moveWithText(selection, before, editor.state, position));
      }
      if (options?.cursor !== 'at-change') return change;
      const end = changeEnd(before, editor.state.doc);
      editor.view.dispatch(
        end === undefined ? moveTo(editor.state, position) : moveToPosition(editor.state, end),
      );
      return change;
    },
    changedBlocks: () => markedBlocks(editor.state),
    clearChanges() {
      editor.view.dispatch(markBlocks(editor.state, []));
    },
    getStylesheet: () => stylesheet,
    setStylesheet(declared) {
      const next = withBuiltInStyles(declared);
      const compiled = compile(next);
      if (compiled.css === '') return compiled.diagnostics;
      const before = captionPositions(stylesheet);
      const after = captionPositions(next);
      // Captions move when the stylesheet draws them on the other side (ADR 0102). The document is
      // the same, so nothing is reported as a change.
      const moved =
        before.figure !== after.figure || before.table !== after.table
          ? fromEditorContent(editor.state.doc, meta).document
          : undefined;
      stylesheet = next;
      style.textContent = compiled.css;
      if (moved !== undefined) {
        const position = editorPosition(editor.state);
        replacing = true;
        try {
          replaceContent(moved, after);
        } finally {
          replacing = false;
        }
        editor.view.dispatch(moveTo(editor.state, position));
        if (threads.length > 0) placeThreads();
      }
      editor.view.dispatch(
        editor.state.tr
          .setMeta(contextClassesKey, REFRESH_CLASSES)
          .setMeta(annotationsKey, REFRESH_ANNOTATIONS)
          .setMeta(NUMBER_FIELDS_META, true)
          .setMeta(LEAD_INS_META, true),
      );
      return compiled.diagnostics;
    },
    setDiagnostics(diagnostics) {
      editor.view.dispatch(editor.state.tr.setMeta(annotationsKey, { diagnostics }));
    },
    setReviewThreads(next) {
      threads = next;
      return placeThreads();
    },
    reviewThreadBoxes: () =>
      threadPositions().flatMap(({ key, pos, block }) => boxOf(key, pos, block) ?? []),
    authorCommentBoxes: () => {
      const { doc } = editor.state;
      const starts = blockStarts(doc);
      return authorComments(doc).flatMap((comment) => {
        if (comment.about === 'document') return [{ ...comment, top: -Infinity }];
        const index = comment.about === 'end' ? doc.childCount - 1 : comment.about;
        const dom = editor.view.nodeDOM(starts[index] ?? 0);
        if (!(dom instanceof HTMLElement)) return [];
        // A block of a collapsed section is not drawn, and neither are its comments.
        if (getComputedStyle(dom).display === 'none') return [];
        const rect = dom.getBoundingClientRect();
        return [{ ...comment, top: comment.about === 'end' ? rect.bottom : rect.top }];
      });
    },
    authorComments: () => authorComments(editor.state.doc),
    newCommentPlace: () => newCommentPlace(editor.state),
    findComment: (place, text) => findComment(editor.state.doc, place, text),
    writeComment(place, text) {
      const tr = editable ? writeComment(editor.state, place, text) : undefined;
      if (tr !== undefined) editor.view.dispatch(tr);
    },
    selectReviewThread(key) {
      editor.view.dispatch(selectThread(editor.state, key));
      const found = threadPositions().find((t) => t.key === key);
      return found === undefined ? undefined : boxOf(found.key, found.pos, found.block);
    },
    reviewThreadAtSelection: () => threadAtSelection(editor.state),
    selectionBox() {
      try {
        const coords = editor.view.coordsAtPos(editor.state.selection.head);
        return { top: coords.top, bottom: coords.bottom, left: coords.left };
      } catch {
        // A view without layout, as in a test, has no coordinates.
        return undefined;
      }
    },
    reattachPlace() {
      const { from, to } = editor.state.selection;
      return reattachPlace(editor.state.doc, from, to);
    },
    destroy() {
      editor.destroy();
      style.remove();
    },
    getPosition: () => editorPosition(editor.state),
    getSelectedText() {
      const { from, to, empty } = editor.state.selection;
      return empty ? '' : editor.state.doc.textBetween(from, to, ' ');
    },
    sections(action) {
      editor.view.dispatch(withCollapsed(editor.state, sectionsAfter(editor.state, action)));
    },
    getCollapsedSections: () => collapsedSections(editor.state),
    setCollapsedSections(ids) {
      editor.view.dispatch(withCollapsed(editor.state, ids));
    },
    getLinkHref() {
      const href: unknown = getMarkAttributes(editor.state, 'link')['href'];
      return typeof href === 'string' ? href : undefined;
    },
    focus() {
      editor.view.focus();
    },
    takeBackCaption: () =>
      takeBackCaption(editor.state, (tr) => {
        editor.view.dispatch(tr);
      }),
    pasteText(text) {
      pasteLines(editor.view, text);
    },
    setPosition(position) {
      editor.view.dispatch(moveTo(editor.state, position));
    },
    editorBlock: (block) => editorIndex(editor.state.doc, block) ?? block,
    hints: () => shownHints(editor.state),
    hintAtCursor: () => hintAtCursor(editor.state),
    blockHints: (hint) => blockHints(editor.state, hint),
    setRowKeys(keys) {
      rowKeys = keys;
      editor.view.dispatch(refreshHints(editor.state));
    },
    useHint(hint) {
      if (!editable) return false;
      const tr = useHint(editor.state, hint, stylesheet);
      if (tr === undefined) return false;
      // Typed title matter moves into the properties: they change with the blocks, as one edit.
      if (hint.conversion.type === 'properties') {
        meta = applyMetaPatch(meta, hint.conversion.patch);
        if (!tr.docChanged) {
          options.onChange?.(fromEditorContent(editor.state.doc, meta));
          editor.view.dispatch(refreshHints(editor.state));
          return true;
        }
      }
      editor.view.dispatch(tr);
      return true;
    },
    dismissHint(hint) {
      editor.view.dispatch(dismissHint(editor.state, hint));
    },
    documentHints: () => documentHints(editor.state),
    setDismissedHints(keys) {
      const kept = keptDismissals(editor.state.doc, keys);
      editor.view.dispatch(setDismissedHints(editor.state, kept));
      return kept;
    },
    hintBox(hint) {
      try {
        const coords = editor.view.coordsAtPos(hint.from + 1, -1);
        return { top: coords.top, bottom: coords.bottom, left: coords.left };
      } catch {
        // A view without layout, as in a test, has no coordinates.
        return undefined;
      }
    },
    revealRow(block, row) {
      const moved = moveToRow(editor.state, block, row);
      if (moved === undefined) return undefined;
      editor.view.dispatch(moved.tr);
      const dom = editor.view.nodeDOM(moved.pos);
      return dom instanceof HTMLElement ? dom : undefined;
    },
    blockElement(block) {
      const { doc } = editor.state;
      if (block < 0 || block >= doc.childCount) return undefined;
      let start = 0;
      for (let child = 0; child < block; child += 1) start += doc.child(child).nodeSize;
      const dom = editor.view.nodeDOM(start);
      return dom instanceof HTMLElement ? dom : undefined;
    },
    run: (command) =>
      !editable
        ? { ok: false, reason: 'not-applicable', message: 'This document is read-only.' }
        : runCommand(
            editor.state,
            (tr) => {
              editor.view.dispatch(tr);
            },
            // A row of a table of records gets its key (B-393).
            command.type === 'add-row' ||
              command.type === 'move-column' ||
              command.type === 'set-column-widths'
              ? { ...command, recordTypes }
              : command,
            stylesheet,
            linkSchemes,
          ),
    check: (command) =>
      !editable
        ? { ok: false, reason: 'not-applicable', message: 'This document is read-only.' }
        : checkCommand(editor.state, command, stylesheet, linkSchemes),
    getContext: () => editorContext(editor.state, stylesheet),
    columnPlace: () => columnPlace(editor.state),
    getSelectionPath: () =>
      selectionPath(editor.state, stylesheet, meta.title ?? '').map((level) => {
        // Where a drawn block comes from, for the inspector (ADR 0115).
        const node = level.pos === undefined ? null : editor.state.doc.nodeAt(level.pos);
        return node?.type.name === 'stanzaBlock'
          ? { ...level, source: drawnSource(node, stylesheet, viewDrawer) }
          : level;
      }),
    getColumnWidths: (pos) => columnWidthsAt(editor.view, pos, recordTypes),
    textAt: (pos) => {
      const { doc } = editor.state;
      if (pos < 0 || pos >= doc.content.size) return '';
      const node = doc.nodeAt(pos);
      return node === null ? '' : node.textBetween(0, node.content.size, ' ', ' ');
    },
    getSectionsBeside: (pos) => sectionsBeside(editor.state, pos, stylesheet),
    choosePathLevel: (level) => {
      editor.view.dispatch(choosePathLevel(editor.state, level));
    },
    previewPathLevel: (level) => {
      editor.view.dispatch(previewPathLevel(editor.state, level));
    },
    getDiagnosticsAt: (pos) => diagnosticsAt(editor.state, pos),
    getDiagnosticPlaces: () => diagnosticPlaces(editor.state),
    referencesTo: (id) => referencesTo(editor.state.doc, id),
    selectAt(pos) {
      const { doc } = editor.state;
      const at = Math.max(0, Math.min(pos, doc.content.size));
      const node = doc.nodeAt(at);
      const selection =
        node !== null && node.isAtom && NodeSelection.isSelectable(node)
          ? NodeSelection.create(doc, at)
          : TextSelection.near(doc.resolve(at));
      editor.view.dispatch(editor.state.tr.setSelection(selection).scrollIntoView());
    },
    positionOf(id) {
      let found: number | undefined;
      editor.state.doc.forEach((node, offset) => {
        if (found === undefined && node.attrs['id'] === id) found = offset;
      });
      return found;
    },
  };
}
