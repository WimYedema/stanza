/**
 * The messages from the document editor's webview to the extension host, and their parser: what the
 * webview sends is untrusted, so the host checks it.
 */
import { BASE64, MAX_NAME_LENGTH, NODE_ID, isRecord } from './checks.js';
import { parseFieldType, type FieldDraft } from '../data-protocol.js';
import { parseProjectSetting, type ProjectSettingId } from '../project-settings.js';
import {
  type ReviewAction,
  type ThreadPlaceView,
  isReviewAction,
  parseThreadPlace,
} from './review.js';
import {
  FIELD_GUESSES,
  type FieldGuess,
  type RecordFormRequest,
  type RecordValueChange,
  type RecordSourceView,
  parseRecordFormRequest,
  parseRecordSource,
  parseRecordValueChange,
} from './records.js';
import {
  type ActionCounts,
  type ActionTimings,
  type StartupStep,
  parseActionCounts,
  parseActionTimings,
  parseSteps,
} from './measure.js';
import {
  type FigurePurpose,
  MAX_TEXT_LENGTH,
  type VariantMark,
  type ZoomSettingView,
  type StylesShownView,
  parseStylesShown,
  isFigurePurpose,
  isVariantMark,
  isZoomSetting,
} from './document.js';

/** How many levels of headings there are, and so the most a table of contents lists. */
const HEADING_LEVELS = 6;

/** The kinds of style that the document editor opens the style editor at. */
export type EditedStyleKind = 'paragraph-style' | 'table-style' | 'break-style' | 'note-style';

const isEditedStyleKind = (kind: unknown): kind is EditedStyleKind =>
  kind === 'paragraph-style' ||
  kind === 'table-style' ||
  kind === 'break-style' ||
  kind === 'note-style';

