/**
 * The messages between the extension host and the webview (ADR 0025). Both directions are plain
 * data. What the webview sends is untrusted, so the host checks it with `parseWebviewMessage`.
 */

/** The marks a paragraph style offers as variants (`VARIANT_MARKS` of core). */
export const VARIANT_MARKS = ['strong', 'emphasis', 'code', 'link'] as const;
export type VariantMark = (typeof VARIANT_MARKS)[number];
export const isVariantMark = (value: unknown): value is VariantMark =>
  VARIANT_MARKS.includes(value as VariantMark);

/** The types Add field offers (`FIELD_GUESSES` of core, ADR 0127). */
export const FIELD_GUESSES = ['text', 'number', 'date', 'month', 'yes-no', 'list'] as const;
export type FieldGuess = (typeof FIELD_GUESSES)[number];

/** What a command does to the sections of the document editor (ADR 0125). */
export const SECTION_ACTIONS = ['collapse', 'expand', 'collapse-all', 'expand-all'] as const;
export type SectionActionView = (typeof SECTION_ACTIONS)[number];

/** The defaults of a project (`ProjectDefaults` of core, which this file may not import). */
export interface Defaults {
  readonly classification?: string;
  readonly authors?: readonly string[];
  readonly pageTemplate?: string;
}

export interface MetadataField {
  readonly name: string;
  readonly type: 'string' | 'list';
  readonly required: boolean;
  readonly label?: string;
}

/** A type of a single value of a field (`ValueType` of core, ADR 0108). */
export type ValueTypeView =
  | { readonly kind: 'text' | 'rich-text' | 'number' | 'yes-no' }
  | { readonly kind: 'choice'; readonly values: readonly string[] }
  | { readonly kind: 'date'; readonly month: boolean }
  | { readonly kind: 'reference'; readonly to: string };

export interface RecordFieldView {
  readonly name: string;
  readonly label: string;
  readonly type: ValueTypeView | { readonly kind: 'list'; readonly of: ValueTypeView };
  readonly required: boolean;
  readonly sequence?: string;
  readonly builtIn?: boolean;
}

/** A record type (`RecordType` of core). */
export interface RecordTypeView {
  readonly name: string;
  readonly label: string;
  readonly fields: readonly RecordFieldView[];
  readonly key?: string;
}

/** Where a record is: its file, the block of its table, or its line in a data file. */
export interface RecordSourceView {
  readonly path: string;
  readonly nodeId?: string;
  readonly line?: number;
}

/** A set of the project's data that the views of a document draw from (ADR 0111). */
export interface DataSetView {
  readonly name: string;
  readonly catalogued: boolean;
  readonly hasErrors: boolean;
  readonly type: RecordTypeView;
  readonly records: readonly {
    readonly key?: string;
    readonly values: Readonly<Record<string, string | readonly string[]>>;
    readonly source?: RecordSourceView;
  }[];
}

/**
 * The records in the sections of the documents of a type (ADR 0118), as the editor needs them: the
 * rule of the type, its headings that are no records, and the keys of the set they are in.
 */
export interface RecordsView {
  readonly documentType: string;
  readonly recordType: string;
  readonly level: number;
  readonly body?: string;
  readonly group?: { readonly level: number; readonly field: string };
  /** The pattern of a heading that holds the key, `'{number}: {title}'` (ADR 0126). */
  readonly heading?: string;
  /** The headings at the level of the records that are sections of the type, not records. */
  readonly named: readonly string[];
  /** The keys of the records of the set, as the project was last read, for the next number. */
  readonly keys: readonly string[];
}

/** Why the editor will not take a file, with the line (starting at 1) when there is one. */
export interface Reason {
  readonly message: string;
  readonly line?: number;
}

/** What the checks of the project say about a block of this document (ADR 0057). */
export interface InlineDiagnostic {
  readonly severity: 'error' | 'warning' | 'info';
  readonly code: string;
  readonly message: string;
  /** The path of the block, such as `blocks[2].items[0]`. */
  readonly path?: string;
  readonly nodeId?: string;
  /** The quick fix that VS Code's Problems panel offers for it, when it is one of a document. */
  readonly fix?: InlineFix;
}

/** The quick fixes that a diagnostic of a document can offer in the Problems tab (item 255). */
export type InlineFix =
  | { readonly kind: 'declare-variant'; readonly style: string; readonly mark: string }
  | { readonly kind: 'reference-path'; readonly href: string; readonly replacement: string };

/**
 * A new place for a thread, from the passage selected in the editor (item 254): what the sentence
 * of the place in the review document says.
 */
export interface ThreadPlaceView {
  readonly anchor: string;
  readonly kind: 'heading' | 'table' | 'block';
  readonly name?: string;
  readonly under?: string;
  readonly position?: NonNullable<ReviewThreadView['position']>;
  readonly quote: string;
}

/**
 * A thread of a review document of the open document (ADR 0086), as the host read it back from the
 * layout of ADR 0084: what the editor needs to place it, and what a card shows.
 */
