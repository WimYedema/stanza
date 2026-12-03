import type { Stylesheet } from '@stanza/core';
import { el } from '../shared/dom.js';
import { entriesOf, type Entry } from './families.js';

/**
 * The centre of the Theme view (ADR 0107): the colour and font tokens, each with a swatch or a
 * sample and its value. A click selects a token for the inspector, which edits it (ADR 0050).
 */

export interface TokensView {
  show(stylesheet: Stylesheet): void;
  setFind(text: string): void;
  /** The token selected, or undefined. */
  selected(): Entry | undefined;
  /** Selects a token, such as the one a token picker links to (ADR 0067). */
  select(kind: 'color' | 'font', name: string): void;
}

export function createTokensView(
  root: HTMLElement,
  onSelect: (entry: Entry | undefined) => void,
): TokensView {
  let stylesheet: Stylesheet | undefined;
  let tokens: readonly Entry[] = [];
  let find = '';
  let selectedKey: string | undefined;
  const keyOf = (entry: Entry): string => `${entry.kind}:${entry.name}`;
  const selected = (): Entry | undefined => tokens.find((entry) => keyOf(entry) === selectedKey);

  function tokenButton(entry: Entry): HTMLElement {
    const button = el('button', 'token');
    button.type = 'button';
    button.dataset['key'] = keyOf(entry);
    button.setAttribute('aria-pressed', String(keyOf(entry) === selectedKey));
    if (entry.kind === 'color') {
      const value = stylesheet?.tokens.colors.get(entry.name) ?? '';
      const swatch = el('span', 'swatch');
      swatch.style.background = value;
      button.append(swatch, el('b', undefined, entry.name), el('span', 'value', value));
    } else {
      const families = stylesheet?.tokens.fonts.get(entry.name) ?? [];
      const sample = el('span', 'font-sample', 'Aa');
      sample.style.fontFamily = families.map((family) => JSON.stringify(family)).join(', ');
      button.append(
        sample,
        el('b', undefined, entry.name),
        el('span', 'value', families.join(', ')),
      );
    }
    button.addEventListener('click', () => {
      selectedKey = keyOf(entry);
      draw();
      onSelect(entry);
    });
    return button;
  }

  function draw(): void {
    const wanted = find.trim().toLowerCase();
    const sections = (
      [
        ['color', 'Colours'],
        ['font', 'Fonts'],
      ] as const
    ).map(([kind, title]) => {
      const shown = tokens.filter(
        (entry) => entry.kind === kind && entry.name.toLowerCase().includes(wanted),
      );
      const section = el('section', 'token-group');
      section.append(el('h2', undefined, `${title} · ${String(shown.length)}`));
      const list = el('div', 'token-list');
      list.append(...shown.map(tokenButton));
      section.append(list);
      return section;
    });
    root.replaceChildren(...sections);
  }

  return {
    show(next) {
      stylesheet = next;
      tokens = entriesOf(next).filter((entry) => entry.family === 'theme');
      const had = selectedKey;
      if (selected() === undefined) selectedKey = undefined;
      draw();
      if (had !== undefined && selectedKey === undefined) onSelect(undefined);
    },
    setFind(text) {
      find = text;
      draw();
    },
    selected,
    select(kind, name) {
      const entry = tokens.find((each) => each.kind === kind && each.name === name);
      if (entry === undefined) return;
      selectedKey = keyOf(entry);
      draw();
      root
        .querySelector(`[data-key="${CSS.escape(selectedKey)}"]`)
        ?.scrollIntoView({ block: 'center' });
      onSelect(entry);
    },
  };
}
