/**
 * The messages from the extension host to the document editor's webview, and their parser, which
 * the webview runs on what it receives.
 */
import { type Reason, isReason } from '../common-protocol.js';
import { NODE_ID, isPositive, isRecord, isStringList } from './checks.js';
import { type DroppedImage, parseDropped, parseImages } from './images.js';
import {
  type InReviewView,
  type ReviewPlaceView,
  type ReviewRoundView,
  type ReviewThreadView,
  parseInReview,
  parseReviewPlace,
  parseReviewRound,
  parseReviewThread,
} from './review.js';
import {
  type DataPlaceView,
  type DataSetView,
  type RecordFormView,
  type RecordTypeView,
  type RecordValueOutcome,
  type RecordsView,
  isDataPlaceView,
  isDataSetView,
  parseRecordFormView,
  parseRecordValueOutcome,
  parseRecordTypes,
  parseRecords,
} from './records.js';
import { MAX_MEASURE_RUNS } from './measure.js';
import {
  type Defaults,
  type FigurePurpose,
  type InlineDiagnostic,
  MAX_TEXT_LENGTH,
  type MetadataField,
  SECTION_ACTIONS,
  type SectionActionView,
  type ZoomRequestView,
  isFigurePurpose,
  isZoomSetting,
  isStyleFamily,
  type StyleFamilyView,
  parseDefaults,
  parseInlineDiagnostic,
  parseLinkSchemes,
  parseMetadataFields,
} from './document.js';

/**
 * The headings of another document of the project, as plain data (B-125): what core's
 * `OtherDocumentHeadings` holds, for the list of references.
 */
export interface OtherDocumentHeadings {
  readonly path: string;
  readonly title: string;
  readonly headings: readonly {
    readonly id: string;
    readonly kind: 'heading';
    readonly level: 1 | 2 | 3 | 4 | 5 | 6;
    readonly text: string;
    readonly number?: string;
  }[];
  /** The captions of its figures and tables, for references that show them (ADR 0178). */
  readonly captions?: readonly { readonly id: string; readonly text: string }[];
}