export interface ReviewThreadView {
  /** Unique among the threads sent: the review document and the heading of the thread. */
  readonly key: string;
  /** The review document, relative to the project root. */
  readonly review: string;
  readonly headingId?: string;
  readonly title: string;
  readonly anchor?: string;
  readonly position?:
    | { readonly kind: 'under' | 'after'; readonly paragraph: number }
    | { readonly kind: 'cell'; readonly row: number; readonly column: number };
  readonly quote?: { readonly start: string; readonly end?: string };
  readonly status: 'open' | 'resolved';
  /** A change made in the file in Word, listed and never applied (ADR 0084). */
  readonly change?: true;
  /** The durable ID of the Word comment that starts the thread. */
  readonly wordComment?: string;
  readonly comments: readonly {
    readonly author: string;
    readonly time: string;
    readonly text: string;
    readonly reactions: readonly string[];
  }[];
  readonly notes: readonly string[];
}

export type HostMessage =
  /**
   * Starts the editor with a document, the stylesheet, the defaults of the project, which the
   * sheet needs for the values of the header and the cover, and the IDs of the other documents.
   */
  | {
      readonly type: 'init';
      readonly documentText: string;
      readonly stylesheetText: string;
      readonly defaults: Defaults;
      readonly usedIds: readonly string[];
      readonly projectReady: boolean;
      readonly fields?: readonly MetadataField[];
      readonly linkSchemes?: Readonly<Record<string, string>>;
      /** The sets of data for the views (ADR 0111), when the project is read already. */
      readonly dataSets?: readonly DataSetView[];
      /** The record types of the project, for its forms (ADR 0113). */
      readonly recordTypes?: readonly RecordTypeView[];
      /** The document types with records in their sections (ADR 0118). */
      readonly records?: readonly RecordsView[];
    }
  | { readonly type: 'record-types'; readonly types: readonly RecordTypeView[] }
  | { readonly type: 'records'; readonly records: readonly RecordsView[] }
  | { readonly type: 'link-schemes'; readonly schemes: Readonly<Record<string, string>> }
  | { readonly type: 'metadata-fields'; readonly fields?: readonly MetadataField[] }
  | {
      readonly type: 'metadata-result';
      readonly ok: boolean;
      readonly message: string;
      readonly text: string;
    }
  | {
      readonly type: 'project-ready';
      readonly usedIds: readonly string[];
      /** The sets of data for the views (ADR 0111). */
      readonly dataSets?: readonly DataSetView[];
    }
  /**
   * The document changed in another way, for example by Git or in the text editor. The blocks that
   * are new or different are marked unless `mark` is false, as for an undo or a redo (ADR 0062).
   */
  | { readonly type: 'external-text'; readonly text: string; readonly mark?: boolean }
  | { readonly type: 'stylesheet'; readonly text: string }
  /**
   * The images of the covers and title blocks as data URLs, by their path in the project (ADR 0089,
   * ADR 0090), sent after `init` and again when they change.
   */
  | {
      readonly type: 'images';
      readonly images: Readonly<Record<string, string>>;
      /** The images that failed the check, left out; the others are shown. */
      readonly dropped?: readonly DroppedImage[];
    }
  /**
   * The images of the figures of the document as data URLs, by the `src` of each figure (ADR
   * 0102), sent once the project is loaded and again when they change.
   */
  | {
      readonly type: 'figure-images';
      readonly images: Readonly<Record<string, string>>;
      /** The images that failed the check, left out; the others are shown. */
      readonly dropped?: readonly DroppedImage[];
    }
  | { readonly type: 'defaults'; readonly defaults: Defaults }
  | { readonly type: 'used-ids'; readonly ids: readonly string[] }
  /** Scroll to a top-level block of the document and put the cursor at its start. */
  /** Scrolls to a top-level block, or to a row of the body of the table there (ADR 0121). */
  | { readonly type: 'reveal'; readonly block: number; readonly row?: number }
  /** Time each measured action this many times, without sending the changes (ADR 0101). */
  | { readonly type: 'measure-actions'; readonly runs: number }
  /** Open the list of headings for a reference, as the toolbar button does (ADR 0069). */
  | { readonly type: 'make-reference' }
  /** Open the style editor at the style of the block at the cursor, as the top bar does (ADR 0107). */
  | { readonly type: 'edit-styles' }
  /** Change the zoom of the page, as the status bar asks (ADR 0106). */
  | { readonly type: 'zoom'; readonly request: ZoomRequestView }
  /** Collapse or expand the section at the cursor, or all of them (ADR 0125). */
  | { readonly type: 'sections'; readonly action: SectionActionView }
  | { readonly type: 'navigation-finished' }
  /** The project's sets of data, read and checked, for the views (ADR 0111); again when they change. */
  | { readonly type: 'data-sets'; readonly sets: readonly DataSetView[] }
  /**
   * The image picked for a figure (ADR 0102), in the project now: its `src` from the document, and
   * the picture as a data URL to show it at once.
   */
  | {
      readonly type: 'figure-image';
      readonly purpose: FigurePurpose;
      readonly src: string;
      readonly url: string;
    }
  /** Where the styles are used, sent after `init` and again when it changes. */
  /** What the checks say about this document, sent after `init` and again when it changes. */
  | { readonly type: 'diagnostics'; readonly diagnostics: readonly InlineDiagnostic[] }
  | { readonly type: 'review-threads'; readonly threads: readonly ReviewThreadView[] }
  /** A resolve or reopen of the thread is over, whether it was made or not. */
  | { readonly type: 'thread-status-done'; readonly key: string }
  /** Where the review round of the document stands (ADR 0088), sent again when that changes. */
  | {
      readonly type: 'review-round';
      readonly status: ReviewRoundView;
      /** The review folder, as the person reads it; absent when none is remembered. */
      readonly folder?: string;
    }
  /** A push or pull that the review buttons asked for is over, whether it was made or not. */
  | { readonly type: 'review-done' }
  /**
   * The answer to `declare-variant`. On success the stylesheet message with the change came before
   * it, so the command that was refused can be tried again.
   */
  | { readonly type: 'declared'; readonly ok: boolean; readonly message: string }
  /** The file cannot be edited visually, and why. */
  | {
      readonly type: 'refused';
      readonly title: string;
      readonly reasons: readonly Reason[];
      /** Whether the file can be made canonical and then taken. */
      readonly canFormat: boolean;
    };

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
  | { readonly type: 'metadata-change'; readonly before: string; readonly text: string }
  | { readonly type: 'open-project' }
  /** Follow an in-project reference to its target. */
  | { readonly type: 'follow-reference'; readonly target: string }
  /** Opens where a record that a view shows is (ADR 0111). */
  | ({ readonly type: 'open-record' } & RecordSourceView)
  /** Opens the data editor at a set or a record type (ADR 0114), with Back to document. */
  | { readonly type: 'open-data-editor'; readonly set?: string; readonly recordType?: string }
  /** Adds a field to a record type from a line of a record, at its place (ADR 0127). */
  | {
      readonly type: 'add-record-field';
      readonly recordType: string;
      readonly name: string;
      readonly guess: FieldGuess;
      readonly at: number;
    }
  /**
   * Create data set (ADR 0127): makes a record type, document type and set of the name in
   * `stanza.yaml`, saves it, then gives the document its type and the headings their keys.
   */
  | {
      readonly type: 'create-data-set';
      readonly name: string;
      readonly level: number;
      readonly prefix: string;
    }
  | { readonly type: 'format' }
  /** Updates the paths of the links to `href` that moved, as the quick fix of the check does. */
  | { readonly type: 'fix-reference-path'; readonly href: string }
  /** The person editing allows a mark in a paragraph style (ADR 0026). The host checks both. */
  | { readonly type: 'declare-variant'; readonly style: string; readonly mark: string }
  /**
   * Opens the style editor on the stylesheet of the project, at a style when one is given, and at
   * the cell of a mark of that style in the marks grid when a mark is given (ADR 0107).
   */
  | {
      readonly type: 'edit-styles';
      readonly style?: {
        readonly kind: 'paragraph-style' | 'table-style' | 'break-style';
        readonly name: string;
      };
      readonly mark?: VariantMark;
      /** The text of the block the person came from, which the style's sample shows (ADR 0107). */
      readonly text?: string;
    }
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
  /** Ask for a PNG or JPEG for a new figure, or for the selected one (ADR 0102). */
  | { readonly type: 'pick-figure-image'; readonly purpose: FigurePurpose }
  /** The zoom the page is shown at, for the status bar (ADR 0106): the setting and its percent. */
  | { readonly type: 'zoom-shown'; readonly zoom: ZoomSettingView; readonly percent: number }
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