export type WebviewMessage =
  | { readonly type: 'ready' }
  /** The document was painted read-only or editable for the first time; the host takes the time (ADR 0101). */
  | {
      readonly type: 'painted';
      readonly stage: 'visible' | 'editable';
      /** With the first visible paint: the parts of the start of the webview, in order. */
      readonly steps?: readonly StartupStep[];
      /**
       * When it was painted, in milliseconds since 1970 on the clock of the machine. The host can be
       * too busy to read the message at once, so its arrival is not the time of the paint.
       */
      readonly at: number;
    }
  /** The durations of the measured actions, from the action to the paint after it (ADR 0101). */
  | {
      readonly type: 'action-timings';
      readonly timings: ActionTimings;
      /** For each action, in how many runs the editor had a transaction: 0 means it did nothing. */
      readonly applied: ActionCounts;
    }
  /** The whole text of the document as the editor writes it. */
  | { readonly type: 'change'; readonly text: string }
  /** Undo or Redo in VS Code, pressed when an edit was still to be sent, which goes before it (B-509). */
  | { readonly type: 'history'; readonly step: 'undo' | 'redo' }
  | { readonly type: 'metadata-change'; readonly before: string; readonly text: string }
  /** Opens the settings of the project (ADR 0215), at one of them. */
  | { readonly type: 'open-project'; readonly setting?: ProjectSettingId }
  /** Follow an in-project reference to its target. */
  | { readonly type: 'follow-reference'; readonly target: string }
  /** Opens where a record that a view shows is (ADR 0111). */
  | ({ readonly type: 'open-record' } & RecordSourceView)
  /** A value changed in an unlocked view (ADR 0191), answered with `record-value-changed`. */
  | { readonly type: 'change-record-value'; readonly change: RecordValueChange }
  /**
   * Where else the data of a view that is unlocked shows (ADR 0191), besides the view with this
   * ID; answered with `data-places`.
   */
  | { readonly type: 'find-data-places'; readonly set: string; readonly view?: string }
  /** Opens the data editor at a set or a record type (ADR 0114), with Back to document. */
  | { readonly type: 'open-data-editor'; readonly set?: string; readonly recordType?: string }
  /**
   * Adds a field to a record type, at its place: from a line of a record (ADR 0127), or with the
   * label that the author gave a new property, whose line follows in a `change` (ADR 0204).
   */
  | {
      readonly type: 'add-record-field';
      readonly recordType: string;
      readonly name: string;
      readonly label?: string;
      readonly guess: FieldGuess;
      readonly at: number;
    }
  /**
   * Create data set (ADR 0127): makes a record type, document type and set of the name in
   * `keimeno.yaml`, saves it, then gives the document its type and the headings their keys.
   */
  | {
      readonly type: 'create-data-set';
      readonly name: string;
      readonly level: number;
      readonly prefix: string;
    }
  /**
   * Makes a table data (ADR 0145): the record type and its fields as planned, and the set of the
   * table, in `keimeno.yaml`, and the type in the table's annotation.
   */
  | {
      readonly type: 'make-table-data';
      readonly table: string;
      readonly name: string;
      readonly label: string;
      readonly fields: readonly FieldDraft[];
      readonly key?: string;
    }
  /**
   * Makes a table data of a record type that exists, whose fields its headers name (ADR 0145): the
   * type in the table's annotation, and `set="…"` when its rows are a set of their own (ADR 0151).
   */
  | {
      readonly type: 'use-table-type';
      readonly table: string;
      readonly recordType: string;
      readonly set?: string;
    }
  /**
   * The sections under a heading get properties (ADR 0177): a record type of the name with these
   * properties, besides the title and the text that every section has, and an ID with `prefix`
   * when it is given. `property` is the one that the author added, whose empty line Undo takes back.
   */
  | {
      readonly type: 'make-section-data';
      readonly under: string;
      readonly name: string;
      readonly label: string;
      readonly fields: readonly FieldDraft[];
      readonly prefix?: string;
      readonly property?: string;
    }
  /** The sections under a heading become records of a type that the project has (ADR 0177). */
  | { readonly type: 'use-section-type'; readonly under: string; readonly recordType: string }
  /**
   * What would change when a table of data becomes sections, or sections a table (ADR 0179): the
   * host answers with `record-form-plan` and writes nothing.
   */
  | { readonly type: 'plan-record-form'; readonly request: RecordFormRequest }
  /** Changes it, with the references in all documents, and says so with Undo. */
  | { readonly type: 'change-record-form'; readonly request: RecordFormRequest }
  /**
   * + Column on a table of data (ADR 0160): the host adds a property to its type and the column
   * at `column` (from 0; without it, after the last property) to the table, after asking when
   * other tables or sections use the type.
   */
  | { readonly type: 'add-table-column'; readonly table: string; readonly column?: number }
  /**
   * Define term for a list kept outside this document (ADR 0159): the host adds the term to the
   * table of the terms, or makes the terms document when the project has no list yet, and answers
   * with `term-added`. `key` is the new row's key when the terms have Stanza's own keys;
   * `definition` the short definition the author gave in place, as plain text (ADR 0163).
   */
  | {
      readonly type: 'add-term';
      readonly term: string;
      readonly key?: string;
      readonly definition?: string;
    }
  | { readonly type: 'format' }
  /** Updates the paths of the links to `href` that moved, as the quick fix of the check does. */
  | { readonly type: 'fix-reference-path'; readonly href: string }
  /** The person editing allows a mark in a paragraph style (ADR 0026). The host checks both. */
  | { readonly type: 'declare-variant'; readonly style: string; readonly mark: string }
  /** Adds the styles that a table of contents of `depth` levels needs to the stylesheet (ADR 0018). */
  | { readonly type: 'add-contents-styles'; readonly depth: number }
  /**
   * Opens the style editor on the stylesheet of the project, at a style when one is given, and at
   * the cell of a mark of that style in the marks grid when a mark is given (ADR 0107).
   */
  | {
      readonly type: 'edit-styles';
      readonly style?: {
        readonly kind: EditedStyleKind;
        readonly name: string;
      };
      readonly mark?: VariantMark;
      /** The text of the block the person came from, which the style's sample shows (ADR 0107). */
      readonly text?: string;
    }
  /** Opens the style editor where the title of a page layout is set (ADR 0207). */
  | { readonly type: 'edit-layout'; readonly layout: string }
  | { readonly type: 'open-as-text' }
  /** Writes the DOCX of the document now, as the top bar's Export DOCX asks (item 271). */
  | { readonly type: 'export-docx' }
  /** Opens the review document of a thread at its heading (ADR 0086). */
  | { readonly type: 'open-review'; readonly key: string }
  /** Resolves or reopens a thread in its review document (ADR 0086). */
  | {
      readonly type: 'set-thread-status';
      readonly key: string;
      readonly status: 'open' | 'resolved';
    }
  /** Puts a thread whose text is gone on the selected passage, in its review document (item 254). */
  | { readonly type: 'reattach-thread'; readonly key: string; readonly place: ThreadPlaceView }
  /** Push the document for review (ADR 0088): to the remembered folder, another, or as a new file. */
  | { readonly type: 'review-push'; readonly mode: 'remembered' | 'choose' | 'new' }
  /** Pull the comments from the file in the review folder (ADR 0088). */
  | { readonly type: 'review-pull' }
  /** Show the review folder in the system's file manager. */
  | { readonly type: 'open-review-folder' }
  /** The other actions of the Review tab (ADR 0211). */
  | { readonly type: 'review-action'; readonly action: ReviewAction }
  /** What a button of the bar of the tutorial asks for (ADR 0222). */
  | {
      readonly type: 'tutorial-action';
      readonly action: 'start-again' | 'new-project' | 'feedback';
    }
  /** Open a document of the list of those in review, or take one whose file is gone off it. */
  | {
      readonly type: 'review-document';
      readonly path: string;
      readonly action: 'open' | 'forget';
    }
  /** Ask for a PNG or JPEG for a new figure, or for the selected one (ADR 0102). */
  | { readonly type: 'pick-figure-image'; readonly purpose: FigurePurpose }
  /** The zoom the page is shown at, for the status bar (ADR 0106): the setting and its percent. */
  | { readonly type: 'zoom-shown'; readonly zoom: ZoomSettingView; readonly percent: number }
  /** The styles of the stylesheet, for Apply Style… and Apply Character Style… (ADR 0168). */
  | { readonly type: 'styles-shown'; readonly styles: StylesShownView }
  /** The hints dismissed in this document, all of them, for the workspace to keep (ADR 0132). */
  | { readonly type: 'dismissed-hints'; readonly keys: readonly string[] }
  /** The Hints tab said the new hints of the document (ADR 0152): they are not said again. */
  | { readonly type: 'new-hints-seen' }
  /** Show keys turned on or off (ADR 0145), which this person's workspace keeps. */
  | { readonly type: 'show-keys'; readonly shown: boolean }
  /** Whether this person wants the author comments shown (ADR 0192). */
  | { readonly type: 'show-author-comments'; readonly shown: boolean }
  /** The sections folded in the Properties tab, by kind, kept for this person (ADR 0167). */
  | { readonly type: 'folded-sections'; readonly kinds: readonly string[] }
  /**
   * A diagram that the editor drew (ADR 0104, item 268): its source, the configuration Mermaid drew
   * it with as JSON, the SVG, and the PNG in base64. The host stores the pictures when that
   * configuration is the one of the stylesheet now.
   */
  | {
      readonly type: 'diagram-drawn';
      readonly id: string;
      readonly source: string;
      readonly config: string;
      readonly svg: string;
      readonly png: string;
    };