/** The longest version or date a build value may be. */
const MAX_BUILD_VALUE = 200;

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
      /** The hints dismissed in this document, by their keys, as this person's workspace keeps them (ADR 0132). */
      readonly dismissedHints?: readonly string[];
      /** Whether this person has Show keys on (ADR 0145). */
      readonly showKeys?: true;
      /** Whether this person has hidden the author comments (ADR 0192). */
      readonly hideAuthorComments?: true;
      /** The sections this person folded in the Properties tab, by kind (ADR 0167). */
      readonly foldedSections?: readonly string[];
      /**
       * The kinds of hint that came since this person last opened the document with Stanza, and
       * the version now, which the Hints tab says once (ADR 0152).
       */
      readonly newHints?: { readonly version: string; readonly kinds: readonly string[] };
      /** The headings of the other documents, when the project is read already (B-125). */
      readonly otherHeadings?: readonly OtherDocumentHeadings[];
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
      /** The headings of the other documents, for the list of references (B-125). */
      readonly otherHeadings?: readonly OtherDocumentHeadings[];
    }
  /**
   * The document changed in another way, for example by Git or in the text editor. The blocks that
   * are new or different are marked unless `mark` is false, as for an undo or a redo (ADR 0062). The
   * cursor goes to the change (ADR 0056), or stays in its text with `cursor: 'stay'` (ADR 0202).
   */
  | {
      readonly type: 'external-text';
      readonly text: string;
      readonly mark?: boolean;
      readonly cursor?: 'stay';
    }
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
      /** The images the host left out, or that failed the check (B-250); the others are shown. */
      readonly dropped?: readonly DroppedImage[];
    }
  | { readonly type: 'defaults'; readonly defaults: Defaults }
  | { readonly type: 'used-ids'; readonly ids: readonly string[] }
  /** The headings of the other documents of the project, for the list of references (B-125). */
  | { readonly type: 'other-headings'; readonly documents: readonly OtherDocumentHeadings[] }
  /** The version and the date a build would give the tokens, from Git (ADR 0153). */
  | {
      readonly type: 'build-values';
      readonly values: { readonly version?: string; readonly date?: string };
    }
  /** Scroll to a top-level block of the document and put the cursor at its start. */
  /** Scrolls to a top-level block, or to a row of the body of the table there (ADR 0121). */
  | { readonly type: 'reveal'; readonly block: number; readonly row?: number }
  /** Time each measured action this many times, without sending the changes (ADR 0101). */
  | { readonly type: 'measure-actions'; readonly runs: number }
  /** Open the list of what a link can go to, as the Link button does (ADR 0201). */
  | { readonly type: 'make-reference' }
  /** Pastes the text of the clipboard as it is, for Ctrl+Shift+V (B-543). */
  | { readonly type: 'paste-text'; readonly text: string }
  /** Make the selected text a new term, as the last line of that list does (ADR 0201). */
  | { readonly type: 'define-term' }
  /** Open the style editor at the style of the block at the cursor, as the top bar does (ADR 0107). */
  | { readonly type: 'edit-styles' }
  /** Change the zoom of the page, as the status bar asks (ADR 0106). */
  | { readonly type: 'zoom'; readonly request: ZoomRequestView }
  /** Show the Properties tab with the focus on its first control, as Stanza: Show Properties asks (ADR 0167). */
  | { readonly type: 'show-properties' }
  /** Apply a style by name to the selection, as Apply Style… and Apply Character Style… ask (ADR 0168). */
  | { readonly type: 'apply-style'; readonly family: StyleFamilyView; readonly style: string }
  /** Collapse or expand the section at the cursor, or all of them (ADR 0125). */
  | { readonly type: 'sections'; readonly action: SectionActionView }
  | { readonly type: 'navigation-finished' }
  /**
   * The term of `add-term` is in the list of terms (ADR 0159): the selection, still on the term,
   * becomes a reference to it.
   */
  | { readonly type: 'term-added'; readonly term: string; readonly href: string }
  /** What came of `change-record-value`; the data that the views draw came before it (ADR 0191). */
  | {
      readonly type: 'record-value-changed';
      readonly request: number;
      readonly result: RecordValueOutcome;
    }
  /** Where else a set of data shows: the answer to `find-data-places` (ADR 0191). */
  | {
      readonly type: 'data-places';
      readonly set: string;
      readonly view?: string;
      readonly places: readonly DataPlaceView[];
    }
  /** Unlock or lock the view at the cursor, as Stanza: Unlock or Lock Table asks (ADR 0191). */
  | { readonly type: 'toggle-view-lock' }
  /** Write an author comment on the block at the cursor, or show or hide them all (ADR 0192). */
  | { readonly type: 'add-author-comment' }
  | { readonly type: 'toggle-author-comments' }
  /** What would change, or what is in the way: the answer to `plan-record-form` (ADR 0179). */
  | { readonly type: 'record-form-plan'; readonly plan: RecordFormView }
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
  | ({ readonly type: 'review-round'; readonly status: ReviewRoundView } & ReviewPlaceView)
  /** Whether the Word file of this part of the tutorial was opened (ADR 0222), sent after `init`. */
  | { readonly type: 'tutorial'; readonly wordFile: boolean }
  /** The documents of the project that are in review (ADR 0211), once the Review tab asked. */
  | {
      readonly type: 'review-documents';
      readonly documents: readonly InReviewView[];
      /** How many Word files of the review folder are not of this project. */
      readonly foreign: number;
      /** What getting the comments of all found, in a line. */
      readonly summary?: string;
    }
  /** A push or pull that the review buttons asked for is over, whether it was made or not. */
  | { readonly type: 'review-done' }
  /**
   * The answer to `declare-variant` and `add-contents-styles`. On success the stylesheet message with the change came before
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
      const dismissedHints: unknown = value['dismissedHints'];
      if (dismissedHints !== undefined && !isStringList(dismissedHints)) return undefined;
      const showKeys: unknown = value['showKeys'];
      if (showKeys !== undefined && showKeys !== true) return undefined;
      const hideAuthorComments: unknown = value['hideAuthorComments'];
      if (hideAuthorComments !== undefined && hideAuthorComments !== true) return undefined;
      const foldedSections: unknown = value['foldedSections'];
      if (foldedSections !== undefined && !isStringList(foldedSections)) return undefined;
      const newHints: unknown = value['newHints'];
      const readNewHints =
        isRecord(newHints) &&
        typeof newHints['version'] === 'string' &&
        newHints['version'].length <= 40 &&
        isStringList(newHints['kinds'])
          ? { version: newHints['version'], kinds: newHints['kinds'] }
          : undefined;
      if (newHints !== undefined && readNewHints === undefined) return undefined;
      const otherHeadings = parseOtherHeadings(value['otherHeadings']);
      if (value['otherHeadings'] !== undefined && otherHeadings === undefined) return undefined;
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
        ...(dismissedHints !== undefined ? { dismissedHints } : {}),
        ...(showKeys === true ? { showKeys } : {}),
        ...(hideAuthorComments === true ? { hideAuthorComments } : {}),
        ...(foldedSections !== undefined ? { foldedSections } : {}),
        ...(readNewHints !== undefined ? { newHints: readNewHints } : {}),
        ...(otherHeadings !== undefined ? { otherHeadings } : {}),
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
      if (dataSets !== undefined && !(Array.isArray(dataSets) && dataSets.every(isDataSetView))) {
        return undefined;
      }
      const otherHeadings = parseOtherHeadings(value['otherHeadings']);
      if (value['otherHeadings'] !== undefined && otherHeadings === undefined) return undefined;
      return {
        type: 'project-ready',
        usedIds,
        ...(dataSets !== undefined ? { dataSets: dataSets as DataSetView[] } : {}),
        ...(otherHeadings !== undefined ? { otherHeadings } : {}),
      };
    }
    case 'defaults': {
      const defaults = parseDefaults(value['defaults']);
      return defaults === undefined ? undefined : { type: 'defaults', defaults };
    }
    case 'external-text': {
      const { text, mark, cursor } = value;
      if (typeof text !== 'string' || (mark !== undefined && typeof mark !== 'boolean')) {
        return undefined;
      }
      if (cursor !== undefined && cursor !== 'stay') return undefined;
      return {
        type: 'external-text',
        text,
        ...(mark !== undefined ? { mark } : {}),
        ...(cursor !== undefined ? { cursor } : {}),
      };
    }
    case 'stylesheet': {
      const text = value['text'];
      return typeof text === 'string' ? { type: value['type'], text } : undefined;
    }
    case 'images':
    case 'figure-images': {
      // Only figures have diagrams among them.
      const parsed = parseImages(value['images'], value['type'] === 'figure-images');
      const left = parseDropped(value['dropped']);
      if (parsed === undefined || left === undefined) return undefined;
      const dropped = [...left, ...parsed.dropped];
      return {
        type: value['type'],
        images: parsed.images,
        ...(dropped.length > 0 ? { dropped } : {}),
      };
    }
    case 'used-ids': {
      const ids = value['ids'];
      return isStringList(ids) ? { type: 'used-ids', ids } : undefined;
    }
    case 'other-headings': {
      const documents = parseOtherHeadings(value['documents']);
      return documents === undefined ? undefined : { type: 'other-headings', documents };
    }
    case 'build-values': {
      const values = value['values'];
      if (!isRecord(values)) return undefined;
      const { version, date } = values;
      const short = (text: unknown): boolean =>
        text === undefined || (typeof text === 'string' && text.length <= MAX_BUILD_VALUE);
      if (!short(version) || !short(date)) return undefined;
      return {
        type: 'build-values',
        values: {
          ...(typeof version === 'string' ? { version } : {}),
          ...(typeof date === 'string' ? { date } : {}),
        },
      };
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
    case 'paste-text':
      return typeof value['text'] === 'string'
        ? { type: 'paste-text', text: value['text'] }
        : undefined;
    case 'make-reference':
      return { type: 'make-reference' };
    case 'define-term':
      return { type: 'define-term' };
    case 'edit-styles':
      return { type: 'edit-styles' };
    case 'show-properties':
      return { type: 'show-properties' };
    case 'apply-style': {
      const { family, style } = value;
      return isStyleFamily(family) && typeof style === 'string' && style !== ''
        ? { type: 'apply-style', family, style }
        : undefined;
    }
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
    case 'term-added': {
      const { term, href } = value;
      return typeof term === 'string' &&
        term.length <= MAX_TEXT_LENGTH &&
        typeof href === 'string' &&
        href.length <= MAX_TEXT_LENGTH
        ? { type: 'term-added', term, href }
        : undefined;
    }
    case 'record-value-changed': {
      const request = value['request'];
      const result = parseRecordValueOutcome(value['result']);
      return isPositive(request) && result !== undefined
        ? { type: 'record-value-changed', request, result }
        : undefined;
    }
    case 'data-places': {
      const { set, view, places } = value;
      if (typeof set !== 'string' || (view !== undefined && typeof view !== 'string')) {
        return undefined;
      }
      return Array.isArray(places) && places.every(isDataPlaceView)
        ? { type: 'data-places', set, ...(view !== undefined ? { view } : {}), places }
        : undefined;
    }
    case 'toggle-view-lock':
      return { type: 'toggle-view-lock' };
    case 'add-author-comment':
      return { type: 'add-author-comment' };
    case 'toggle-author-comments':
      return { type: 'toggle-author-comments' };
    case 'record-form-plan': {
      const plan = parseRecordFormView(value['plan']);
      return plan === undefined ? undefined : { type: 'record-form-plan', plan };
    }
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
      const place = parseReviewPlace(value);
      return status === undefined || place === undefined
        ? undefined
        : { type: 'review-round', status, ...place };
    }
    case 'tutorial': {
      const wordFile = value['wordFile'];
      return typeof wordFile === 'boolean' ? { type: 'tutorial', wordFile } : undefined;
    }
    case 'review-documents': {
      const { documents: list, foreign, summary } = value;
      if (!Array.isArray(list) || typeof foreign !== 'number') return undefined;
      if (summary !== undefined && typeof summary !== 'string') return undefined;
      const documents = list.map(parseInReview);
      return documents.some((entry) => entry === undefined)
        ? undefined
        : {
            type: 'review-documents',
            documents: documents.filter((entry) => entry !== undefined),
            foreign,
            ...(summary !== undefined ? { summary } : {}),
          };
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

/** A heading of another document as the host sends it: an ID, a level, a text and its number. */
function isOtherHeading(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const { id, kind, level, text, number } = value;
  return (
    typeof id === 'string' &&
    NODE_ID.test(id) &&
    kind === 'heading' &&
    typeof level === 'number' &&
    Number.isInteger(level) &&
    level >= 1 &&
    level <= 6 &&
    typeof text === 'string' &&
    (number === undefined || typeof number === 'string')
  );
}

/** The headings of another document: its path, its title and its headings. */
function isOtherHeadings(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const { path, title, headings, captions } = value;
  const isCaption = (each: unknown): boolean =>
    isRecord(each) &&
    typeof each['id'] === 'string' &&
    NODE_ID.test(each['id']) &&
    typeof each['text'] === 'string';
  return (
    typeof path === 'string' &&
    typeof title === 'string' &&
    Array.isArray(headings) &&
    headings.every(isOtherHeading) &&
    (captions === undefined || (Array.isArray(captions) && captions.every(isCaption)))
  );
}

/** The headings of the other documents, or undefined when they are not that. */
function parseOtherHeadings(value: unknown): readonly OtherDocumentHeadings[] | undefined {
  return Array.isArray(value) && value.every(isOtherHeadings)
    ? (value as OtherDocumentHeadings[])
    : undefined;
}
