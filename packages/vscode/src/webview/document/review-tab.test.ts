// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlacedThread, ReattachPlace, StanzaEditor, ThreadBox } from '@stanza/editor';
import type { ReviewThreadView, WebviewMessage } from '../../shared/protocol.js';
import { createReviewTab, renderThread, reviewName, stackTops } from './review-tab.js';

const comment = (text: string, author = 'Ada Reviewer') => ({
  author,
  time: '2026-11-21 15:25 UTC',
  text,
  reactions: [] as string[],
});

const thread = (key: string, more: Partial<ReviewThreadView> = {}): ReviewThreadView => ({
  key,
  review: 'reviews/0002-host-2026-11-21.k.md',
  headingId: 'k7m2q9x4zb',
  title: `Thread ${key}`,
  anchor: 'aaaaaaaaaa',
  quote: { start: 'host' },
  status: 'open',
  comments: [comment(`Comment ${key}`)],
  notes: [],
  ...more,
});

// jsdom does not lay out, so it has no scrolling.
Element.prototype.scrollIntoView = () => undefined;

afterEach(() => {
  document.body.replaceChildren();
});

const placed = (key: string, from: number): PlacedThread => ({
  key,
  placement: { kind: 'range', from, to: from + 4 },
});

interface Setup {
  boxes?: readonly ThreadBox[];
  placements?: readonly PlacedThread[];
  atSelection?: string;
  reattach?: ReattachPlace | { refused: string };
}

function setup({ boxes = [], placements = [], atSelection, reattach }: Setup = {}) {
  document.body.innerHTML = `<div id="top"></div><div id="page"><div id="markers" hidden></div></div>
    <div id="panel"></div>`;
  const get = (id: string) => document.getElementById(id) as HTMLElement;
  const sent: WebviewMessage[] = [];
  const selected: (string | undefined)[] = [];
  const placedKeys: string[][] = [];
  const editor = {
    setReviewThreads: (threads: readonly { key: string }[]) => {
      placedKeys.push(threads.map((t) => t.key));
      return placements.filter((p) => threads.some((t) => t.key === p.key));
    },
    reviewThreadBoxes: () => boxes,
    selectReviewThread: (key: string | undefined) => {
      selected.push(key);
      return boxes.find((box) => box.key === key);
    },
    reviewThreadAtSelection: () => atSelection,
    reattachPlace: () => reattach ?? { refused: 'nothing selected' },
  } as unknown as StanzaEditor;
  const round = document.createElement('div');
  round.className = 'review-round';
  const showTab = vi.fn();
  const tab = createReviewTab({
    panel: get('panel'),
    round,
    documents: document.createElement('details'),
    page: get('page'),
    markers: get('markers'),
    bar: get('top'),
    editor: () => editor,
    zoom: () => 1,
    send: (message) => sent.push(message),
    showTab,
  });
  const items = () =>
    [...get('panel').querySelectorAll<HTMLElement>('.review-thread')].map(
      (item) => item.dataset['thread'],
    );
  const headings = () =>
    [...get('panel').querySelectorAll('h2, summary')].map((heading) => heading.textContent);
  const item = (key: string) =>
    get('panel').querySelector<HTMLElement>(`[data-thread="${key}"]`) as HTMLElement;
  const button = (key: string, text: string) => {
    const found = [...item(key).querySelectorAll('button')].find((b) => b.textContent === text);
    if (found === undefined) throw new Error(`No button "${text}" on ${key}.`);
    return found;
  };
  return { tab, get, sent, selected, placedKeys, showTab, items, headings, item, button };
}