/** The zoom of the page: a step in percent, or the width of the pane (ADR 0106). */
export type ZoomSettingView = number | 'fit';
/** What the status bar asks of the zoom: a setting, or a step in or out. */
export type ZoomRequestView = ZoomSettingView | 'in' | 'out';

/** The steps of the zoom, in percent. */
export const ZOOM_PERCENTS: readonly number[] = [50, 75, 100, 125, 150, 200];

const isZoomSetting = (value: unknown): value is ZoomSettingView =>
  value === 'fit' || (typeof value === 'number' && ZOOM_PERCENTS.includes(value));

/** What an image is picked for: a new figure, or in place of the image of the selected one. */
export type FigurePurpose = 'insert' | 'replace';

const isFigurePurpose = (value: unknown): value is FigurePurpose =>
  value === 'insert' || value === 'replace';

/** Where the review round of a document stands, as `reviewRoundStatus` in `project` gives it. */
export type ReviewRoundView =
  | { readonly kind: 'not-pushed' }
  | { readonly kind: 'not-this-document'; readonly message: string }
  | { readonly kind: 'unpulled'; readonly comments: number; readonly savedAt: string }
  | { readonly kind: 'changed' }
  | { readonly kind: 'current' };

function parseReviewRound(value: unknown): ReviewRoundView | undefined {
  if (!isRecord(value)) return undefined;
  switch (value['kind']) {
    case 'not-pushed':
    case 'changed':
    case 'current':
      return { kind: value['kind'] };
    case 'not-this-document': {
      const message = value['message'];
      return typeof message === 'string' ? { kind: 'not-this-document', message } : undefined;
    }
    case 'unpulled': {
      const { comments, savedAt } = value;
      return typeof comments === 'number' &&
        Number.isInteger(comments) &&
        comments >= 0 &&
        typeof savedAt === 'string'
        ? { kind: 'unpulled', comments, savedAt }
        : undefined;
    }
    default:
      return undefined;
  }
}

