import type { PlacedThread, StanzaEditor, ThreadBox, ThreadPlace } from '@stanza/editor';
import type { ReviewThreadView, WebviewMessage } from '../../shared/protocol.js';

/**
 * The Review tab of the inspector (ADR 0105, item 254): the round's status with its buttons at
 * the top, then the threads of the document's reviews (ADR 0086). The open threads come in the
 * order of the text, numbered as their markers in the right margin of the page; the selected one
 * is open, with Resolve and Open review. Threads whose text is gone follow, with Reattach to
 * selection; then the changes made in Word, which are listed and never applied; then the resolved
 * threads, folded under a count; and last the documents of the project in review (ADR 0211).
 *
 * A marker opens the tab at its thread and highlights the passage; selecting a commented passage
 * selects its thread.
 */

const MARKER_PX = 20;
/** The space kept above the text of a thread that is scrolled to, under the bar. */
const SCROLL_GAP_PX = 48;

/**
 * The tops of boxes that want to be at their own heights, in that order: each one at its height,
 * or under the one before it when they would overlap.
 */
export function stackTops(
  boxes: readonly { readonly top: number; readonly height: number }[],
  gap: number,
): number[] {
  const tops: number[] = [];
  let free = -Infinity;
  for (const box of boxes) {
    const top = Math.max(box.top, free);
    tops.push(top);
    free = top + box.height + gap;
  }
  return tops;
}

/** The name of a review document as the tab shows it: its file name without the extension. */
export const reviewName = (path: string): string =>
  (path.split('/').at(-1) ?? path).replace(/\.k\.md$/, '');

/** The quote of a thread as one line, with the ellipsis between the ends of a long one. */
const quoteLine = (quote: ReviewThreadView['quote']): string =>
  quote === undefined ? '' : `${quote.start}${quote.end === undefined ? '' : `…${quote.end}`}`;

/** Where a thread is in the text, as the tab sorts it. */
type Where = 'page' | 'gone' | 'resolved' | 'change';

export interface ThreadState {
  /** The number of its marker, for a thread on the page. */
  readonly number?: number;
  readonly where: Where;
  /** Why the text of a thread is gone, for one that is. */
  readonly gone?: string;
  readonly selected: boolean;
  /** What the host is doing for it, such as "Resolving…". */
  readonly pending?: string;
  /** Why the last Reattach was refused. */
  readonly hint?: string;
}

export interface ThreadActions {
  readonly select: () => void;
  readonly openReview: () => void;
  readonly setStatus: (status: 'open' | 'resolved') => void;
  readonly reattach: () => void;
}

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  if (className !== '') made.className = className;
  if (text !== undefined) made.textContent = text;
  return made;
}

function button(text: string, title: string, run: () => void): HTMLButtonElement {
  const made = make('button', '', text);
  made.type = 'button';
  made.title = title;
  made.addEventListener('click', (event) => {
    event.stopPropagation();
    run();
  });
  return made;
}

const plural = (n: number, one: string, many: string): string =>
  `${String(n)} ${n === 1 ? one : many}`;