/** The most dismissed hints a document keeps, and the longest key, since the webview is not trusted. */
export const MAX_DISMISSED_HINTS = 1000;
export const MAX_HINT_KEY_LENGTH = 400;
/** The most kinds of folded sections of the Properties tab that are kept. */
export const MAX_FOLDED_SECTIONS = 100;

/** A name of a record type, a set or a field: lowercase words joined by hyphens. */
const isName = (text: unknown): text is string =>
  typeof text === 'string' &&
  text.length <= MAX_NAME_LENGTH &&
  /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(text);

/** The letters that the IDs in headings start with, such as `REQ-`. */
const isIdPrefix = (text: unknown): text is string =>
  typeof text === 'string' && /^[A-Za-z]{1,20}-?$/.test(text);

/** The fields of a new record type, or undefined when one is not as it should be. */
function parseDrafts(fields: unknown): FieldDraft[] | undefined {
  if (!Array.isArray(fields) || fields.length > 100) return undefined;
  const drafts: FieldDraft[] = [];
  for (const field of fields as unknown[]) {
    if (typeof field !== 'object' || field === null) return undefined;
    const { name, label, type: written, required } = field as Record<string, unknown>;
    const type = parseFieldType(written);
    if (!isName(name) || type === undefined || typeof label !== 'string') return undefined;
    if (label.length > MAX_NAME_LENGTH || typeof required !== 'boolean') return undefined;
    drafts.push({ name, label, type, required });
  }
  return drafts;
}

