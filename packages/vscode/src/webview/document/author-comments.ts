/**
 * The author comments of the document in the right margin of the page (ADR 0192): a marker beside
 * each block that has one, with an icon and its first words, or the icon alone where the margin has
 * no room, and the card in which one is read, written, changed and removed.
 */
import { commentText } from '@stanza/core';
import type { AuthorComment, CommentPlace, CommentSubject, StanzaEditor } from '@stanza/editor';
import { stackTops } from './review-tab.js';

/** The height of a marker with two lines of words, and the space between two, in pixels. */
const MARKER_PX = 28;
const GAP_PX = 2;
/** The column of the review markers, at the edge of the page, which an author comment stays out of. */
const REVIEW_COLUMN_PX = 30;
const EDGE_PX = 6;
/** What the icon takes, and the least width at which the first words are worth showing. */
const ICON_PX = 18;
const WORDS_PX = 52;
const CARD_WIDTH_PX = 340;

export interface AuthorCommentsHost {
  /** The layer over the page that holds the markers. */
  readonly markers: HTMLElement;
  readonly card: HTMLElement;
  readonly page: HTMLElement;
  /** The element with the text of the document, whose right side ends the margin. */
  readonly text: HTMLElement;
  editor(): StanzaEditor | undefined;
  /** Whether the document can be changed now. */
  editable(): boolean;
  /** The zoom of the desk, 1 for 100%. */
  zoom(): number;
  /** The key that saves the card, as this computer writes it. */
  readonly saveKey: string;
  /** Whether the page has markers of review comments. */
  hasReviewMarkers(): boolean;
  /** Keeps for this person whether the author comments are shown. */
  keepShown(shown: boolean): void;
  say(text: string): void;
  /** Sends what was written to the host at once, as before a save. */
  flush(): void;
}

export interface AuthorComments {
  /** Draws the markers again in the next frame, as after an edit. */
  schedule(): void;
  layout(): void;
  /** Opens the card for a new author comment on the block at the cursor. */
  add(): void;
  /** Shows the author comments, or hides them. */
  toggle(): void;
  setShown(shown: boolean): void;
  /** The document was replaced, as by a change from outside: the open card finds its comment. */
  replaced(): void;
  /** Closes the card without writing it, as when the document goes. */
  close(): void;
}

/** The heading of the card: what the comment is about. */
export function commentTitle(about: CommentSubject): string {
  if (about === 'end') return 'Author comment at the end of the document';
  // One above the first block is about the document (ADR 0192).
  return about === 'document' || about === 0 ? 'Author comment on the document' : 'Author comment';
}

const keyOf = ({ about, index }: CommentPlace): string => `${String(about)}/${String(index)}`;

/** A note with lines on it, in the colour of the text. */
function icon(): SVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M2.5 2.5h11V10L10 13.5H2.5zM13.5 10H10v3.5M5 5.5h6M5 8h4');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  svg.append(path);
  return svg;
}

