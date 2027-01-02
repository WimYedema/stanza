// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { WebviewMessage } from '../../shared/protocol.js';
import { createReviewRoundBar, describeRound } from './review-round-bar.js';

function bar() {
  const sent: WebviewMessage[] = [];
  const made = createReviewRoundBar((message) => sent.push(message));
  document.body.replaceChildren(made.element);
  const named = (text: string): HTMLButtonElement => {
    const found = [...made.element.querySelectorAll('button')].find((b) => b.textContent === text);
    if (found === undefined) throw new Error(`No button ${text}.`);
    return found;
  };
  const notes = (): string => made.element.querySelector('.review-notes')?.textContent ?? '';
  const status = (): HTMLElement | null => made.element.querySelector('.review-round-status');
  return { made, sent, named, notes, status };
}

describe('the review buttons (ADRs 0088, 0211)', () => {
  it('stay hidden until the host says where the round stands', () => {
    const { made } = bar();
    expect(made.element.hidden).toBe(true);
    made.show({ kind: 'not-pushed' }, {});
    expect(made.element.hidden).toBe(false);
  });

  it('send and get comments, busy until the host is done', () => {
    const { made, sent, named, status } = bar();
    made.show({ kind: 'current' }, { folder: 'Review' });
    expect(status()?.textContent).toBe('Sent, no changes');
    named('Send for review').click();
    expect(sent).toEqual([{ type: 'review-push', mode: 'remembered' }]);
    expect(named('Get comments').disabled).toBe(true);
    expect(status()?.textContent).toBe('Sending…');
    // A status that comes meanwhile waits for the end of the push.
    made.show({ kind: 'changed' }, { folder: 'Review' });
    expect(status()?.textContent).toBe('Sending…');
    made.done();
    expect(status()?.textContent).toBe('Changed since sent');
    named('Get comments').click();
    expect(sent.at(-1)).toEqual({ type: 'review-pull' });
  });

  it('offer the other ways to send and the folder in a menu that closes again', () => {
    const { sent, named, made } = bar();
    made.show({ kind: 'not-pushed' }, {});
    const menu = made.element.querySelector<HTMLElement>('.review-round-menu');
    expect(menu?.hidden).toBe(true);
    named('▾').click();
    expect(menu?.hidden).toBe(false);
    expect(named('▾').getAttribute('aria-expanded')).toBe('true');
    named('Send as a new file').click();
    expect(sent).toEqual([{ type: 'review-push', mode: 'new' }]);
    expect(menu?.hidden).toBe(true);
    made.done();
    named('▾').click();
    named('Open review folder').click();
    expect(sent.at(-1)).toEqual({ type: 'open-review-folder' });
    named('▾').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(menu?.hidden).toBe(true);
  });

  it('mark the button that is due', () => {
    const { made, named, status } = bar();
    made.show({ kind: 'unpulled', comments: 3, savedAt: '2026-11-24 17:37' }, { folder: 'Review' });
    expect(status()?.textContent).toBe('● 3 new comments');
    expect(named('Get comments').classList.contains('due')).toBe(true);
    expect(named('Send for review').classList.contains('due')).toBe(false);
    made.show({ kind: 'changed' }, { folder: 'Review' });
    expect(named('Send for review').classList.contains('due')).toBe(true);
    expect(named('Get comments').classList.contains('due')).toBe(false);
  });

  it('explain the review folder before the first time, and then ask for it', () => {
    const { made, sent, named, notes } = bar();
    made.show({ kind: 'not-pushed' }, {});
    expect(named('Get comments').disabled).toBe(true);
    expect(notes()).toContain('Choose a folder that OneDrive syncs with SharePoint');
    named('How to get a SharePoint folder on this computer').click();
    named('Send for review…').click();
    expect(sent).toEqual([
      { type: 'review-action', action: 'help' },
      { type: 'review-push', mode: 'remembered' },
    ]);
  });

  it('tell a colleague in which SharePoint folder the project is reviewed', () => {
    const { made, sent, named, notes } = bar();
    made.show({ kind: 'not-pushed' }, { link: 'https://example.com/r' });
    expect(notes()).toContain('This project is reviewed in a SharePoint folder.');
    named('a SharePoint folder').click();
    expect(sent).toEqual([{ type: 'review-action', action: 'open-link' }]);
  });

  it('say to share the file until comments of the document came in', () => {
    const { made, sent, named, notes } = bar();
    const place = { folder: 'Review', file: 'one.docx' };
    made.show({ kind: 'current' }, place);
    expect(notes()).toContain('one.docx is in the review folder.');
    const add = named('Add SharePoint link…');
    named('Show file').click();
    expect(sent).toEqual([{ type: 'open-review-folder' }]);
    // The same status again leaves the buttons, and so the focus, where they are.
    made.show({ kind: 'current' }, place);
    expect(named('Show file').isConnected).toBe(true);
    expect(add.isConnected).toBe(true);
    made.show({ kind: 'current' }, { ...place, link: 'https://example.com/r' });
    named('Open in SharePoint').click();
    expect(sent.at(-1)).toEqual({ type: 'review-action', action: 'open-link' });
    made.setReviewed(true);
    expect(notes()).toBe('');
  });

  it('say that a protected file needs Word on the computer, and offer the browser', () => {
    const { made, sent, named, notes } = bar();
    made.show({ kind: 'not-pushed' }, { protected: true });
    expect(notes()).not.toContain('or in the browser');
    expect(notes()).toContain('Reviewers need Word on their computer');
    made.show({ kind: 'current' }, { folder: 'Review', file: 'one.docx', protected: true });
    named('Allow comments in the browser…').click();
    expect(sent).toEqual([{ type: 'review-action', action: 'allow-browser' }]);
    made.show({ kind: 'current' }, { folder: 'Review', file: 'one.docx' });
    expect(notes()).not.toContain('Word on their computer');
  });

  it('offer to choose the folder again when it is not there', () => {
    const { made, sent, named, notes, status } = bar();
    made.show({ kind: 'not-pushed' }, { folder: 'Review', missing: true });
    expect(status()?.textContent).toBe('No review folder');
    expect(notes()).toContain('Review is not on this computer any more.');
    expect(named('Send for review').disabled).toBe(true);
    named('Choose review folder…').click();
    expect(sent).toEqual([{ type: 'review-action', action: 'change-folder' }]);
  });
});

describe('describeRound', () => {
  it('names each state, with the folder in the tooltip', () => {
    expect(
      describeRound({ kind: 'unpulled', comments: 1, savedAt: 'x' }, { folder: 'R' }).text,
    ).toBe('● 1 new comment');
    expect(
      describeRound({ kind: 'unpulled', comments: 0, savedAt: 'x' }, { folder: 'R' }).text,
    ).toBe('● Saved by a reviewer');
    expect(describeRound({ kind: 'not-pushed' }, {}).title).toBe(
      'This project has no review folder on this computer yet.',
    );
    expect(describeRound({ kind: 'not-this-document', message: 'Why.' }, { folder: 'R' })).toEqual({
      text: 'Review file is not this document',
      title: 'Why.',
    });
  });
});