/** The message from the webview, or undefined for anything else. */
export function parseWebviewMessage(value: unknown): WebviewMessage | undefined {
  if (!isRecord(value)) return undefined;
  switch (value['type']) {
    case 'ready':
    case 'format':
    case 'open-as-text':
    case 'review-pull':
    case 'open-review-folder':
    case 'export-docx':
      return { type: value['type'] };
    case 'open-project': {
      const setting = parseProjectSetting(value['setting']);
      return { type: 'open-project', ...(setting !== undefined ? { setting } : {}) };
    }
    case 'styles-shown': {
      const styles = parseStylesShown(value['styles']);
      return styles === undefined ? undefined : { type: 'styles-shown', styles };
    }
    case 'zoom-shown': {
      const { zoom, percent } = value;
      return isZoomSetting(zoom) &&
        typeof percent === 'number' &&
        Number.isInteger(percent) &&
        percent > 0 &&
        percent <= 1000
        ? { type: 'zoom-shown', zoom, percent }
        : undefined;
    }
    case 'new-hints-seen':
      return { type: 'new-hints-seen' };
    case 'dismissed-hints': {
      const keys: unknown = value['keys'];
      return Array.isArray(keys) &&
        keys.length <= MAX_DISMISSED_HINTS &&
        keys.every((key) => typeof key === 'string' && key.length <= MAX_HINT_KEY_LENGTH)
        ? { type: 'dismissed-hints', keys: keys as string[] }
        : undefined;
    }
    case 'show-keys': {
      const shown = value['shown'];
      return typeof shown === 'boolean' ? { type: 'show-keys', shown } : undefined;
    }
    case 'show-author-comments': {
      const shown = value['shown'];
      return typeof shown === 'boolean' ? { type: 'show-author-comments', shown } : undefined;
    }
    case 'folded-sections': {
      const kinds: unknown = value['kinds'];
      return Array.isArray(kinds) &&
        kinds.length <= MAX_FOLDED_SECTIONS &&
        kinds.every((kind) => typeof kind === 'string' && kind.length <= 40)
        ? { type: 'folded-sections', kinds: kinds as string[] }
        : undefined;
    }
    case 'pick-figure-image': {
      const purpose = value['purpose'];
      return isFigurePurpose(purpose) ? { type: 'pick-figure-image', purpose } : undefined;
    }
    case 'diagram-drawn': {
      const { id, source, config, svg, png } = value;
      const text = (part: unknown): part is string =>
        typeof part === 'string' && part.length > 0 && part.length <= MAX_TEXT_LENGTH;
      return typeof id === 'string' &&
        NODE_ID.test(id) &&
        text(source) &&
        text(config) &&
        text(svg) &&
        text(png) &&
        BASE64.test(png)
        ? { type: 'diagram-drawn', id, source, config, svg, png }
        : undefined;
    }
    case 'review-action': {
      const action = value['action'];
      return isReviewAction(action) ? { type: 'review-action', action } : undefined;
    }
    case 'tutorial-action': {
      const action = value['action'];
      return action === 'start-again' || action === 'new-project' || action === 'feedback'
        ? { type: 'tutorial-action', action }
        : undefined;
    }
    case 'review-document': {
      const { path, action } = value;
      return typeof path === 'string' && (action === 'open' || action === 'forget')
        ? { type: 'review-document', path, action }
        : undefined;
    }
    case 'review-push': {
      const mode = value['mode'];
      return mode === 'remembered' || mode === 'choose' || mode === 'new'
        ? { type: 'review-push', mode }
        : undefined;
    }
    case 'open-data-editor': {
      const name = (key: string): string | undefined => {
        const found = value[key];
        return typeof found === 'string' && found.length > 0 && found.length <= MAX_NAME_LENGTH * 10
          ? found
          : undefined;
      };
      const set = name('set');
      const recordType = name('recordType');
      if (set !== undefined && recordType !== undefined) return undefined;
      if (set !== undefined) return { type: 'open-data-editor', set };
      return recordType !== undefined
        ? { type: 'open-data-editor', recordType }
        : { type: 'open-data-editor' };
    }
    case 'change-record-value': {
      const change = parseRecordValueChange(value['change']);
      return change === undefined ? undefined : { type: 'change-record-value', change };
    }
    case 'find-data-places': {
      const { set, view } = value;
      if (typeof set !== 'string' || set.length > MAX_NAME_LENGTH * 10) return undefined;
      if (view !== undefined && (typeof view !== 'string' || !NODE_ID.test(view))) return undefined;
      return { type: 'find-data-places', set, ...(view !== undefined ? { view } : {}) };
    }
    case 'add-record-field': {
      const { recordType, name, label, guess, at } = value;
      const word = (found: unknown): found is string =>
        typeof found === 'string' && found.length > 0 && found.length <= MAX_NAME_LENGTH;
      if (!word(recordType) || !word(name)) return undefined;
      if (label !== undefined && !word(label)) return undefined;
      if (!FIELD_GUESSES.some((each) => each === guess)) return undefined;
      if (typeof at !== 'number' || !Number.isInteger(at) || at < 0) return undefined;
      return {
        type: 'add-record-field',
        recordType,
        name,
        ...(label !== undefined ? { label } : {}),
        guess: guess as FieldGuess,
        at,
      };
    }
    case 'create-data-set': {
      const { name, level, prefix } = value;
      if (typeof name !== 'string' || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name)) {
        return undefined;
      }
      if (name.length > MAX_NAME_LENGTH) return undefined;
      if (typeof level !== 'number' || !Number.isInteger(level) || level < 1 || level > 6) {
        return undefined;
      }
      if (!isIdPrefix(prefix)) return undefined;
      return { type: 'create-data-set', name, level, prefix };
    }
    case 'make-section-data': {
      const { under, name, label, fields, prefix, property } = value;
      if (typeof under !== 'string' || !NODE_ID.test(under) || !isName(name)) return undefined;
      if (typeof label !== 'string' || label.length === 0 || label.length > MAX_NAME_LENGTH) {
        return undefined;
      }
      const drafts = parseDrafts(fields);
      if (drafts === undefined) return undefined;
      if (prefix !== undefined && !isIdPrefix(prefix)) return undefined;
      if (property !== undefined && !drafts.some((draft) => draft.name === property)) {
        return undefined;
      }
      return {
        type: 'make-section-data',
        under,
        name,
        label,
        fields: drafts,
        ...(prefix !== undefined ? { prefix } : {}),
        ...(typeof property === 'string' ? { property } : {}),
      };
    }
    case 'use-section-type': {
      const { under, recordType } = value;
      if (typeof under !== 'string' || !NODE_ID.test(under)) return undefined;
      return isName(recordType) ? { type: 'use-section-type', under, recordType } : undefined;
    }
    case 'plan-record-form':
    case 'change-record-form': {
      const request = parseRecordFormRequest(value['request']);
      return request === undefined ? undefined : { type: value['type'], request };
    }
    case 'make-table-data': {
      const { table, name, label, fields, key } = value;
      if (typeof table !== 'string' || !NODE_ID.test(table) || !isName(name)) return undefined;
      if (typeof label !== 'string' || label.length === 0 || label.length > MAX_NAME_LENGTH) {
        return undefined;
      }
      const drafts = parseDrafts(fields);
      if (drafts === undefined || drafts.length === 0) return undefined;
      if (key !== undefined && !drafts.some((draft) => draft.name === key)) return undefined;
      return {
        type: 'make-table-data',
        table,
        name,
        label,
        fields: drafts,
        ...(typeof key === 'string' ? { key } : {}),
      };
    }
    case 'use-table-type': {
      const { table, recordType, set } = value;
      if (typeof table !== 'string' || !NODE_ID.test(table)) return undefined;
      if (!isName(recordType) || (set !== undefined && !isName(set))) return undefined;
      return { type: 'use-table-type', table, recordType, ...(set !== undefined ? { set } : {}) };
    }
    case 'add-table-column': {
      const { table, column } = value;
      if (typeof table !== 'string' || !NODE_ID.test(table)) return undefined;
      if (column === undefined) return { type: 'add-table-column', table };
      if (typeof column !== 'number' || !Number.isInteger(column) || column < 0) return undefined;
      return { type: 'add-table-column', table, column };
    }
    case 'add-term': {
      const { term, key, definition } = value;
      if (typeof term !== 'string' || term.trim() === '' || /[\r\n]/.test(term)) return undefined;
      if (key !== undefined && (typeof key !== 'string' || !NODE_ID.test(key))) return undefined;
      if (
        definition !== undefined &&
        (typeof definition !== 'string' || /[\r\n]/.test(definition))
      ) {
        return undefined;
      }
      return {
        type: 'add-term',
        term,
        ...(key !== undefined ? { key } : {}),
        ...(definition !== undefined && definition.trim() !== ''
          ? { definition: definition.trim() }
          : {}),
      };
    }
    case 'open-record': {
      const source = parseRecordSource(value);
      return source === undefined ? undefined : { type: 'open-record', ...source };
    }
    case 'follow-reference': {
      const target = value['target'];
      return typeof target === 'string' &&
        target.length > 0 &&
        target.length <= MAX_NAME_LENGTH * 10
        ? { type: 'follow-reference', target }
        : undefined;
    }
    case 'edit-layout': {
      const { layout } = value;
      return typeof layout === 'string' && layout !== '' && layout.length <= MAX_NAME_LENGTH
        ? { type: 'edit-layout', layout }
        : undefined;
    }
    case 'edit-styles': {
      const style = value['style'];
      // The text of a sample is one line (ADR 0107).
      const MAX_STYLE_TEXT = 500;
      if (style === undefined) return { type: 'edit-styles' };
      if (!isRecord(style)) return undefined;
      const { kind, name } = style;
      if (!isEditedStyleKind(kind)) return undefined;
      if (typeof name !== 'string' || name.length === 0 || name.length > MAX_NAME_LENGTH) {
        return undefined;
      }
      const { mark, text } = value;
      if (mark !== undefined && (kind !== 'paragraph-style' || !isVariantMark(mark))) {
        return undefined;
      }
      if (text !== undefined && (typeof text !== 'string' || text.length > MAX_STYLE_TEXT)) {
        return undefined;
      }
      return {
        type: 'edit-styles',
        style: { kind, name },
        ...(mark === undefined ? {} : { mark }),
        ...(text === undefined ? {} : { text }),
      };
    }
    case 'change': {
      const text = value['text'];
      if (typeof text !== 'string' || text.length > MAX_TEXT_LENGTH) return undefined;
      return { type: 'change', text };
    }
    case 'history': {
      const step = value['step'];
      return step === 'undo' || step === 'redo' ? { type: 'history', step } : undefined;
    }
    case 'metadata-change': {
      const { before, text } = value;
      if (typeof before !== 'string' || typeof text !== 'string') return undefined;
      if (before.length > MAX_TEXT_LENGTH || text.length > MAX_TEXT_LENGTH) return undefined;
      return { type: 'metadata-change', before, text };
    }
    case 'painted': {
      const { stage, at } = value;
      if (stage !== 'visible' && stage !== 'editable') return undefined;
      if (typeof at !== 'number' || !Number.isFinite(at) || at < 0) return undefined;
      if (value['steps'] === undefined) return { type: 'painted', stage, at };
      const steps = parseSteps(value['steps']);
      return steps === undefined ? undefined : { type: 'painted', stage, at, steps };
    }
    case 'action-timings': {
      const timings = parseActionTimings(value['timings']);
      const applied = parseActionCounts(value['applied']);
      return timings === undefined || applied === undefined
        ? undefined
        : { type: 'action-timings', timings, applied };
    }
    case 'open-review': {
      const key = value['key'];
      return typeof key === 'string' && key.length > 0 && key.length <= MAX_NAME_LENGTH * 10
        ? { type: 'open-review', key }
        : undefined;
    }
    case 'set-thread-status': {
      const { key, status } = value;
      if (typeof key !== 'string' || key.length === 0 || key.length > MAX_NAME_LENGTH * 10) {
        return undefined;
      }
      return status === 'open' || status === 'resolved'
        ? { type: 'set-thread-status', key, status }
        : undefined;
    }
    case 'reattach-thread': {
      const key = value['key'];
      if (typeof key !== 'string' || key.length === 0 || key.length > MAX_NAME_LENGTH * 10) {
        return undefined;
      }
      const place = parseThreadPlace(value['place']);
      return place === undefined ? undefined : { type: 'reattach-thread', key, place };
    }
    case 'fix-reference-path': {
      const href = value['href'];
      return typeof href === 'string' && href.length > 0 && href.length <= MAX_NAME_LENGTH * 10
        ? { type: 'fix-reference-path', href }
        : undefined;
    }
    case 'declare-variant': {
      const { style, mark } = value;
      if (typeof style !== 'string' || typeof mark !== 'string') return undefined;
      if (style.length > MAX_NAME_LENGTH || mark.length > MAX_NAME_LENGTH) return undefined;
      return { type: 'declare-variant', style, mark };
    }
    case 'add-contents-styles': {
      const { depth } = value;
      return typeof depth === 'number' &&
        Number.isInteger(depth) &&
        depth >= 1 &&
        depth <= HEADING_LEVELS
        ? { type: 'add-contents-styles', depth }
        : undefined;
    }
    default:
      return undefined;
  }
}
