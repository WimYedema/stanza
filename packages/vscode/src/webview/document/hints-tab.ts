import type { HintKind } from '@stanza/core';
import type { DocumentHint, EditorHint, StanzaEditor } from '@stanza/editor';
import { el, redrawKeepingFocus } from '../shared/dom.js';

/**
 * The Hints tab of the inspector (ADR 0152): every hint of the document, not only those of the
 * blocks touched in the session (ADR 0132), grouped by kind with a count, each with the first words
 * of its block, Apply and Dismiss; each kind with Apply all and Dismiss all. Apply all is one change
 * of the file, so one Undo takes it back. Dismissed hints are listed under Show dismissed, with
 * Restore. The tab is hidden when there are no hints.
 */

export interface HintsTabHost {
  editor(): StanzaEditor | undefined;
  /** Uses a hint as its menu does: converts it, or opens its action in the Properties tab. */
  use(hint: EditorHint): void;
  /** Dismisses a hint as its menu does, and keeps the dismissal for this person. */
  dismiss(hint: EditorHint): void;
  /** Takes back the dismissal of a hint. */
  restore(key: string): void;
  /** Sends the editor's changes to the host now, so that a run of conversions is one change. */
  flush(): void;
  /** Says something in the live region. */
  say(text: string): void;
  /** Shows the count on the tab and on the rail. */
  count(count: number): void;
  /** Hides the tab, or shows it again. */
  hidden(hidden: boolean): void;
  /** Whether the tab can be seen; its list is drawn only then. */
  visible(): boolean;
  /** Marks the tab's title, or takes the mark off, while it has news not seen (ADR 0152). */
  marked(marked: boolean): void;
  /** Tells the host that the news of the document was said, so that it is not said again. */
  seen(): void;
}

export interface HintsTab {
  /** Looks for hints again a moment after the document changed; never on each key. */
  schedule(): void;
  /** Looks for hints now, and draws them if the tab can be seen. */
  refresh(): void;
  /**
   * The kinds of hint that came since the person last opened the document, and the version now:
   * the tab says once which of the document's hints are of them (ADR 0152).
   */
  news(version: string, kinds: readonly string[]): void;
}

/** The groups of the tab, each a kind or kinds of hint, in the author's words (ADR 0146). */
export const HINT_GROUPS: readonly {
  readonly label: string;
  readonly kinds: readonly HintKind[];
}[] = [
  {
    label: 'Headings',
    kinds: ['bold-line-heading', 'larger-line-heading', 'typed-heading-number'],
  },
  { label: 'Lists and captions typed as text', kinds: ['typed-list', 'typed-caption'] },
  { label: 'Bold lead-ins', kinds: ['lead-in'] },
  { label: 'Title and properties', kinds: ['typed-title', 'typed-properties', 'no-title-matter'] },
  { label: 'Tables that could have column types', kinds: ['table-data'] },
  { label: 'Sections that could have properties', kinds: ['create-records', 'add-field'] },
  { label: 'References', kinds: ['typed-reference'] },
];

/** How long the tab waits after a change before it looks again. */
const LOOK_DELAY_MS = 400;
/** The most conversions Apply all makes, so that a hint that comes back cannot loop. */
const MAX_APPLIED = 500;

const groupOf = (kind: HintKind): string =>
  HINT_GROUPS.find((group) => group.kinds.includes(kind))?.label ?? 'Other';

/** Whether Apply all can use a hint: not one that opens the Properties tab (ADR 0134). */
const applies = (hint: EditorHint): boolean => hint.conversion.type !== 'open';

