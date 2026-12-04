import type { StyleName, Stylesheet, VariantMark } from '@stanza/core';
import { SCOPE_CLASS, markClass, paragraphClass } from '@stanza/css';
import { DEFAULT_VARIANTS } from '@stanza/format';
import type { StylesWebviewMessage } from '../../shared/styles-protocol.js';
import { el } from '../shared/dom.js';
import { MARK_TITLES, type GridCell, type GridRow } from './marks-grid.js';

/**
 * The inspector of a gap in the marks grid (ADR 0107): a mark that no style of a chain mentions.
 * It offers three answers, Declare it, Declare it with changes and Leave it off, and where to
 * write it when the bases have the same gap: in this style only, or in the first style of the
 * chain, where the gap starts. A preview shows the style's text with the mark as the answer
 * would draw it. Apply writes the answer; Next gap selects the next one.
 */

export type GapAnswer = 'declare' | 'declare-with-changes' | 'leave-off';

const ANSWERS: readonly {
  readonly id: GapAnswer;
  readonly title: string;
  readonly about: string;
}[] = [
  { id: 'declare', title: 'Declare it', about: 'with its usual look' },
  {
    id: 'declare-with-changes',
    title: 'Declare it with changes',
    about: 'and set its properties next',
  },
  { id: 'leave-off', title: 'Leave it off', about: 'on purpose; authors cannot use it here' },
];

/** The usual look of each mark, as Declare variant writes it, for the preview only. */
const PREVIEW_LOOK: Readonly<Record<VariantMark, Partial<CSSStyleDeclaration>>> = {
  strong: { fontWeight: 'bold' },
  emphasis: { fontStyle: 'italic' },
  link: { textDecoration: 'underline' },
  code: {},
};

export interface GapPanelOptions {
  readonly root: HTMLElement;
  readonly send: (message: StylesWebviewMessage) => void;
  /** Selects a style, from the breadcrumb. */
  readonly selectStyle: (name: StyleName) => void;
  /** Selects the next gap; false when there is none. */
  readonly nextGap: () => boolean;
  /** An answer was applied, in `style`; with changes, its properties are to be opened. */
  readonly applied: (style: StyleName, mark: VariantMark, withChanges: boolean) => void;
}

export interface GapPanel {
  /** Shows a gap, or hides for anything else; says whether it is shown. */
  show(cell: GridCell | undefined, rows: readonly GridRow[], stylesheet: Stylesheet): boolean;
}

export function createGapPanel(options: GapPanelOptions): GapPanel {
  const { root, send } = options;
  let answer: GapAnswer = 'declare';
  let whereStart = false;
  let shown: { cell: GridCell; rows: readonly GridRow[]; stylesheet: Stylesheet } | undefined;

  function radio(name: string, checked: boolean, change: () => void): HTMLInputElement {
    const input = el('input');
    input.type = 'radio';
    input.name = name;
    input.checked = checked;
    input.addEventListener('change', () => {
      if (input.checked) change();
    });
    return input;
  }

  function draw(): void {
    if (shown === undefined) return;
    const { cell, rows, stylesheet } = shown;
    const { style, mark } = cell;
    const start = cell.state.state === 'undeclared' ? cell.state.start : style;
    const label = (name: StyleName): string => stylesheet.paragraphStyles.get(name)?.label ?? name;
    const title = MARK_TITLES[mark];

    const crumb = el('nav', 'breadcrumb');
    crumb.setAttribute('aria-label', 'Selection path');
    const styleCrumb = el('button', 'crumb', label(style));
    styleCrumb.type = 'button';
    styleCrumb.addEventListener('click', () => {
      options.selectStyle(style);
    });
    crumb.append('Paragraph styles › ', styleCrumb, ' › ', el('b', 'crumb-current', title));

    const about = el(
      'p',
      'gap-about',
      `No style of the chain of ${label(style)} says anything about ${title.toLowerCase()}, so authors cannot use it there. Decide whether they may.`,
    );

    const answers = el('fieldset', 'gap-answers');
    answers.append(el('legend', undefined, 'Answer'));
    for (const each of ANSWERS) {
      const line = el('label', 'gap-answer');
      line.append(
        radio('gap-answer', answer === each.id, () => {
          answer = each.id;
          draw();
        }),
        el('b', undefined, ` ${each.title}`),
        el('span', 'muted', ` ${each.about}`),
      );
      answers.append(line);
    }

    const parts: HTMLElement[] = [crumb, about, answers];

    // Where it is written, when the bases have the same gap.
    const sharing = rows.filter((row) =>
      row.cells.some(
        (each) =>
          each.mark === mark &&
          each.state.state === 'undeclared' &&
          each.state.start === start &&
          row.name !== start,
      ),
    ).length;
    const target = whereStart && start !== style ? start : style;
    if (start !== style) {
      const where = el('fieldset', 'gap-where');
      where.append(el('legend', undefined, 'Write it'));
      const here = el('label');
      here.append(
        radio('gap-where', !whereStart, () => {
          whereStart = false;
          draw();
        }),
        ` In ${label(style)} only`,
      );
      const there = el('label');
      there.append(
        radio('gap-where', whereStart, () => {
          whereStart = true;
          draw();
        }),
        ` In ${label(start)}, and the ${String(sharing)} ${sharing === 1 ? 'style' : 'styles'} based on it that say nothing about ${title.toLowerCase()}`,
      );
      where.append(here, there);
      parts.push(where);
    }

    // The preview: the style's text with the mark as the answer draws it.
    const preview = el('div', `gap-preview sample-body ${SCOPE_CLASS}`);
    const text = el('p', paragraphClass(style));
    const marked = el('span', markClass(mark), 'the marked words');
    if (answer !== 'leave-off') Object.assign(marked.style, PREVIEW_LOOK[mark]);
    text.append('Some text with ', marked, ' in it.');
    preview.append(text);
    const previewNote = el(
      'p',
      'muted',
      answer === 'leave-off'
        ? `Preview: ${title.toLowerCase()} is not offered, so the words stay as they are.`
        : `Preview: ${title.toLowerCase()} with ${mark === 'code' ? 'the look of the text around it' : 'its usual look'}.`,
    );
    parts.push(preview, previewNote);

    const actions = el('div', 'gap-actions');
    const apply = el('button', 'primary', 'Apply');
    apply.type = 'button';
    apply.title = `Write the answer in ${target}`;
    apply.addEventListener('click', () => {
      send({
        type: 'set',
        path: ['paragraph-styles', target, 'variants', mark],
        value: answer === 'leave-off' ? false : DEFAULT_VARIANTS[mark],
      });
      options.applied(target, mark, answer === 'declare-with-changes');
    });
    const next = el('button', undefined, 'Next gap');
    next.type = 'button';
    next.title = 'Select the next undeclared mark, row by row';
    const none = el('span', 'muted');
    none.setAttribute('role', 'status');
    next.addEventListener('click', () => {
      none.textContent = options.nextGap() ? '' : 'No other gaps.';
    });
    actions.append(apply, next, none);
    parts.push(actions);
    root.replaceChildren(...parts);
  }

  return {
    show(cell, rows, stylesheet) {
      if (cell?.kind !== 'undeclared') {
        shown = undefined;
        root.hidden = true;
        return false;
      }
      const same = shown?.cell.style === cell.style && shown.cell.mark === cell.mark;
      if (!same) {
        answer = 'declare';
        whereStart = false;
      }
      shown = { cell, rows, stylesheet };
      draw();
      root.hidden = false;
      return true;
    },
  };
}
