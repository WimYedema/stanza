// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthorComment, CommentPlace, StanzaEditor } from '@stanza/editor';
import { commentTitle, createAuthorComments, type AuthorComments } from './author-comments.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const rect = (top: number, right: number): DOMRect => ({ top, right, bottom: top }) as DOMRect;

/** The comments on a page 800 wide, with a margin on the right of `margin`. */
function setup({
  comments = [] as AuthorComment[],
  margin = 100,
  editable = true,
  review = false,
} = {}) {
  document.body.innerHTML = `<div id="page"><div id="text" tabindex="0"></div><div id="markers" hidden></div></div>
    <div id="card" hidden></div>`;
  const get = (id: string) => document.getElementById(id) as HTMLElement;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  });
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  get('page').getBoundingClientRect = () => rect(0, 800);
  get('text').getBoundingClientRect = () => rect(0, 800 - margin);
  let held = [...comments];
  const written: [CommentPlace, string][] = [];
  const editor = {
    authorComments: () => held,
    authorCommentBoxes: () =>
      held.map((comment) => ({
        ...comment,
        top: typeof comment.about === 'number' ? comment.about * 50 : -Infinity,
      })),
    newCommentPlace: () => ({ about: 1, index: held.filter((c) => c.about === 1).length }),
    findComment: (_place: CommentPlace, text: string) => held.find((c) => c.text === text),
    writeComment: (place: CommentPlace, text: string) => {
      written.push([{ about: place.about, index: place.index }, text]);
      held = held.filter((c) => c.about !== place.about || c.index !== place.index);
      if (text !== '') held.push({ about: place.about, index: place.index, text });
    },
    selectionBox: () => ({ top: 10, bottom: 20, left: 30 }),
    focus: () => {
      get('text').focus();
    },
  };
  const kept: boolean[] = [];
  const said: string[] = [];
  const view: AuthorComments = createAuthorComments({
    markers: get('markers'),
    card: get('card'),
    page: get('page'),
    text: get('text'),
    editor: () => editor as unknown as StanzaEditor,
    editable: () => editable,
    zoom: () => 1,
    saveKey: 'Ctrl+Enter',
    hasReviewMarkers: () => review,
    keepShown: (shown) => kept.push(shown),
    say: (text) => said.push(text),
    flush: () => undefined,
  });
  view.layout();
  const field = get('card').querySelector('textarea') as HTMLTextAreaElement;
  const key = (name: string, more: KeyboardEventInit = {}): void => {
    field.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, ...more }));
  };
  const markers = () => [...get('markers').querySelectorAll<HTMLButtonElement>('.author-comment')];
  const replace = (next: AuthorComment[]): void => {
    held = next;
  };
  return { view, written, kept, said, field, key, markers, get, replace };
}

const ONE: AuthorComment = { about: 1, index: 0, text: 'From the manual\nof the supplier.' };

describe('author comments in the margin (ADR 0192)', () => {
  it('stand beside their block with their first words, and as icons without room', () => {
    const about = { about: 'document', index: 0, text: 'Read first.' } as const;
    const { markers, get } = setup({ comments: [about, ONE], review: true });
    expect(markers().map((m) => [m.textContent, m.style.top, m.style.right])).toEqual([
      ['Read first.', '6px', '30px'],
      ['From the manual of the supplier.', '50px', '30px'],
    ]);
    expect(markers()[1]?.getAttribute('aria-label')).toBe(
      'Author comment: From the manual\nof the supplier.',
    );
    expect(get('markers').classList.contains('icons')).toBe(true);
    expect(setup({ comments: [ONE], margin: 100 }).markers()[0]?.style.width).toBe('88px');
  });

  it('say what they are about', () => {
    expect(commentTitle(3)).toBe('Author comment');
    expect(commentTitle(0)).toBe('Author comment on the document');
    expect(commentTitle('document')).toBe('Author comment on the document');
    expect(commentTitle('end')).toBe('Author comment at the end of the document');
  });

  it('open from their marker, and are written with Ctrl+Enter', () => {
    const { markers, field, key, written, get } = setup({ comments: [ONE] });
    const [marker] = markers();
    marker?.click();
    expect(get('card').hidden).toBe(false);
    expect(field.value).toBe(ONE.text);
    expect(document.activeElement).toBe(field);
    field.value = 'Changed.';
    key('Enter', { ctrlKey: true });
    expect(written).toEqual([[{ about: 1, index: 0 }, 'Changed.']]);
    expect(get('card').hidden).toBe(true);
    expect(document.activeElement).toBe(get('text'));
    // The marker stays the same element, so a click that closes the card arrives at it.
    expect(markers()[0]).toBe(marker);
    expect(marker?.textContent).toBe('Changed.');
  });

  it('are written when the focus goes elsewhere on the page, and left alone by Escape', () => {
    const { view, field, key, written, get } = setup();
    view.add();
    expect(field.value).toBe('');
    field.value = 'New.';
    get('text').focus();
    expect(written).toEqual([[{ about: 1, index: 0 }, 'New.']]);
    view.add();
    field.value = 'Never mind.';
    key('Escape');
    expect(written).toHaveLength(1);
    expect(get('card').hidden).toBe(true);
  });

  it('are kept, with the card open, when another window gets the focus or the file is saved', () => {
    const { view, field, key, written, get } = setup();
    view.add();
    field.value = 'Half';
    vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(written).toEqual([[{ about: 1, index: 0 }, 'Half']]);
    expect(get('card').hidden).toBe(false);
    field.value = 'Half a comment';
    key('s', { ctrlKey: true });
    expect(written.at(-1)).toEqual([{ about: 1, index: 0 }, 'Half a comment']);
    expect(get('card').hidden).toBe(false);
  });

  it('are removed with Remove, and nothing is written for an empty new one', () => {
    const { view, markers, written, get } = setup({ comments: [ONE] });
    markers()[0]?.click();
    const [save, remove] = [...get('card').querySelectorAll('button')];
    expect(remove?.hidden).toBe(false);
    remove?.click();
    expect(written).toEqual([[{ about: 1, index: 0 }, '']]);
    expect(markers()).toEqual([]);
    view.add();
    expect(remove?.hidden).toBe(true);
    save?.click();
    expect(written).toHaveLength(1);
  });

  it('can be hidden for this person, and are shown again for a new one', () => {
    const { view, kept, said, get } = setup({ comments: [ONE] });
    view.toggle();
    expect(get('markers').hidden).toBe(true);
    expect(said).toEqual(['Author comments are hidden. They stay in the file.']);
    view.add();
    expect(get('markers').hidden).toBe(false);
    expect(kept).toEqual([false, true]);
  });

  it('can only be read in a document that is read only', () => {
    const { view, markers, field, said, get } = setup({ comments: [ONE], editable: false });
    view.add();
    expect(said).toEqual(['This document is read-only.']);
    markers()[0]?.click();
    expect(field.readOnly).toBe(true);
    expect(get('card').querySelector<HTMLElement>('.row')?.hidden).toBe(true);
  });

  it('follow their comment when the document changes, and close when it is gone', () => {
    const { view, markers, field, key, written, said, get, replace } = setup({ comments: [ONE] });
    markers()[0]?.click();
    replace([{ ...ONE, about: 2 }]);
    view.replaced();
    field.value = 'Changed.';
    key('Enter', { ctrlKey: true });
    expect(written).toEqual([[{ about: 2, index: 0 }, 'Changed.']]);
    markers()[0]?.click();
    replace([]);
    view.replaced();
    expect(get('card').hidden).toBe(true);
    expect(said).toEqual(['The author comment that was open was changed outside this editor.']);
  });
});