/** A style or mark name is short, whatever it is. */
const MAX_NAME_LENGTH = 200;

/** A document larger than this is not a document of this tool. */
export const MAX_TEXT_LENGTH = 20_000_000;

/** A PNG or JPEG as a data URL, which the policy of the webview allows as an image. */
const IMAGE_DATA_URL = /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]*={0,2}$/;

/** An SVG as a data URL: the stored picture of a diagram (ADR 0104). */
const SVG_DATA_URL = /^data:image\/svg\+xml;base64,[A-Za-z0-9+/]*={0,2}$/;

/**
 * The key of a diagram's picture among the figure images, `diagramImageKey` of core, which this
 * file may not import.
 */
const DIAGRAM_KEY = /^mermaid:[0-9a-hjkmnp-tv-z]{10}$/;

/** An image the webview left out of a message, and why. */
export interface DroppedImage {
  readonly key: string;
  readonly reason: string;
}

/** What a webview says of the images it left out, for a notice and its console. */
export const droppedImagesText = (dropped: readonly DroppedImage[]): string =>
  `${dropped.length === 1 ? 'A picture was' : `${String(dropped.length)} pictures were`} not shown: ${dropped
    .map(({ key, reason }) => `${key.length > 80 ? `${key.slice(0, 80)}…` : key} (${reason})`)
    .join('; ')}.`;

/** The images of a message that the webview takes, and those it left out. */
export interface ParsedImages {
  readonly images: Readonly<Record<string, string>>;
  readonly dropped: readonly DroppedImage[];
}

/**
 * The images of a message by path, each a data URL of a PNG or JPEG; with `diagrams`, the picture
 * of a diagram, by its key, is an SVG (ADR 0104). Each image is checked on its own: one that fails
 * is left out and named in `dropped`, and the others are kept, so that one bad picture does not
 * hide them all. Undefined when the value is not a set of images at all.
 */
export function parseImages(value: unknown, diagrams = false): ParsedImages | undefined {
  if (!isRecord(value)) return undefined;
  const images: Record<string, string> = {};
  const dropped: DroppedImage[] = [];
  let length = 0;
  for (const [key, url] of Object.entries(value)) {
    const svg = diagrams && DIAGRAM_KEY.test(key);
    if (typeof url !== 'string' || !(svg ? SVG_DATA_URL : IMAGE_DATA_URL).test(url)) {
      dropped.push({ key, reason: `it is not a data URL of ${svg ? 'an SVG' : 'a PNG or JPEG'}` });
    } else if (length + url.length > MAX_TEXT_LENGTH) {
      dropped.push({ key, reason: 'the images together are too large' });
    } else {
      length += url.length;
      images[key] = url;
    }
  }
  return { images, dropped };
}