/** A thread in the tab: its first comment, and when it is selected, the rest and its actions. */
export function renderThread(
  thread: ReviewThreadView,
  state: ThreadState,
  actions: ThreadActions,
): HTMLElement {
  const item = make('article', 'review-thread');
  item.dataset['thread'] = thread.key;
  item.tabIndex = 0;
  item.classList.toggle('selected', state.selected);
  item.classList.toggle('resolved', state.where === 'resolved');
  item.setAttribute('aria-label', `Review thread: ${thread.title}`);
  item.setAttribute('aria-expanded', String(state.selected));

  const comment = (entry: ReviewThreadView['comments'][number], first: boolean): HTMLElement => {
    const part = make('div', first ? 'comment first' : 'comment reply');
    const header = make('header', '');
    if (first && state.number !== undefined) {
      header.append(make('span', 'number', String(state.number)));
    }
    header.append(make('span', 'author', entry.author), make('time', '', entry.time));
    part.append(header, make('p', 'text', entry.text));
    if (state.selected && entry.reactions.length > 0) {
      part.append(make('p', 'reactions', `Reactions: ${entry.reactions.join(', ')}`));
    }
    return part;
  };

  const [first, ...replies] = thread.comments;
  if (first === undefined) {
    // A change made in Word has no comment: its title says what it is.
    const part = make('div', 'comment first');
    const header = make('header', '');
    header.append(make('span', 'author', thread.title));
    part.append(header);
    item.append(part);
  } else item.append(comment(first, true));

  if (!state.selected) {
    if (replies.length > 0) {
      item.append(make('p', 'replies', plural(replies.length, 'reply', 'replies')));
    }
    item.addEventListener('click', () => {
      actions.select();
    });
    item.addEventListener('keydown', (event) => {
      if ((event.key === 'Enter' || event.key === ' ') && event.target === item) {
        event.preventDefault();
        actions.select();
      }
    });
    return item;
  }

  if (state.gone !== undefined) item.append(make('p', 'gone', state.gone));
  if (state.where === 'change') {
    item.append(make('p', 'gone', 'Not applied. Make the change in the document if it is wanted.'));
  }
  for (const note of thread.notes) item.append(make('p', 'note', note));
  for (const reply of replies) item.append(comment(reply, false));

  const footer = make('footer', '');
  const source = make('span', 'source', reviewName(thread.review));
  source.title = thread.review;
  footer.append(source);
  const busy = state.pending !== undefined;
  if (state.where === 'gone') {
    const reattach = button(
      busy && state.pending === 'Reattaching…' ? state.pending : 'Reattach to selection',
      'Put this thread on the passage selected in the document, in its review document',
      actions.reattach,
    );
    reattach.disabled = busy;
    footer.append(reattach);
  }
  const next = thread.status === 'open' ? 'resolved' : 'open';
  const label = next === 'resolved' ? 'Resolve' : 'Reopen';
  const status = button(
    busy && state.pending !== 'Reattaching…' ? (state.pending ?? label) : label,
    next === 'resolved'
      ? 'Mark the thread resolved in its review document'
      : 'Open the thread again',
    () => {
      actions.setStatus(next);
    },
  );
  status.disabled = busy;
  footer.append(
    status,
    button('Open review', `Open ${thread.review} at this thread`, actions.openReview),
  );
  item.append(footer);
  const hint = make('p', 'hint', state.hint ?? '');
  hint.setAttribute('role', 'status');
  item.append(hint);
  return item;
}

export interface ReviewTabParts {
  /** The panel of the tab in the inspector. */
  readonly panel: HTMLElement;
  /** Where the round stands, with its buttons (ADR 0088), at the top of the tab. */
  readonly round: HTMLElement;
  /** The documents of the project in review (ADR 0211), at the end of the tab. */
  readonly documents: HTMLElement;
  readonly page: HTMLElement;
  /** The markers, in the page. */
  readonly markers: HTMLElement;
  /** The bar that sticks to the top, which a thread that is scrolled to must be under. */
  readonly bar: HTMLElement;
  editor(): StanzaEditor | undefined;
  /** The zoom of the desk, 1 for 100%. */
  zoom(): number;
  send(message: WebviewMessage): void;
  /** Shows the Review tab, opening the inspector or its drawer when it is closed. */
  showTab(): void;
}

export interface ReviewTab {
  /** Shows these threads, as the host sent them, and places them in the editor. */
  setThreads(threads: readonly ReviewThreadView[]): void;
  /** Places the threads again, as in a new or replaced document. */
  place(): void;
  /** Puts the markers at the height of their text again, as after an edit. */
  schedule(): void;
  layout(): void;
  /** Selects the thread of the passage at the selection of the editor, if there is one. */
  followSelection(): void;
  /** The host is done with a resolve, a reopen or a reattach. */
  done(key: string): void;
}

/** The text of a thread's highlight: who wrote the first comment, and what. */
function labelOf(thread: ReviewThreadView): string {
  const [first, ...replies] = thread.comments;
  const more = replies.length === 0 ? '' : ` (${String(replies.length)} more)`;
  return first === undefined ? thread.title : `${first.author}: ${first.text}${more}`;
}

