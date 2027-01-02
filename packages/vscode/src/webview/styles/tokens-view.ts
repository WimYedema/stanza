import {
  stylesUsingToken,
  tokenUses,
  usesOfToken,
  type Stylesheet,
  type TokenKind,
  type TokenUse,
} from '@stanza/core';
import type { StylesWebviewMessage } from '../../shared/styles-protocol.js';
import { el } from '../shared/dom.js';
import { createColorForm, freeName, nameFrom, type ColorForm } from './color-form.js';
import { entriesOf, type Entry } from './families.js';

/**
 * The centre of the Theme view (ADR 0107): a sheet of the colour and the font tokens, each with a
 * swatch or a sample, its value and how many styles use it, and at the end of each kind a button
 * for a new token, which opens a form in its place (ADR 0050). A click selects a token for the
 * inspector, which edits it. Tokens are not renamed or removed here, since styles refer to them
 * by name.
 */

export interface TokensView {
  show(stylesheet: Stylesheet): void;
  setFind(text: string): void;
  /** The token selected, or undefined. */
  selected(): Entry | undefined;
  /** Selects a token, such as the one a token picker links to (ADR 0067). */
  select(kind: TokenKind, name: string): void;
  /** Selects no token, and brings the tokens of a kind into view if one is given. */
  clearSelection(kind?: TokenKind): void;
  /** A change was refused: says why in the form for a new token, if it is open. */
  refused(message: string): void;
}

const KEYS: Record<TokenKind, 'colors' | 'fonts'> = { color: 'colors', font: 'fonts' };
const KINDS: readonly (readonly [TokenKind, string, string])[] = [
  ['color', 'Colors', 'New color'],
  ['font', 'Fonts', 'New font'],
];

/** The families of a typed list, or undefined for none. */
export function familiesFrom(text: string): readonly string[] | undefined {
  const families = text
    .split(',')
    .map((family) => family.trim())
    .filter((family) => family !== '');
  return families.length === 0 ? undefined : families;
}

/** How a token is used, in a few words: "3 styles · 1 page layout", or "Not used". */
export function usedText(uses: readonly TokenUse[], kind: TokenKind, name: string): string {
  const styles = stylesUsingToken(uses, kind, name);
  const layouts = new Set(
    usesOfToken(uses, kind, name).flatMap(({ place }) =>
      place.kind === 'page-layout' ? [place.template] : [],
    ),
  ).size;
  const diagrams = usesOfToken(uses, kind, name).some(({ place }) => place.kind === 'diagrams');
  const parts = [
    ...(styles > 0 ? [`${String(styles)} ${styles === 1 ? 'style' : 'styles'}`] : []),
    ...(layouts > 0
      ? [`${String(layouts)} ${layouts === 1 ? 'page layout' : 'page layouts'}`]
      : []),
    ...(diagrams ? ['diagrams'] : []),
  ];
  return parts.length === 0 ? 'Not used' : parts.join(' · ');
}