/** The ID of a block (ADR 0024), as `isNodeId` of core checks it. */
const NODE_ID = /^[0-9a-hjkmnp-tv-z]{10}$/;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The message from the webview, or undefined for anything else. */
export function parseWebviewMessage(value: unknown): WebviewMessage | undefined {
  if (!isRecord(value)) return undefined;
  switch (value['type']) {
    case 'ready':
    case 'format':
    case 'open-as-text':
    case 'open-project':
    case 'review-pull':
    case 'open-review-folder':
    case 'export-docx':
      return { type: value['type'] };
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
    case 'add-record-field': {
      const { recordType, name, guess, at } = value;
      const word = (found: unknown): found is string =>
        typeof found === 'string' && found.length > 0 && found.length <= MAX_NAME_LENGTH;
      if (!word(recordType) || !word(name)) return undefined;
      if (!FIELD_GUESSES.some((each) => each === guess)) return undefined;
      if (typeof at !== 'number' || !Number.isInteger(at) || at < 0) return undefined;
      return { type: 'add-record-field', recordType, name, guess: guess as FieldGuess, at };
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
      if (typeof prefix !== 'string' || !/^[A-Za-z]{1,20}-?$/.test(prefix)) return undefined;
      return { type: 'create-data-set', name, level, prefix };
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
    case 'edit-styles': {
      const style = value['style'];
      // The text of a sample is one line (ADR 0107).
      const MAX_STYLE_TEXT = 500;
      if (style === undefined) return { type: 'edit-styles' };
      if (!isRecord(style)) return undefined;
      const { kind, name } = style;
      if (kind !== 'paragraph-style' && kind !== 'table-style' && kind !== 'break-style') {
        return undefined;
      }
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
    default:
      return undefined;
  }
}

/** The actions that the measurement of ADR 0101 times. */
export const MEASURED_ACTIONS = ['type', 'enter', 'style', 'strong'] as const;
export type MeasuredAction = (typeof MEASURED_ACTIONS)[number];
export type ActionTimings = Readonly<Record<MeasuredAction, readonly number[]>>;
export type ActionCounts = Readonly<Record<MeasuredAction, number>>;

/** A part of the start of the webview and how long it took, in milliseconds (ADR 0101). */
export interface StartupStep {
  readonly name: string;
  readonly ms: number;
}

const MAX_STARTUP_STEPS = 50;

function parseSteps(value: unknown): readonly StartupStep[] | undefined {
  if (!Array.isArray(value) || value.length > MAX_STARTUP_STEPS) return undefined;
  const steps: StartupStep[] = [];
  for (const item of value) {
    if (!isRecord(item)) return undefined;
    const { name, ms } = item;
    if (typeof name !== 'string' || name.length > 100) return undefined;
    if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return undefined;
    steps.push({ name, ms });
  }
  return steps;
}

function parseActionCounts(value: unknown): ActionCounts | undefined {
  if (!isRecord(value)) return undefined;
  const counts: Partial<Record<MeasuredAction, number>> = {};
  for (const action of MEASURED_ACTIONS) {
    const count = value[action];
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) return undefined;
    counts[action] = count;
  }
  return counts as ActionCounts;
}

const MAX_MEASURE_RUNS = 1000;

function parseActionTimings(value: unknown): ActionTimings | undefined {
  if (!isRecord(value)) return undefined;
  const timings: Partial<Record<MeasuredAction, readonly number[]>> = {};
  for (const action of MEASURED_ACTIONS) {
    const list = value[action];
    if (
      !Array.isArray(list) ||
      list.length > MAX_MEASURE_RUNS ||
      !list.every((item) => typeof item === 'number' && Number.isFinite(item) && item >= 0)
    )
      return undefined;
    timings[action] = list as number[];
  }
  return timings as ActionTimings;
}

const isStringList = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

function isReason(value: unknown): value is Reason {
  return (
    isRecord(value) &&
    typeof value['message'] === 'string' &&
    (value['line'] === undefined || typeof value['line'] === 'number')
  );
}

function parseInlineDiagnostic(value: unknown): InlineDiagnostic | undefined {
  if (!isRecord(value)) return undefined;
  const { severity, code, message, path, nodeId } = value;
  if (severity !== 'error' && severity !== 'warning' && severity !== 'info') return undefined;
  if (typeof code !== 'string' || typeof message !== 'string') return undefined;
  if (path !== undefined && typeof path !== 'string') return undefined;
  if (nodeId !== undefined && typeof nodeId !== 'string') return undefined;
  const fix = parseInlineFix(value['fix']);
  if (fix === 'invalid') return undefined;
  return {
    severity,
    code,
    message,
    ...(path !== undefined ? { path } : {}),
    ...(nodeId !== undefined ? { nodeId } : {}),
    ...(fix !== undefined ? { fix } : {}),
  };
}

function parseInlineFix(value: unknown): InlineFix | undefined | 'invalid' {
  if (value === undefined) return undefined;
  if (!isRecord(value)) return 'invalid';
  const { kind, style, mark, href, replacement } = value;
  if (kind === 'declare-variant' && typeof style === 'string' && typeof mark === 'string') {
    return { kind, style, mark };
  }
  if (kind === 'reference-path' && typeof href === 'string' && typeof replacement === 'string') {
    return { kind, href, replacement };
  }
  return 'invalid';
}

/** The defaults of a project, or undefined when they are not of that shape. */
function parseDefaults(value: unknown): Defaults | undefined {
  if (!isRecord(value)) return undefined;
  const { classification, authors, pageTemplate } = value;
  if (classification !== undefined && typeof classification !== 'string') return undefined;
  if (authors !== undefined && !isStringList(authors)) return undefined;
  if (pageTemplate !== undefined && typeof pageTemplate !== 'string') return undefined;
  return {
    ...(classification !== undefined ? { classification } : {}),
    ...(authors !== undefined ? { authors } : {}),
    ...(pageTemplate !== undefined ? { pageTemplate } : {}),
  };
}

function parseMetadataFields(value: unknown): readonly MetadataField[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const result: MetadataField[] = [];
  const names = new Set<string>();
  for (const field of value as unknown[]) {
    if (!isRecord(field)) return undefined;
    const { name, type, required, label } = field;
    if (typeof name !== 'string' || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)) return undefined;
    if (names.has(name) || (type !== 'string' && type !== 'list')) return undefined;
    if (typeof required !== 'boolean' || (label !== undefined && typeof label !== 'string'))
      return undefined;
    names.add(name);
    result.push({ name, type, required, ...(label !== undefined ? { label } : {}) });
  }
  return result;
}

function parseLinkSchemes(value: unknown): Readonly<Record<string, string>> | undefined {
  if (!isRecord(value)) return undefined;
  const entries: [string, string][] = [];
  for (const [name, template] of Object.entries(value)) {
    if (typeof template !== 'string') return undefined;
    entries.push([name, template]);
  }
  return Object.fromEntries(entries);
}

const isString = (value: unknown): value is string => typeof value === 'string';
const isStrings = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every(isString);
const isPositive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