export function createAuthorComments(host: AuthorCommentsHost): AuthorComments {
  let shown = true;
  let frame: number | undefined;
  /** The comments that the markers were made for, so that typing text does not make them again. */
  let drawn: readonly AuthorComment[] = [];
  const markers = new Map<string, HTMLButtonElement>();
  /** The comment in the card, and its text in the document; undefined for a new one. */
  let open: { place: CommentPlace; text: string | undefined } | undefined;

  const { card } = host;
  card.setAttribute('role', 'dialog');
  const title = document.createElement('p');
  title.className = 'title';
  title.id = 'author-comment-title';
  card.setAttribute('aria-labelledby', title.id);
  const field = document.createElement('textarea');
  field.rows = 4;
  field.placeholder = 'Write to the authors of this document';
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.id = 'author-comment-hint';
  hint.textContent =
    'Only in the file: not in the Word document and not in what you send for review. ' +
    `${host.saveKey} saves, Escape does not.`;
  field.setAttribute('aria-labelledby', title.id);
  field.setAttribute('aria-describedby', hint.id);
  const row = document.createElement('div');
  row.className = 'row';
  const button = (text: string, run: () => void): HTMLButtonElement => {
    const made = document.createElement('button');
    made.type = 'button';
    made.textContent = text;
    made.addEventListener('click', run);
    return made;
  };
  const save = button('Save', () => {
    done(true);
  });
  const remove = button('Remove', () => {
    field.value = '';
    done(true);
  });
  row.append(save, remove);
  card.replaceChildren(title, field, hint, row);

  /** Writes what the card holds; an empty text removes the comment, but only once it closes. */
  function write(closing: boolean): void {
    if (open === undefined || !host.editable()) return;
    const text = commentText(field.value);
    if (text === (open.text ?? '') || (text === '' && !closing)) return;
    host.editor()?.writeComment(open.place, text);
    open = { place: open.place, text };
  }

  function close(refocus: boolean): void {
    if (open === undefined) return;
    open = undefined;
    card.hidden = true;
    if (refocus) host.editor()?.focus();
  }

  function done(refocus: boolean): void {
    write(true);
    close(refocus);
    layout();
  }

  field.addEventListener('keydown', (event) => {
    const control = event.ctrlKey || event.metaKey;
    if (event.key === 'Enter' && control) {
      event.preventDefault();
      done(true);
    } else if (control && event.key.toLowerCase() === 's') {
      // VS Code saves the file on this key, with what is in the card.
      write(false);
      host.flush();
    }
  });
  card.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close(true);
  });
  card.addEventListener('focusout', (event) => {
    if (event.relatedTarget instanceof Node && card.contains(event.relatedTarget)) return;
    // Another window or part of VS Code has the focus: what was written is kept and the card stays.
    if (document.hasFocus()) done(false);
    else write(false);
  });

  /** Shows the card under a place on the screen, inside the window. */
  function show(place: CommentPlace, text: string | undefined, at: { top: number; left: number }) {
    if (open !== undefined) done(false);
    open = { place, text };
    title.textContent = commentTitle(place.about);
    field.value = text ?? '';
    field.readOnly = !host.editable();
    row.hidden = !host.editable();
    remove.hidden = text === undefined;
    card.hidden = false;
    const left = Math.max(8, Math.min(at.left, window.innerWidth - CARD_WIDTH_PX - 16));
    const top = Math.max(8, Math.min(at.top, window.innerHeight - card.offsetHeight - 8));
    card.style.left = `${String(Math.round(left))}px`;
    card.style.top = `${String(Math.round(top))}px`;
    field.focus();
  }

  function makeMarker(): HTMLButtonElement {
    const marker = document.createElement('button');
    marker.type = 'button';
    marker.className = 'author-comment';
    const words = document.createElement('span');
    marker.append(icon(), words);
    marker.setAttribute('aria-haspopup', 'dialog');
    marker.addEventListener('click', () => {
      const comment = drawn.find((each) => markers.get(keyOf(each)) === marker);
      if (comment === undefined) return;
      const box = marker.getBoundingClientRect();
      show(comment, comment.text, { top: box.bottom + 4, left: box.right - CARD_WIDTH_PX });
    });
    return marker;
  }

  /**
   * The markers for these comments. One that is there already stays and gets the words, so that it
   * keeps the focus, and a click on it that closes the card on the way still arrives.
   */
  function draw(comments: readonly AuthorComment[]): void {
    drawn = comments;
    const keys = new Set(comments.map(keyOf));
    for (const [key, marker] of markers) {
      if (keys.has(key)) continue;
      marker.remove();
      markers.delete(key);
    }
    for (const comment of comments) {
      const marker = markers.get(keyOf(comment)) ?? makeMarker();
      markers.set(keyOf(comment), marker);
      const words = marker.querySelector('span');
      if (words !== null) words.textContent = comment.text.replace(/\s+/g, ' ');
      marker.title = `${commentTitle(comment.about)}: ${comment.text}`;
      marker.setAttribute('aria-label', marker.title);
      // Put in the order of the file, for the Tab key; one in its place is left alone.
      const before = host.markers.children[comments.indexOf(comment)];
      if (before !== marker) host.markers.insertBefore(marker, before ?? null);
    }
  }

  function layout(): void {
    const editor = host.editor();
    const comments = shown ? (editor?.authorComments() ?? []) : [];
    host.markers.hidden = comments.length === 0;
    const same =
      comments.length === drawn.length &&
      comments.every((each, index) => {
        const other = drawn[index];
        return other !== undefined && keyOf(other) === keyOf(each) && other.text === each.text;
      });
    if (!same) draw(comments);
    if (editor === undefined || comments.length === 0) return;
    const zoom = host.zoom();
    const boxes = editor.authorCommentBoxes();
    const page = host.page.getBoundingClientRect();
    const column = host.hasReviewMarkers() ? REVIEW_COLUMN_PX : EDGE_PX;
    const room = (page.right - host.text.getBoundingClientRect().right) / zoom - column - EDGE_PX;
    const words = room >= ICON_PX + WORDS_PX;
    host.markers.classList.toggle('icons', !words);
    const tops = stackTops(
      boxes.map((box) => ({
        // What is about the document stands at the top of the page.
        top: box.top === -Infinity ? EDGE_PX : (box.top - page.top) / zoom,
        height: words ? MARKER_PX : ICON_PX,
      })),
      GAP_PX,
    );
    for (const marker of markers.values()) marker.hidden = true;
    for (const [index, box] of boxes.entries()) {
      const marker = markers.get(keyOf(box));
      if (marker === undefined) continue;
      marker.hidden = false;
      marker.style.top = `${String(tops[index] ?? 0)}px`;
      marker.style.right = `${String(column)}px`;
      marker.style.width = `${String(words ? Math.floor(room) : ICON_PX)}px`;
    }
  }

  function schedule(): void {
    if (frame !== undefined) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      layout();
    });
  }

  function setShown(value: boolean): void {
    shown = value;
    layout();
  }

  window.addEventListener('resize', schedule);

  return {
    schedule,
    layout,
    add() {
      const editor = host.editor();
      const place = editor?.newCommentPlace();
      if (editor === undefined || place === undefined) return;
      if (!host.editable()) {
        host.say('This document is read-only.');
        return;
      }
      // A comment that is hidden as soon as it is written would seem lost.
      if (!shown) {
        setShown(true);
        host.keepShown(true);
      }
      const box = editor.selectionBox();
      show(place, undefined, { top: (box?.bottom ?? 0) + 6, left: box?.left ?? 0 });
    },
    toggle() {
      setShown(!shown);
      host.keepShown(shown);
      const count = host.editor()?.authorComments().length ?? 0;
      if (!shown) host.say('Author comments are hidden. They stay in the file.');
      else if (count === 0) host.say('Author comments are shown. This document has none.');
      else host.say('Author comments are shown.');
    },
    setShown,
    replaced() {
      if (open?.text !== undefined) {
        const place = host.editor()?.findComment(open.place, open.text);
        // The comment is gone or has another text: what is in the card was not written.
        if (place === undefined) {
          close(false);
          host.say('The author comment that was open was changed outside this editor.');
        } else open = { ...open, place };
      }
      schedule();
    },
    close() {
      close(false);
    },
  };
}