export function createHintsTab(root: HTMLElement, host: HintsTabHost): HintsTab {
  let found: readonly DocumentHint[] = [];
  let showDismissed = false;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  let drawn: string | undefined;
  /** What is new since the last version that opened the document, until it is said. */
  let news: { readonly version: string; readonly kinds: ReadonlySet<string> } | undefined;
  /** What the tab says of it, once it has drawn it. */
  let said: string | undefined;

  /** The open hints of the kinds that are new, by group, as the notice says them. */
  const newGroups = (): string[] => {
    if (news === undefined) return [];
    const kinds = news.kinds;
    const fresh = found.filter((each) => !each.dismissed && kinds.has(each.hint.kind));
    const labels = [...new Set(fresh.map((each) => groupOf(each.hint.kind)))];
    return labels.map((label) => {
      const n = fresh.filter((each) => groupOf(each.hint.kind) === label).length;
      return `${label} (${String(n)})`;
    });
  };

  const look = (): void => {
    found = host.editor()?.documentHints() ?? [];
    const open = found.filter((each) => !each.dismissed).length;
    host.count(open);
    host.hidden(found.length === 0);
    // A document with nothing new to say is done with the news at once.
    if (news !== undefined && newGroups().length === 0) {
      news = undefined;
      host.marked(false);
      host.seen();
    }
  };

  function go(hint: EditorHint): void {
    const editor = host.editor();
    if (editor === undefined) return;
    editor.selectAt(hint.span?.from ?? hint.from + 1);
    editor.focus();
  }

  /** Applies every hint of a group from the end of the document, looking again after each one. */
  function applyAll(label: string): void {
    const editor = host.editor();
    if (editor === undefined) return;
    host.flush();
    const tried = new Set<string>();
    let applied = 0;
    for (let round = 0; round < MAX_APPLIED; round++) {
      const next = editor
        .documentHints()
        .filter(
          (each) =>
            !each.dismissed &&
            groupOf(each.hint.kind) === label &&
            applies(each.hint) &&
            !tried.has(`${each.hint.key}@${String(each.hint.from)}`),
        )
        .at(-1);
      if (next === undefined) break;
      tried.add(`${next.hint.key}@${String(next.hint.from)}`);
      if (editor.useHint(next.hint)) applied += 1;
    }
    host.flush();
    host.say(applied === 1 ? 'One hint applied.' : `${String(applied)} hints applied.`);
    refresh();
  }

  function dismissAll(label: string): void {
    const hints = found.filter((each) => !each.dismissed && groupOf(each.hint.kind) === label);
    for (const each of hints) host.dismiss(each.hint);
    host.say(
      hints.length === 1 ? 'One hint dismissed.' : `${String(hints.length)} hints dismissed.`,
    );
    refresh();
  }

  const button = (text: string, title: string, run: () => void): HTMLButtonElement => {
    const made = el('button', 'link-button', text);
    made.type = 'button';
    made.title = title;
    made.addEventListener('click', run);
    return made;
  };

  function entry(each: DocumentHint): HTMLElement {
    const { hint } = each;
    const line = el('li', 'hint-entry');
    const where = el('button', 'hint-place', each.excerpt === '' ? '(empty block)' : each.excerpt);
    where.type = 'button';
    where.title = `Go to the block: ${hint.why}`;
    where.addEventListener('click', () => {
      go(hint);
    });
    const label = el('span', 'hint-label', hint.label);
    const actions = el('span', 'hint-actions');
    if (each.dismissed) {
      actions.append(
        button('Restore', 'Show this hint again, in the margin and here', () => {
          host.restore(hint.key);
          refresh();
        }),
      );
    } else {
      actions.append(
        button(applies(hint) ? 'Apply' : 'Open', hint.why, () => {
          host.use(hint);
          refresh();
        }),
        button('Dismiss', 'Hide this hint for this block, for you', () => {
          host.dismiss(hint);
          refresh();
        }),
      );
    }
    line.append(where, label, actions);
    return line;
  }

  function draw(): void {
    const open = found.filter((each) => !each.dismissed);
    const dismissed = found.filter((each) => each.dismissed);
    const key = JSON.stringify([
      found.map((each) => [each.hint.key, each.hint.from, each.dismissed, each.excerpt]),
      showDismissed,
      news !== undefined,
      said,
    ]);
    if (key === drawn) return;
    drawn = key;
    const parts: HTMLElement[] = [];
    if (news !== undefined) {
      // Said once, when the tab is seen; then the mark goes and the host keeps that it was said.
      said = `New in ${news.version}: ${newGroups().join(', ')}. These hints are for what was written before they came.`;
      news = undefined;
      host.marked(false);
      host.seen();
    }
    if (said !== undefined) parts.push(el('p', 'hint-news', said));
    if (open.length === 0) {
      parts.push(el('p', 'muted', 'No hints are open in this document.'));
    }
    const labels = [...new Set(open.map((each) => groupOf(each.hint.kind)))];
    for (const label of labels) {
      const members = open.filter((each) => groupOf(each.hint.kind) === label);
      const section = el('section', 'inspector-section hint-group');
      const head = el('h2', undefined, `${label} (${String(members.length)})`);
      const actions = el('div', 'inspector-actions');
      if (members.some((each) => applies(each.hint))) {
        actions.append(
          button(
            'Apply all',
            `Apply every hint of "${label}" as one change, which one Undo takes back`,
            () => {
              applyAll(label);
            },
          ),
        );
      }
      actions.append(
        button('Dismiss all', `Hide every hint of "${label}" in this document, for you`, () => {
          dismissAll(label);
        }),
      );
      const list = el('ul', 'hint-list');
      list.append(...members.map(entry));
      section.append(head, actions, list);
      parts.push(section);
    }
    if (dismissed.length > 0) {
      const toggle = button(
        showDismissed
          ? `Hide the ${String(dismissed.length)} dismissed`
          : `Show dismissed (${String(dismissed.length)})`,
        'The hints you dismissed in this document, to restore one',
        () => {
          showDismissed = !showDismissed;
          drawn = undefined;
          draw();
        },
      );
      toggle.setAttribute('aria-expanded', String(showDismissed));
      parts.push(toggle);
      if (showDismissed) {
        const list = el('ul', 'hint-list dismissed');
        list.append(...dismissed.map(entry));
        parts.push(list);
      }
    }
    redrawKeepingFocus(root, () => {
      root.replaceChildren(...parts);
    });
  }

  function refresh(): void {
    clearTimeout(waiting);
    waiting = undefined;
    look();
    if (host.visible()) draw();
    else drawn = undefined;
  }

  return {
    schedule() {
      clearTimeout(waiting);
      waiting = setTimeout(refresh, LOOK_DELAY_MS);
    },
    refresh,
    news(version, kinds) {
      news = { version, kinds: new Set(kinds) };
      said = undefined;
      host.marked(true);
      refresh();
    },
  };
}