function parsePosition(value: unknown): ReviewThreadView['position'] | 'invalid' {
  if (value === undefined) return undefined;
  if (!isRecord(value)) return 'invalid';
  const { kind, paragraph, row, column } = value;
  if ((kind === 'under' || kind === 'after') && isPositive(paragraph)) return { kind, paragraph };
  if (kind === 'cell' && isPositive(row) && isPositive(column)) return { kind, row, column };
  return 'invalid';
}

/** The longest quote of a place: 200 characters, or both ends of 100 and the ellipsis. */
const MAX_QUOTE_LENGTH = 201;
/** The longest text of a heading named in a place. */
const MAX_PLACE_NAME_LENGTH = 2000;

/** A new place from the webview, or undefined when it is not one. */
function parseThreadPlace(value: unknown): ThreadPlaceView | undefined {
  if (!isRecord(value)) return undefined;
  const { anchor, kind, name, under, quote } = value;
  if (!isString(anchor) || !/^[0-9a-z]{10}$/.test(anchor)) return undefined;
  if (kind !== 'heading' && kind !== 'table' && kind !== 'block') return undefined;
  const short = (text: unknown): boolean =>
    text === undefined || (isString(text) && text.length <= MAX_PLACE_NAME_LENGTH);
  if (!short(name) || !short(under)) return undefined;
  if (!isString(quote) || quote.trim() === '' || quote.length > MAX_QUOTE_LENGTH) return undefined;
  const position = parsePosition(value['position']);
  if (position === 'invalid') return undefined;
  return {
    anchor,
    kind,
    ...(isString(name) ? { name } : {}),
    ...(isString(under) ? { under } : {}),
    ...(position !== undefined ? { position } : {}),
    quote,
  };
}

/** A thread as the host sent it, or undefined when it is not one. */
export function parseReviewThread(value: unknown): ReviewThreadView | undefined {
  if (!isRecord(value)) return undefined;
  const { key, review, headingId, title, anchor, quote, status, comments, notes, wordComment } =
    value;
  if (wordComment !== undefined && !isString(wordComment)) return undefined;
  if (value['change'] !== undefined && value['change'] !== true) return undefined;
  if (!isString(key) || !isString(review) || !isString(title)) return undefined;
  if (status !== 'open' && status !== 'resolved') return undefined;
  if (headingId !== undefined && !isString(headingId)) return undefined;
  if (anchor !== undefined && !isString(anchor)) return undefined;
  const position = parsePosition(value['position']);
  if (position === 'invalid') return undefined;
  if (quote !== undefined) {
    if (!isRecord(quote) || !isString(quote['start'])) return undefined;
    if (quote['end'] !== undefined && !isString(quote['end'])) return undefined;
  }
  if (!Array.isArray(comments) || !isStrings(notes)) return undefined;
  const read = comments.map((c: unknown) =>
    isRecord(c) &&
    isString(c['author']) &&
    isString(c['time']) &&
    isString(c['text']) &&
    isStrings(c['reactions'])
      ? { author: c['author'], time: c['time'], text: c['text'], reactions: c['reactions'] }
      : undefined,
  );
  if (read.some((c) => c === undefined)) return undefined;
  return {
    key,
    review,
    ...(headingId !== undefined ? { headingId } : {}),
    title,
    ...(anchor !== undefined ? { anchor } : {}),
    ...(position !== undefined ? { position } : {}),
    ...(isRecord(quote) && isString(quote['start'])
      ? {
          quote: {
            start: quote['start'],
            ...(isString(quote['end']) ? { end: quote['end'] } : {}),
          },
        }
      : {}),
    status,
    ...(value['change'] === true ? { change: true as const } : {}),
    ...(wordComment !== undefined ? { wordComment } : {}),
    comments: read.filter((c) => c !== undefined),
    notes,
  };
}

