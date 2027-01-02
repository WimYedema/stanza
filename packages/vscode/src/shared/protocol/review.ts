/**
 * The review in the messages of the document editor: threads, their places, and where the round
 * stands (ADR 0086, ADR 0088).
 */
import { isPositive, isRecord, isString, isStrings } from './checks.js';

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

/** Where the review round of a document stands, as `reviewRoundStatus` in `project` gives it. */
export type ReviewRoundView =
  | { readonly kind: 'not-pushed' }
  | { readonly kind: 'not-this-document'; readonly message: string }
  | { readonly kind: 'unpulled'; readonly comments: number; readonly savedAt: string }
  | { readonly kind: 'changed' }
  | { readonly kind: 'current' };

/** Where the file of a document is, beside how the round stands (ADR 0211). */
export interface ReviewPlaceView {
  /** The review folder on this computer, as the person reads it; absent when none was chosen. */
  readonly folder?: string;
  /** The folder was chosen and is not there any more. */
  readonly missing?: true;
  /** The name of the file of the document, when it is in the folder. */
  readonly file?: string;
  /** The address of the review folder in SharePoint, from the project file. */
  readonly link?: string;
  /** The project protects its Word files, so nobody can comment in the browser (ADR 0085). */
  readonly protected?: true;
}

export function parseReviewPlace(value: Record<string, unknown>): ReviewPlaceView | undefined {
  const { folder, missing, file, link } = value;
  const text = (part: unknown): part is string | undefined => part === undefined || isString(part);
  if (!text(folder) || !text(file) || !text(link)) return undefined;
  if (missing !== undefined && missing !== true) return undefined;
  if (value['protected'] !== undefined && value['protected'] !== true) return undefined;
  return {
    ...(folder !== undefined ? { folder } : {}),
    ...(missing === true ? { missing } : {}),
    ...(file !== undefined ? { file } : {}),
    ...(link !== undefined ? { link } : {}),
    ...(value['protected'] === true ? { protected: true } : {}),
  };
}

/** What is known of a document in review, or what getting its comments found (ADR 0211). */
export type InReviewState =
  | ReviewRoundView
  /** It was sent from this computer, and its file is not there any more. */
  | { readonly kind: 'gone' }
  | { readonly kind: 'unreadable'; readonly message: string }
  | { readonly kind: 'got'; readonly comments: number; readonly changes: number }
  | { readonly kind: 'nothing-new' };

/** A line of the list "Documents in review". */
export interface InReviewView {
  /** The document in the project; absent for a file that could not be read. */
  readonly path?: string;
  readonly title: string;
  /** The name of the file. */
  readonly file?: string;
  readonly state: InReviewState;
}

function parseInReviewState(value: unknown): InReviewState | undefined {
  if (!isRecord(value)) return undefined;
  const count = (part: unknown): part is number =>
    typeof part === 'number' && Number.isInteger(part) && part >= 0;
  const { kind, message, comments, changes } = value;
  switch (kind) {
    case 'gone':
    case 'nothing-new':
      return { kind };
    case 'unreadable':
      return isString(message) ? { kind, message } : undefined;
    case 'got':
      return count(comments) && count(changes) ? { kind, comments, changes } : undefined;
    default:
      return parseReviewRound(value);
  }
}

export function parseInReview(value: unknown): InReviewView | undefined {
  if (!isRecord(value)) return undefined;
  const { path, title, file } = value;
  const state = parseInReviewState(value['state']);
  if (state === undefined || !isString(title)) return undefined;
  if (path !== undefined && !isString(path)) return undefined;
  if (file !== undefined && !isString(file)) return undefined;
  return {
    ...(path !== undefined ? { path } : {}),
    title,
    ...(file !== undefined ? { file } : {}),
    state,
  };
}

/** What the Review tab asks for with one click and nothing more to say (ADR 0211). */
export const REVIEW_ACTIONS = [
  /** Choose another review folder for the project. */
  'change-folder',
  /** Write the address of the folder in SharePoint into the project file. */
  'add-link',
  'open-link',
  /** Stop protecting the Word files of the project, so that the browser can comment (B-523). */
  'allow-browser',
  /** Open the guide at "Review through SharePoint". */
  'help',
  /** List the documents in review, and keep the list up to date. */
  'list',
  /** Get the comments of every document in review. */
  'get-all',
] as const;
export type ReviewAction = (typeof REVIEW_ACTIONS)[number];

export const isReviewAction = (value: unknown): value is ReviewAction =>
  (REVIEW_ACTIONS as readonly unknown[]).includes(value);

export function parseReviewRound(value: unknown): ReviewRoundView | undefined {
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
export function parseThreadPlace(value: unknown): ThreadPlaceView | undefined {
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