export function createReviewTab(parts: ReviewTabParts): ReviewTab {
  let threads: readonly ReviewThreadView[] = [];
  let placements = new Map<string, PlacedThread['placement']>();
  /** The keys of the threads on the page, in the order of the text. */
  let ordered: readonly string[] = [];
  const markers = new Map<string, HTMLButtonElement>();
  const pending = new Map<string, string>();
  const hints = new Map<string, string>();
  let selected: string | undefined;
  let resolvedOpen = false;
  let frame: number | undefined;

  const list = make('div', 'review-threads');
  parts.panel.replaceChildren(parts.round, list, parts.documents);

  const threadOf = (key: string): ReviewThreadView | undefined =>
    threads.find((thread) => thread.key === key);

  function whereOf(thread: ReviewThreadView): { where: Where; gone?: string } {
    if (thread.change === true) return { where: 'change' };
    if (thread.status === 'resolved') return { where: 'resolved' };
    const placement = placements.get(thread.key);
    if (placement?.kind === 'range' || (placement?.kind === 'block' && !placement.changed)) {
      return { where: 'page' };
    }
    if (placement?.kind === 'block') {
      return {
        where: 'gone',
        gone: `The text has changed since the review: "${quoteLine(thread.quote)}" is not there.`,
      };
    }
    return { where: 'gone', gone: 'Its place is not in this document.' };
  }

  function place(): void {
    const editor = parts.editor();
    const shown = threads.filter((t) => t.change !== true && t.status === 'open');
    const placed =
      editor?.setReviewThreads(
        shown.map((thread): ThreadPlace => ({
          key: thread.key,
          ...(thread.anchor !== undefined ? { anchor: thread.anchor } : {}),
          ...(thread.position !== undefined ? { position: thread.position } : {}),
          ...(thread.quote !== undefined ? { quote: thread.quote } : {}),
          label: labelOf(thread),
        })),
      ) ?? [];
    placements = new Map(placed.map((p) => [p.key, p.placement]));
    const at = (placement: PlacedThread['placement']): number =>
      placement.kind === 'range' ? placement.from : placement.kind === 'block' ? placement.pos : -1;
    ordered = placed
      .filter(
        (p) =>
          p.placement.kind === 'range' || (p.placement.kind === 'block' && !p.placement.changed),
      )
      .sort((a, b) => at(a.placement) - at(b.placement))
      .map((p) => p.key);
    if (selected !== undefined && threadOf(selected) === undefined) selected = undefined;
    if (selected !== undefined) editor?.selectReviewThread(selected);

    markers.clear();
    for (const [index, key] of ordered.entries()) {
      const marker = make('button', 'review-marker', String(index + 1));
      marker.type = 'button';
      marker.dataset['thread'] = key;
      marker.classList.toggle('selected', key === selected);
      const thread = threadOf(key);
      marker.title =
        thread === undefined ? '' : `Review comment ${String(index + 1)}: ${thread.title}`;
      marker.setAttribute('aria-label', marker.title);
      marker.addEventListener('click', () => {
        parts.showTab();
        select(key, false);
        list.querySelector<HTMLElement>(`[data-thread="${CSS.escape(key)}"]`)?.focus();
      });
      markers.set(key, marker);
    }
    parts.markers.replaceChildren(...markers.values());
    render();
    layout();
  }

  function stateOf(thread: ReviewThreadView): ThreadState {
    const index = ordered.indexOf(thread.key);
    const where = whereOf(thread);
    const busy = pending.get(thread.key);
    const hint = hints.get(thread.key);
    return {
      ...(index >= 0 ? { number: index + 1 } : {}),
      ...where,
      selected: thread.key === selected,
      ...(busy !== undefined ? { pending: busy } : {}),
      ...(hint !== undefined ? { hint } : {}),
    };
  }

  function itemOf(thread: ReviewThreadView): HTMLElement {
    const key = thread.key;
    return renderThread(thread, stateOf(thread), {
      select: () => {
        select(key, true);
        list.querySelector<HTMLElement>(`[data-thread="${CSS.escape(key)}"]`)?.focus();
      },
      openReview: () => {
        parts.send({ type: 'open-review', key });
      },
      setStatus: (status) => {
        pending.set(key, status === 'resolved' ? 'Resolving…' : 'Reopening…');
        hints.delete(key);
        render();
        parts.send({ type: 'set-thread-status', key, status });
      },
      reattach: () => {
        const place = parts.editor()?.reattachPlace();
        if (place === undefined) return;
        if ('refused' in place) {
          hints.set(key, place.refused);
          render();
          return;
        }
        hints.delete(key);
        pending.set(key, 'Reattaching…');
        render();
        parts.send({ type: 'reattach-thread', key, place });
      },
    });
  }

  function section(title: string, items: readonly ReviewThreadView[], note?: string): HTMLElement {
    const part = make('section', 'inspector-section');
    part.append(make('h2', '', title));
    if (note !== undefined) part.append(make('p', 'muted', note));
    part.append(...items.map(itemOf));
    return part;
  }

  /** Draws the list again, keeping the focus on the thread that had it. */
  function render(): void {
    const focused =
      document.activeElement instanceof HTMLElement && list.contains(document.activeElement)
        ? document.activeElement.closest<HTMLElement>('[data-thread]')?.dataset['thread']
        : undefined;
    const by = (where: Where) => threads.filter((t) => whereOf(t).where === where);
    const onPage = ordered.flatMap((key) => threadOf(key) ?? []);
    const gone = by('gone');
    const changes = by('change');
    const resolved = by('resolved');
    const shown: HTMLElement[] = [];
    if (threads.length === 0) {
      shown.push(make('p', 'muted', 'No comments of reviewers yet.'));
    }
    if (onPage.length > 0) shown.push(section(`Open ${String(onPage.length)}`, onPage));
    else if (threads.length > 0) shown.push(section('Open', [], 'No open comments on the text.'));
    if (gone.length > 0) {
      shown.push(
        section(
          `Text gone ${String(gone.length)}`,
          gone,
          'Select the passage a thread is about, then Reattach to selection.',
        ),
      );
    }
    if (changes.length > 0) {
      shown.push(
        section(
          `Changes made in Word ${String(changes.length)}`,
          changes,
          'Changes to the text of the file. Stanza does not apply them.',
        ),
      );
    }
    if (resolved.length > 0) {
      const fold = make('details', 'inspector-section review-resolved');
      fold.open = resolvedOpen;
      const summary = make('summary', '', `Resolved ${String(resolved.length)}`);
      fold.append(summary, ...(resolvedOpen ? resolved.map(itemOf) : []));
      fold.addEventListener('toggle', () => {
        if (fold.open === resolvedOpen) return;
        resolvedOpen = fold.open;
        render();
      });
      shown.push(fold);
    }
    list.replaceChildren(...shown);
    if (focused !== undefined) {
      list.querySelector<HTMLElement>(`[data-thread="${CSS.escape(focused)}"]`)?.focus();
    }
  }

  function select(key: string | undefined, scroll: boolean): void {
    selected = key;
    const thread = key === undefined ? undefined : threadOf(key);
    if (thread?.status === 'resolved') resolvedOpen = true;
    const box = parts.editor()?.selectReviewThread(key);
    for (const [k, marker] of markers) marker.classList.toggle('selected', k === key);
    render();
    if (key !== undefined) {
      const item = list.querySelector<HTMLElement>(`[data-thread="${CSS.escape(key)}"]`);
      item?.scrollIntoView({ block: 'nearest' });
    }
    if (scroll && box !== undefined) {
      const top =
        box.top + window.scrollY - parts.bar.getBoundingClientRect().height - SCROLL_GAP_PX;
      window.scrollTo({ top: Math.max(0, top) });
    }
  }

  function schedule(): void {
    if (frame !== undefined) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      layout();
    });
  }

  function layout(): void {
    const editor = parts.editor();
    parts.markers.hidden = editor === undefined || ordered.length === 0;
    if (editor === undefined || ordered.length === 0) return;
    const zoom = parts.zoom();
    const boxes = new Map<string, ThreadBox>(editor.reviewThreadBoxes().map((b) => [b.key, b]));
    const keys = ordered.filter((key) => boxes.has(key));
    const origin = parts.page.getBoundingClientRect();
    const tops = stackTops(
      keys.map((key) => ({
        top: ((boxes.get(key)?.top ?? origin.top) - origin.top) / zoom,
        height: MARKER_PX,
      })),
      2,
    );
    for (const [key, marker] of markers) {
      const index = keys.indexOf(key);
      marker.hidden = index < 0;
      if (index >= 0) marker.style.top = `${String(tops[index] ?? 0)}px`;
    }
  }

  window.addEventListener('resize', schedule);

  return {
    setThreads(next) {
      threads = next;
      const keys = new Set(next.map((t) => t.key));
      for (const key of [...pending.keys()]) if (!keys.has(key)) pending.delete(key);
      for (const key of [...hints.keys()]) if (!keys.has(key)) hints.delete(key);
      place();
    },
    place,
    schedule,
    layout,
    followSelection() {
      const key = parts.editor()?.reviewThreadAtSelection();
      if (key !== undefined && key !== selected) select(key, false);
    },
    done(key) {
      if (!pending.delete(key)) return;
      render();
    },
  };
}
