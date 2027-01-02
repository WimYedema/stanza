/**
 * The bar of the tutorial, with how many steps are done and what comes next, and the ticks beside
 * the headings of the finished ones (ADR 0222).
 */
import type { StanzaEditor } from '@stanza/editor';
import type { ReviewRoundView, ReviewThreadView } from '../../shared/protocol.js';
import { tutorialPart, tutorialSteps, type TutorialStep } from './tutorial.js';

export interface TutorialParts {
  readonly bar: HTMLElement;
  /** The sheet, which the places of the ticks are measured from. */
  readonly page: HTMLElement;
  readonly ticks: HTMLElement;
  /** Has a screen reader say a text. */
  readonly heard: (text: string) => void;
  readonly editor: () =>
    | Pick<StanzaEditor, 'getDocument' | 'getStylesheet' | 'blockElement' | 'editorBlock'>
    | undefined;
  readonly zoom: () => number;
  /** Goes to a block of the document. */
  readonly goTo: (block: number) => void;
  readonly undo: () => void;
  readonly act: (action: 'start-again' | 'new-project' | 'feedback') => void;
}

export interface TutorialBar {
  /** Another document is shown, or none. */
  start(): void;
  /** The document or the stylesheet changed. */
  refresh(): void;
  /** Places the ticks again with the next frame, as after the text moved. */
  schedule(): void;
  wordFile(opened: boolean): void;
  review(change: {
    readonly round?: ReviewRoundView;
    readonly threads?: readonly ReviewThreadView[];
  }): void;
}

/** The space between a tick and the text of its heading, and the size of a tick, in pixels. */
const GAP_PX = 10;
const TICK_PX = 22;

export function createTutorialBar(parts: TutorialParts): TutorialBar {
  const { bar, page, ticks } = parts;
  let part: number | undefined;
  let steps: readonly TutorialStep[] = [];
  let opened: boolean | undefined;
  let round: ReviewRoundView | undefined;
  let threads: readonly ReviewThreadView[] | undefined;
  let drawn = '';
  let frame: number | undefined;
  const marks = new Map<string, HTMLElement>();

  const button = (label: string, act: () => void): HTMLButtonElement => {
    const made = document.createElement('button');
    made.type = 'button';
    made.textContent = label;
    made.addEventListener('click', act);
    return made;
  };
  const again = (): HTMLButtonElement =>
    button('Start again…', () => {
      parts.act('start-again');
    });

  function buttons(next: TutorialStep | undefined, missing: boolean): HTMLButtonElement[] {
    if (missing) return [button('Undo', parts.undo), again()];
    if (next === undefined) {
      const own = button('Start a document of your own', () => {
        parts.act('new-project');
      });
      own.className = 'primary';
      const tell = button('Tell us what was unclear', () => {
        parts.act('feedback');
      });
      return [own, tell, again()];
    }
    const go = button(`Next: ${next.title}`, () => {
      const at = steps.find((step) => step.id === next.id)?.block;
      if (at !== undefined) parts.goTo(at);
    });
    go.className = 'primary';
    return [go, again()];
  }

  function draw(): void {
    const missing = steps.some((step) => step.block === undefined);
    const done = steps.filter((step) => step.done).length;
    const next = steps.find((step) => !step.done);
    const text = missing
      ? 'Tutorial: a step is missing from the document.'
      : next === undefined
        ? `Tutorial: all ${String(steps.length)} steps done`
        : `Tutorial: ${String(done)} of ${String(steps.length)} steps done`;
    // Drawn again only when it says something else, so that the focus stays on a button in it.
    const key = `${text}\n${missing ? '' : (next?.id ?? '')}`;
    if (key === drawn) return;
    drawn = key;
    const focused = bar.contains(document.activeElement);
    const label = document.createElement('span');
    label.textContent = text;
    bar.replaceChildren(label, ...buttons(next, missing));
    if (focused) bar.querySelector('button')?.focus();
  }

  function drawTicks(): void {
    for (const { id, done } of steps) {
      const known = marks.get(id);
      if (!done) {
        known?.remove();
        marks.delete(id);
      } else if (known === undefined) {
        const mark = document.createElement('span');
        mark.className = 'tutorial-tick';
        mark.textContent = '✓';
        mark.title = 'Done';
        mark.setAttribute('role', 'img');
        mark.setAttribute('aria-label', 'Done');
        marks.set(id, mark);
        ticks.append(mark);
      }
    }
  }

  function place(): void {
    const editor = parts.editor();
    if (editor === undefined) return;
    const zoom = parts.zoom();
    const origin = page.getBoundingClientRect();
    for (const { id, block } of steps) {
      const mark = marks.get(id);
      if (mark === undefined || block === undefined) continue;
      const heading = editor.blockElement(editor.editorBlock(block));
      mark.hidden = heading === undefined;
      if (heading === undefined) continue;
      const box = heading.getBoundingClientRect();
      mark.style.top = `${String((box.top - origin.top + box.height / 2) / zoom - TICK_PX / 2)}px`;
      mark.style.left = `${String((box.left - origin.left) / zoom - TICK_PX - GAP_PX)}px`;
    }
  }

  function schedule(): void {
    if (part === undefined || frame !== undefined) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      place();
    });
  }
  window.addEventListener('resize', schedule);

  function refresh(tell = true): void {
    const editor = parts.editor();
    const content = editor?.getDocument().document;
    if (part === undefined || editor === undefined || content === undefined) return;
    const before = new Set(steps.filter((step) => step.done).map((step) => step.id));
    steps = tutorialSteps(part, {
      document: content,
      stylesheet: editor.getStylesheet(),
      wordFile: opened === true,
      threads: threads ?? [],
      ...(round !== undefined ? { round } : {}),
    });
    draw();
    drawTicks();
    schedule();
    const news = steps.flatMap(({ id, done }, index) =>
      done && !before.has(id) ? [String(index + 1)] : [],
    );
    if (!tell || news.length === 0) return;
    const count = steps.filter((step) => step.done).length;
    parts.heard(
      `Step ${news.join(' and ')} done. ${String(count)} of ${String(steps.length)} steps done.`,
    );
  }

  return {
    start() {
      const content = parts.editor()?.getDocument().document;
      part = content === undefined ? undefined : tutorialPart(content);
      steps = [];
      drawn = '';
      marks.clear();
      ticks.replaceChildren();
      bar.hidden = part === undefined;
      ticks.hidden = part === undefined;
      refresh(false);
    },
    refresh: () => {
      refresh();
    },
    schedule,
    wordFile(next) {
      // What is known from the start is not news.
      const news = opened !== undefined;
      opened = next;
      refresh(news);
    },
    review(change) {
      const news = change.round === undefined ? threads !== undefined : round !== undefined;
      round = change.round ?? round;
      threads = change.threads ?? threads;
      refresh(news);
    },
  };
}
