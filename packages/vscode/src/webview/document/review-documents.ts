/**
 * The documents of the project that are in review (ADR 0211), at the end of the Review tab: where
 * each stands, and one button that gets the comments of all. The host reads the Word files for it,
 * so the list is asked for when the part is opened first.
 */
import type {
  HostMessage,
  InReviewState,
  InReviewView,
  WebviewMessage,
} from '../../shared/protocol.js';
import { describeRound } from './review-round-bar.js';

type ListMessage = Extract<HostMessage, { type: 'review-documents' }>;

export interface ReviewDocuments {
  readonly element: HTMLElement;
  /** Shown once the project has a review folder on this computer. */
  setAvailable(available: boolean): void;
  show(list: ListMessage): void;
  /** Getting the comments is over, whether it worked or not. */
  done(): void;
}

const plural = (n: number, one: string): string => `${String(n)} ${one}${n === 1 ? '' : 's'}`;

/** What a line says, what its tooltip adds, and how it stands out. */
export function describeInReview(state: InReviewState): {
  readonly text: string;
  readonly title?: string;
  readonly tone?: 'new' | 'problem';
} {
  switch (state.kind) {
    case 'gone':
      return {
        text: 'File is gone',
        title:
          'It was sent for review from this computer, and is not in the review folder any more.',
        tone: 'problem',
      };
    case 'unreadable':
      return { text: 'Could not be read', title: state.message, tone: 'problem' };
    case 'nothing-new':
      return { text: 'Nothing new' };
    case 'got': {
      const changes = `${plural(state.changes, 'change')} in Word listed`;
      if (state.comments === 0) return { text: state.changes === 0 ? 'Nothing new' : changes };
      const added = `${plural(state.comments, 'comment')} added`;
      return {
        text: added,
        ...(state.changes === 0 ? {} : { title: `Also ${changes}.` }),
        tone: 'new',
      };
    }
    default: {
      const { text, title, due } = describeRound(state, {});
      return { text, title, ...(due === 'pull' ? { tone: 'new' as const } : {}) };
    }
  }
}

export function createReviewDocuments(send: (message: WebviewMessage) => void): ReviewDocuments {
  const element = document.createElement('details');
  element.className = 'inspector-section review-documents';
  element.hidden = true;
  const summary = document.createElement('summary');
  summary.textContent = 'Documents in review';
  const all = document.createElement('button');
  all.type = 'button';
  const GET_ALL = 'Get comments of all documents';
  all.textContent = GET_ALL;
  const found = document.createElement('p');
  found.className = 'review-found';
  found.setAttribute('role', 'status');
  const list = document.createElement('ul');
  const foreign = document.createElement('p');
  foreign.className = 'muted';
  element.append(summary, all, found, list, foreign);

  let busy = false;
  let rows: readonly InReviewView[] = [];
  const render = (): void => {
    all.textContent = busy ? 'Getting comments…' : GET_ALL;
    all.disabled = busy || rows.length === 0;
    all.classList.toggle(
      'due',
      rows.some((row) => row.state.kind === 'unpulled'),
    );
  };
  let asked = false;
  element.addEventListener('toggle', () => {
    if (!element.open || asked) return;
    asked = true;
    foreign.textContent = 'Reading the files…';
    send({ type: 'review-action', action: 'list' });
  });
  all.addEventListener('click', () => {
    busy = true;
    found.textContent = '';
    render();
    send({ type: 'review-action', action: 'get-all' });
  });

  function line(row: InReviewView): HTMLElement {
    const item = document.createElement('li');
    const said = describeInReview(row.state);
    const state = document.createElement('span');
    state.className = `review-state ${said.tone ?? ''}`.trim();
    state.textContent = said.text;
    state.title = said.title ?? '';
    const name = row.file === undefined ? row.title : `${row.title} (${row.file})`;
    const { path } = row;
    if (path === undefined) {
      const plain = document.createElement('span');
      plain.textContent = name;
      item.append(plain, state);
      return item;
    }
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'review-link';
    open.textContent = name;
    open.title = `Open ${path}`;
    open.setAttribute('aria-label', `${name}: ${said.text}`);
    open.addEventListener('click', () => {
      send({ type: 'review-document', path, action: 'open' });
    });
    item.append(open, state);
    if (row.state.kind === 'gone') {
      const forget = document.createElement('button');
      forget.type = 'button';
      forget.textContent = 'Remove';
      forget.title = 'Take this document off the list. The document itself stays.';
      forget.setAttribute('aria-label', `Remove ${name} from the list`);
      forget.addEventListener('click', () => {
        send({ type: 'review-document', path, action: 'forget' });
      });
      item.append(forget);
    }
    return item;
  }

  render();
  return {
    element,
    setAvailable(available) {
      element.hidden = !available;
    },
    show(message) {
      // A list that comes by itself keeps the focus, and has nothing to sum up.
      const at = [...list.querySelectorAll('button')].findIndex(
        (button) => button === document.activeElement,
      );
      rows = message.documents;
      summary.textContent = `Documents in review ${String(rows.length)}`;
      found.textContent = message.summary ?? '';
      list.replaceChildren(...rows.map(line));
      foreign.textContent =
        rows.length === 0
          ? 'None yet. A document is in review when its Word file is in the review folder.'
          : message.foreign === 0
            ? ''
            : `The review folder also has ${plural(message.foreign, 'Word file')} that ${message.foreign === 1 ? 'is' : 'are'} not from this project.`;
      if (at >= 0) list.querySelectorAll('button')[at]?.focus();
      render();
    },
    done() {
      busy = false;
      render();
    },
  };
}