export function createTokensView(
  root: HTMLElement,
  onSelect: (entry: Entry | undefined) => void,
  send: (message: StylesWebviewMessage) => void,
): TokensView {
  let stylesheet: Stylesheet | undefined;
  let tokens: readonly Entry[] = [];
  let uses: readonly TokenUse[] = [];
  let find = '';
  let selectedKey: string | undefined;
  /** The kind whose form for a new token is open, and the token it asked for. */
  let adding: TokenKind | undefined;
  /** The form for a new color, the one a property opens too (ADR 0205); fonts have their own. */
  let colorForm: ColorForm | undefined;
  let wanted: { readonly kind: TokenKind; readonly name: string } | undefined;
  const keyOf = (entry: { readonly kind: string; readonly name: string }): string =>
    `${entry.kind}:${entry.name}`;
  const selected = (): Entry | undefined => tokens.find((entry) => keyOf(entry) === selectedKey);

  // The form for a new font.
  const form = el('form', 'new-token');
  const name = el('input');
  name.type = 'text';
  name.placeholder = 'Body text';
  name.setAttribute('aria-label', 'Name');
  const value = el('input');
  value.type = 'text';
  value.setAttribute('aria-label', 'Families');
  const add = el('button', undefined, 'Add');
  add.type = 'submit';
  const cancel = el('button', undefined, 'Cancel');
  cancel.type = 'button';
  const status = el('p', 'status');
  status.setAttribute('role', 'status');
  form.append(name, value, add, cancel, status);
  value.placeholder = 'Calibri, Arial';
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submitFont();
  });
  cancel.addEventListener('click', () => {
    close();
    draw();
  });

  function close(): void {
    adding = undefined;
    colorForm = undefined;
    name.value = '';
    value.value = '';
    status.textContent = '';
  }

  function ask(kind: TokenKind, token: string, written: string | readonly string[]): void {
    wanted = { kind, name: token };
    send({ type: 'set', path: ['tokens', KEYS[kind], token], value: written });
  }

  function submitFont(): void {
    const typed = nameFrom(name.value);
    if (typed === undefined) {
      status.textContent = 'Give the font a name, such as Body text.';
      return;
    }
    const families = familiesFrom(value.value);
    if (families === undefined) {
      status.textContent = 'A font needs at least one family.';
      return;
    }
    status.textContent = '';
    ask('font', freeName(typed, stylesheet?.tokens.fonts ?? new Map()), families);
  }

  const newColorForm = (): ColorForm =>
    createColorForm({
      title: 'New color',
      hex: '',
      name: '',
      taken: stylesheet?.tokens.colors ?? new Map(),
      actions: [
        {
          text: 'Add',
          run: (hex, token) => {
            ask('color', token, hex);
          },
        },
      ],
      cancel: () => {
        close();
        draw();
      },
    });

  function tokenButton(entry: Entry): HTMLElement {
    const button = el('button', 'token');
    button.type = 'button';
    button.dataset['key'] = keyOf(entry);
    button.setAttribute('aria-pressed', String(keyOf(entry) === selectedKey));
    const used = el('span', 'used', usedText(uses, entry.kind as TokenKind, entry.name));
    if (entry.kind === 'color') {
      const hex = stylesheet?.tokens.colors.get(entry.name) ?? '';
      const swatch = el('span', 'swatch');
      swatch.style.background = hex;
      button.append(swatch, el('b', undefined, entry.name), el('span', 'value', hex), used);
    } else {
      const families = stylesheet?.tokens.fonts.get(entry.name) ?? [];
      const sample = el('span', 'font-sample', 'Aa');
      sample.style.fontFamily = families.map((family) => JSON.stringify(family)).join(', ');
      button.append(
        sample,
        el('b', undefined, entry.name),
        el('span', 'value', families.join(', ')),
        used,
      );
    }
    button.addEventListener('click', () => {
      selectedKey = keyOf(entry);
      draw();
      onSelect(entry);
    });
    return button;
  }

  function newButton(kind: TokenKind, title: string): HTMLElement {
    if (adding === kind) return colorForm?.element ?? form;
    const button = el('button', 'new-token-button', `+ ${title}`);
    button.type = 'button';
    button.dataset['newToken'] = kind;
    button.addEventListener('click', () => {
      close();
      adding = kind;
      if (kind === 'color') colorForm = newColorForm();
      draw();
      if (colorForm === undefined) name.focus();
      else colorForm.focus();
    });
    return button;
  }

  function draw(): void {
    // The form is moved, not made again: what has the focus in it keeps it.
    const open = colorForm?.element ?? form;
    const focused = open.contains(document.activeElement) ? document.activeElement : null;
    const wantedText = find.trim().toLowerCase();
    const sections = KINDS.map(([kind, title, newTitle]) => {
      const shown = tokens.filter(
        (entry) => entry.kind === kind && entry.name.toLowerCase().includes(wantedText),
      );
      const section = el('section', 'token-group');
      section.dataset['kind'] = kind;
      section.append(el('h2', undefined, `${title} · ${String(shown.length)}`));
      const list = el('div', 'token-list');
      list.append(...shown.map(tokenButton), newButton(kind, newTitle));
      section.append(list);
      return section;
    });
    root.replaceChildren(...sections);
    if (focused instanceof HTMLElement && open.isConnected) focused.focus();
  }

  function select(kind: TokenKind, tokenName: string): void {
    const entry = tokens.find((each) => each.kind === kind && each.name === tokenName);
    if (entry === undefined) return;
    selectedKey = keyOf(entry);
    draw();
    root
      .querySelector(`[data-key="${CSS.escape(selectedKey)}"]`)
      ?.scrollIntoView({ block: 'center' });
    onSelect(entry);
  }

  return {
    show(next) {
      stylesheet = next;
      tokens = entriesOf(next).filter((entry) => entry.family === 'theme');
      uses = tokenUses(next);
      const had = selectedKey;
      if (selected() === undefined) selectedKey = undefined;
      // A token asked for with the form is there now: the form closes and it is selected.
      const added = wanted;
      if (added !== undefined && next.tokens[KEYS[added.kind]].has(added.name)) {
        wanted = undefined;
        close();
        select(added.kind, added.name);
        return;
      }
      draw();
      if (had !== undefined && selectedKey === undefined) onSelect(undefined);
    },
    setFind(text) {
      find = text;
      draw();
    },
    selected,
    select,
    clearSelection(kind) {
      const had = selectedKey !== undefined;
      selectedKey = undefined;
      draw();
      if (kind !== undefined) {
        root.querySelector(`[data-kind="${kind}"]`)?.scrollIntoView({ block: 'start' });
      }
      if (had) onSelect(undefined);
    },
    refused(message) {
      wanted = undefined;
      if (colorForm !== undefined) colorForm.refused(message);
      else if (adding !== undefined) status.textContent = message;
    },
  };
}