describe('the Review tab (ADR 0105, item 254)', () => {
  it('has the round at the top, then the open threads in the order of the text', () => {
    const { tab, get, items, headings, placedKeys } = setup({
      placements: [placed('a', 40), placed('b', 10)],
    });
    tab.setThreads([thread('a'), thread('b')]);
    expect(get('panel').firstElementChild?.className).toBe('review-round');
    expect(headings()).toEqual(['Open 2']);
    expect(items()).toEqual(['b', 'a']);
    expect(placedKeys.at(-1)).toEqual(['a', 'b']);
  });

  it('numbers markers in the margin in the order of the text, at every width', () => {
    const { tab, get } = setup({
      boxes: [
        { key: 'a', top: 300, bottom: 310, left: 0 },
        { key: 'b', top: 100, bottom: 110, left: 0 },
      ],
      placements: [placed('a', 40), placed('b', 10)],
    });
    tab.setThreads([thread('a'), thread('b')]);
    expect(get('markers').hidden).toBe(false);
    const markers = [...get('markers').querySelectorAll<HTMLElement>('.review-marker')];
    expect(markers.map((m) => [m.dataset['thread'], m.textContent, m.style.top])).toEqual([
      ['b', '1', '100px'],
      ['a', '2', '300px'],
    ]);
  });

  it('opens the tab at the thread of a marker, and highlights its passage', () => {
    const { tab, get, selected, showTab, item } = setup({
      boxes: [{ key: 'b', top: 100, bottom: 110, left: 0 }],
      placements: [placed('b', 10)],
    });
    tab.setThreads([thread('b', { comments: [comment('First'), comment('Second', 'Bo')] })]);
    expect(item('b').querySelector('.replies')?.textContent).toBe('1 reply');
    get('markers').querySelector<HTMLElement>('.review-marker')?.click();
    expect(showTab).toHaveBeenCalled();
    expect(selected.at(-1)).toBe('b');
    expect(item('b').classList.contains('selected')).toBe(true);
    expect(item('b').textContent).toContain('Second');
    expect(document.activeElement).toBe(item('b'));
    expect(get('markers').querySelector('.review-marker')?.classList.contains('selected')).toBe(
      true,
    );
  });

  it('selects the thread of a commented passage that is selected in the text', () => {
    const { tab, item } = setup({ placements: [placed('a', 1), placed('b', 9)], atSelection: 'b' });
    tab.setThreads([thread('a'), thread('b')]);
    tab.followSelection();
    expect(item('b').classList.contains('selected')).toBe(true);
    expect(item('a').classList.contains('selected')).toBe(false);
  });

  it('resolves the open thread once, and opens its review', () => {
    const { tab, sent, button, item } = setup({ placements: [placed('b', 1)] });
    tab.setThreads([thread('b')]);
    item('b').click();
    button('b', 'Resolve').click();
    expect(sent).toEqual([{ type: 'set-thread-status', key: 'b', status: 'resolved' }]);
    expect(button('b', 'Resolving…').disabled).toBe(true);
    tab.done('b');
    expect(button('b', 'Resolve').disabled).toBe(false);
    button('b', 'Open review').click();
    expect(sent.at(-1)).toEqual({ type: 'open-review', key: 'b' });
  });

  it('lists threads whose text is gone, and reattaches one to the selection', () => {
    const place: ReattachPlace = { anchor: 'bbbbbbbbbb', kind: 'block', quote: 'pump' };
    const { tab, sent, headings, item, button } = setup({
      placements: [
        { key: 'a', placement: { kind: 'orphan' } },
        { key: 'b', placement: { kind: 'block', pos: 4, changed: true } },
      ],
      reattach: place,
    });
    tab.setThreads([thread('a'), thread('b')]);
    expect(headings()).toEqual(['Open', 'Text gone 2']);
    item('b').click();
    expect(item('b').querySelector('.gone')?.textContent).toBe(
      'The text has changed since the review: "host" is not there.',
    );
    button('b', 'Reattach to selection').click();
    expect(sent).toEqual([{ type: 'reattach-thread', key: 'b', place }]);
    expect(button('b', 'Reattaching…').disabled).toBe(true);
  });

  it('says why a reattach is refused, and sends nothing', () => {
    const { tab, sent, item, button } = setup({
      placements: [{ key: 'a', placement: { kind: 'orphan' } }],
      reattach: { refused: 'Select the passage that the thread is about.' },
    });
    tab.setThreads([thread('a')]);
    item('a').click();
    expect(item('a').querySelector('.gone')?.textContent).toBe(
      'Its place is not in this document.',
    );
    button('a', 'Reattach to selection').click();
    expect(sent).toEqual([]);
    expect(item('a').querySelector('.hint')?.textContent).toBe(
      'Select the passage that the thread is about.',
    );
  });

  it('lists the changes made in Word as never applied, and folds the resolved threads', () => {
    const { tab, get, headings, items, item, placedKeys } = setup({
      placements: [placed('a', 1)],
    });
    tab.setThreads([
      thread('a'),
      thread('c', { title: 'Changed text', change: true, comments: [], notes: ['Was: One.'] }),
      thread('r', { status: 'resolved' }),
    ]);
    // Only the open comments are placed: the change and the resolved thread have no marker.
    expect(placedKeys.at(-1)).toEqual(['a']);
    expect(headings()).toEqual(['Open 1', 'Changes made in Word 1', 'Resolved 1']);
    expect(items()).toEqual(['a', 'c']);
    item('c').click();
    expect(item('c').textContent).toContain('Not applied.');
    expect(item('c').textContent).toContain('Was: One.');
    const fold = get('panel').querySelector('details') as HTMLDetailsElement;
    fold.open = true;
    fold.dispatchEvent(new Event('toggle'));
    expect(items()).toEqual(['a', 'c', 'r']);
    item('r').click();
    expect(item('r').querySelector('button')?.textContent).toBe('Reopen');
  });

  it('says what to do when there are no comments', () => {
    const { tab, get } = setup();
    tab.setThreads([]);
    expect(get('panel').textContent).toContain('No comments of reviewers yet.');
    expect(get('markers').hidden).toBe(true);
  });
});

describe('a thread in the tab', () => {
  it('shows only its first comment and how many replies until it is selected', () => {
    const actions = { select: vi.fn(), openReview: vi.fn(), setStatus: vi.fn(), reattach: vi.fn() };
    const item = renderThread(
      thread('a', { comments: [comment('One'), comment('Two'), comment('Three')] }),
      { where: 'page', number: 3, selected: false },
      actions,
    );
    expect(item.querySelector('.number')?.textContent).toBe('3');
    expect(item.querySelectorAll('.comment')).toHaveLength(1);
    expect(item.querySelector('.replies')?.textContent).toBe('2 replies');
    expect(item.querySelector('button')).toBeNull();
    item.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(actions.select).toHaveBeenCalled();
  });
});

describe('the layout of the markers', () => {
  it('moves a marker down that would overlap the one before', () => {
    expect(
      stackTops(
        [
          { top: 10, height: 20 },
          { top: 15, height: 20 },
          { top: 100, height: 20 },
        ],
        2,
      ),
    ).toEqual([10, 32, 100]);
  });

  it('names a review by its file', () => {
    expect(reviewName('reviews/0002-host-2026-11-21.k.md')).toBe('0002-host-2026-11-21');
  });
});