/** The message from the host, or undefined for anything else, such as a message of a page. */
export function parseHostMessage(value: unknown): HostMessage | undefined {
  if (!isRecord(value)) return undefined;
  switch (value['type']) {
    case 'init': {
      const { documentText, stylesheetText, usedIds, projectReady } = value;
      if (typeof documentText !== 'string' || typeof stylesheetText !== 'string') return undefined;
      if (!isStringList(usedIds) || typeof projectReady !== 'boolean') return undefined;
      const defaults = parseDefaults(value['defaults']);
      if (defaults === undefined) return undefined;
      const fields = parseMetadataFields(value['fields']);
      if (value['fields'] !== undefined && fields === undefined) return undefined;
      const linkSchemes = parseLinkSchemes(value['linkSchemes']);
      if (value['linkSchemes'] !== undefined && linkSchemes === undefined) return undefined;
      const dataSets: unknown = value['dataSets'];
      if (dataSets !== undefined && !(Array.isArray(dataSets) && dataSets.every(isDataSetView))) {
        return undefined;
      }
      const recordTypes = parseRecordTypes(value['recordTypes']);
      if (value['recordTypes'] !== undefined && recordTypes === undefined) return undefined;
      const records = parseRecords(value['records']);
      if (value['records'] !== undefined && records === undefined) return undefined;
      return {
        type: 'init',
        documentText,
        stylesheetText,
        defaults,
        usedIds,
        projectReady,
        ...(fields !== undefined ? { fields } : {}),
        ...(linkSchemes !== undefined ? { linkSchemes } : {}),
        ...(dataSets !== undefined ? { dataSets: dataSets as DataSetView[] } : {}),
        ...(recordTypes !== undefined ? { recordTypes } : {}),
        ...(records !== undefined ? { records } : {}),
      };
    }
    case 'records': {
      const records = parseRecords(value['records']);
      return records === undefined ? undefined : { type: 'records', records };
    }
    case 'record-types': {
      const types = parseRecordTypes(value['types']);
      return types === undefined ? undefined : { type: 'record-types', types };
    }
    case 'link-schemes': {
      const schemes = parseLinkSchemes(value['schemes']);
      return schemes === undefined ? undefined : { type: 'link-schemes', schemes };
    }
    case 'metadata-fields': {
      const fields = parseMetadataFields(value['fields']);
      if (value['fields'] !== undefined && fields === undefined) return undefined;
      return { type: 'metadata-fields', ...(fields !== undefined ? { fields } : {}) };
    }
    case 'metadata-result': {
      const { ok, message, text } = value;
      return typeof ok === 'boolean' &&
        typeof message === 'string' &&
        typeof text === 'string' &&
        text.length <= MAX_TEXT_LENGTH
        ? { type: 'metadata-result', ok, message, text }
        : undefined;
    }
    case 'project-ready': {
      const { usedIds, dataSets } = value;
      if (!isStringList(usedIds)) return undefined;
      if (dataSets === undefined) return { type: 'project-ready', usedIds };
      return Array.isArray(dataSets) && dataSets.every(isDataSetView)
        ? { type: 'project-ready', usedIds, dataSets: dataSets as DataSetView[] }
        : undefined;
    }
    case 'defaults': {
      const defaults = parseDefaults(value['defaults']);
      return defaults === undefined ? undefined : { type: 'defaults', defaults };
    }
    case 'external-text': {
      const { text, mark } = value;
      if (typeof text !== 'string' || (mark !== undefined && typeof mark !== 'boolean')) {
        return undefined;
      }
      return { type: 'external-text', text, ...(mark !== undefined ? { mark } : {}) };
    }
    case 'stylesheet': {
      const text = value['text'];
      return typeof text === 'string' ? { type: value['type'], text } : undefined;
    }
    case 'images':
    case 'figure-images': {
      // Only figures have diagrams among them.
      const parsed = parseImages(value['images'], value['type'] === 'figure-images');
      if (parsed === undefined) return undefined;
      return {
        type: value['type'],
        images: parsed.images,
        ...(parsed.dropped.length > 0 ? { dropped: parsed.dropped } : {}),
      };
    }
    case 'used-ids': {
      const ids = value['ids'];
      return isStringList(ids) ? { type: 'used-ids', ids } : undefined;
    }
    case 'measure-actions': {
      const runs = value['runs'];
      return typeof runs === 'number' &&
        Number.isInteger(runs) &&
        runs > 0 &&
        runs <= MAX_MEASURE_RUNS
        ? { type: 'measure-actions', runs }
        : undefined;
    }
    case 'reveal': {
      const block = value['block'];
      const row = value['row'];
      const counts = (n: unknown): n is number =>
        typeof n === 'number' && Number.isInteger(n) && n >= 0;
      if (!counts(block) || (row !== undefined && !counts(row))) return undefined;
      return { type: 'reveal', block, ...(row !== undefined ? { row } : {}) };
    }
    case 'make-reference':
      return { type: 'make-reference' };
    case 'edit-styles':
      return { type: 'edit-styles' };
    case 'zoom': {
      const request = value['request'];
      return request === 'in' || request === 'out' || isZoomSetting(request)
        ? { type: 'zoom', request }
        : undefined;
    }
    case 'sections': {
      const action = value['action'];
      return typeof action === 'string' && (SECTION_ACTIONS as readonly string[]).includes(action)
        ? { type: 'sections', action: action as SectionActionView }
        : undefined;
    }
    case 'navigation-finished':
      return { type: 'navigation-finished' };
    case 'data-sets': {
      const sets = value['sets'];
      return Array.isArray(sets) && sets.every(isDataSetView)
        ? { type: 'data-sets', sets: sets as DataSetView[] }
        : undefined;
    }
    case 'figure-image': {
      const { purpose, src, url } = value;
      return isFigurePurpose(purpose) &&
        typeof src === 'string' &&
        src.length <= MAX_TEXT_LENGTH &&
        typeof url === 'string' &&
        parseImages({ [src]: url })?.dropped.length === 0
        ? { type: 'figure-image', purpose, src, url }
        : undefined;
    }
    case 'diagnostics': {
      const list = value['diagnostics'];
      if (!Array.isArray(list)) return undefined;
      const diagnostics: InlineDiagnostic[] = [];
      for (const item of list as unknown[]) {
        const parsed = parseInlineDiagnostic(item);
        if (parsed === undefined) return undefined;
        diagnostics.push(parsed);
      }
      return { type: 'diagnostics', diagnostics };
    }
    case 'review-threads': {
      const list = value['threads'];
      if (!Array.isArray(list)) return undefined;
      const threads = list.map(parseReviewThread);
      return threads.some((t) => t === undefined)
        ? undefined
        : { type: 'review-threads', threads: threads.filter((t) => t !== undefined) };
    }
    case 'thread-status-done': {
      const key = value['key'];
      return typeof key === 'string' ? { type: 'thread-status-done', key } : undefined;
    }
    case 'review-round': {
      const status = parseReviewRound(value['status']);
      const folder = value['folder'];
      if (status === undefined || (folder !== undefined && typeof folder !== 'string')) {
        return undefined;
      }
      return { type: 'review-round', status, ...(folder !== undefined ? { folder } : {}) };
    }
    case 'review-done':
      return { type: 'review-done' };
    case 'declared': {
      const { ok, message } = value;
      if (typeof ok !== 'boolean' || typeof message !== 'string') return undefined;
      return { type: 'declared', ok, message };
    }
    case 'refused': {
      const { title, reasons, canFormat } = value;
      if (typeof title !== 'string' || typeof canFormat !== 'boolean') return undefined;
      if (!Array.isArray(reasons) || !reasons.every(isReason)) return undefined;
      return { type: 'refused', title, reasons, canFormat };
    }
    default:
      return undefined;
  }
}

/** Where a record is, as the webview names it: a path inside the project, a block, a line. */
function parseRecordSource(value: Record<string, unknown>): RecordSourceView | undefined {
  const { path, nodeId, line } = value;
  if (
    typeof path !== 'string' ||
    path.length === 0 ||
    path.length > MAX_NAME_LENGTH * 10 ||
    /^(?:[\\/]|[A-Za-z]:)/.test(path) ||
    path.split(/[\\/]/).includes('..')
  ) {
    return undefined;
  }
  if (nodeId !== undefined && (typeof nodeId !== 'string' || !NODE_ID.test(nodeId))) {
    return undefined;
  }
  if (line !== undefined && (typeof line !== 'number' || !Number.isInteger(line) || line < 1)) {
    return undefined;
  }
  return {
    path,
    ...(nodeId !== undefined ? { nodeId } : {}),
    ...(line !== undefined ? { line } : {}),
  };
}

const isValueType = (value: unknown): boolean => {
  if (!isRecord(value)) return false;
  switch (value['kind']) {
    case 'text':
    case 'rich-text':
    case 'number':
    case 'yes-no':
      return true;
    case 'choice':
      return isStringList(value['values']);
    case 'date':
      return typeof value['month'] === 'boolean';
    case 'reference':
      return typeof value['to'] === 'string';
    default:
      return false;
  }
};

const isRecordField = (value: unknown): boolean =>
  isRecord(value) &&
  typeof value['name'] === 'string' &&
  typeof value['label'] === 'string' &&
  typeof value['required'] === 'boolean' &&
  isRecord(value['type']) &&
  (value['type']['kind'] === 'list'
    ? isValueType(value['type']['of'])
    : isValueType(value['type']));

/** A set of data as the host sends it: checked in shape, since the webview draws from it. */
/** A record type as the host sends it, for views and forms (ADRs 0111, 0113). */
const isRecordTypeView = (type: unknown): boolean =>
  isRecord(type) &&
  typeof type['name'] === 'string' &&
  typeof type['label'] === 'string' &&
  (type['key'] === undefined || typeof type['key'] === 'string') &&
  Array.isArray(type['fields']) &&
  type['fields'].every(isRecordField);

/** The record types of the project, or undefined when the value is not a list of them. */
const parseRecordTypes = (value: unknown): RecordTypeView[] | undefined =>
  Array.isArray(value) && value.every(isRecordTypeView) ? (value as RecordTypeView[]) : undefined;

const isLevel = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 6;

function isRecordsView(value: unknown): value is RecordsView {
  if (!isRecord(value)) return false;
  const { documentType, recordType, level, body, group, named, keys } = value;
  return (
    typeof documentType === 'string' &&
    typeof recordType === 'string' &&
    isLevel(level) &&
    (body === undefined || typeof body === 'string') &&
    (group === undefined ||
      (isRecord(group) && isLevel(group['level']) && typeof group['field'] === 'string')) &&
    isStringList(named) &&
    isStringList(keys)
  );
}

/** The document types with records in their sections, or undefined when the value is not that. */
const parseRecords = (value: unknown): RecordsView[] | undefined =>
  Array.isArray(value) && value.every(isRecordsView) ? value : undefined;

function isDataSetView(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const { name, catalogued, hasErrors, type, records } = value;
  return (
    typeof name === 'string' &&
    typeof catalogued === 'boolean' &&
    typeof hasErrors === 'boolean' &&
    isRecordTypeView(type) &&
    Array.isArray(records) &&
    records.every(
      (record: unknown) =>
        isRecord(record) &&
        (record['key'] === undefined || typeof record['key'] === 'string') &&
        isRecord(record['values']) &&
        Object.values(record['values']).every(
          (field) => typeof field === 'string' || isStringList(field),
        ),
    )
  );
}
