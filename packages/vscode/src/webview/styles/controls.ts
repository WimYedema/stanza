import type {
  Border,
  LineSpacing,
  PropertyState,
  PropertyType,
  StyleName,
  Tokens,
  LabelWidth,
} from '@stanza/core';
import type { NewColor, Value } from '../../shared/styles-protocol.js';
import { el, option } from '../shared/dom.js';
import { createColorPicker, type ColorPickerOptions } from './color-picker.js';
import { LINE_SPACING_RULES, colorText, numberFrom, titleOf } from '../shared/style-properties.js';

/** The controls of the style panel (ADR 0037), one for each type of property. */

/**
 * A change of a value, or `null` to take the property off; `added` is a color that the value names
 * and that the theme gets in the same change (ADR 0205).
 */
export type Commit = (value: Value | null, added?: NewColor) => void;

export interface Control {
  readonly node: HTMLElement;
  /**
   * Shows what the style sets itself and, in its place, what it has from a base. The file is the
   * truth, so the control is overwritten even when it has the focus (after an undo, say).
   */
  show(own: unknown, inherited: string | undefined): void;
  /** Where the value comes from, when it is not the style or a base: the theme token. */
  origin?(own: unknown): string | undefined;
}

const inheritedLabel = (inherited: string | undefined): string =>
  inherited === undefined ? '(not set)' : `(from base: ${inherited})`;

export function numberControl(
  type: Extract<PropertyType, { kind: 'number' }>,
  commit: Commit,
): Control {
  const input = el('input');
  input.type = 'number';
  input.step = 'any';
  if (type.range !== 'any') input.min = '0';
  input.addEventListener('change', () => {
    const value = numberFrom(input.value);
    if (value !== undefined) commit(value);
  });
  const node = el('span', 'control');
  node.append(input, el('span', 'unit', type.unit));
  return {
    node,
    show(own, inherited) {
      input.value = typeof own === 'number' ? String(own) : '';
      input.placeholder = inherited ?? '';
    },
  };
}

/** A list of words to choose from, where the first option is for what the style does not set. */
export function selectControl(
  choices: readonly { readonly value: string; readonly text: string }[],
  toValue: (chosen: string) => Value,
  commit: Commit,
  own: (value: unknown) => string,
): Control {
  const select = el('select');
  const none = option('', '');
  select.append(none, ...choices.map((choice) => option(choice.value, choice.text)));
  select.addEventListener('change', () => {
    commit(select.value === '' ? null : toValue(select.value));
  });
  return {
    node: select,
    show(value, inherited) {
      none.textContent = inheritedLabel(inherited);
      select.value = value === undefined ? '' : own(value);
    },
  };
}

export const booleanControl = (commit: Commit): Control =>
  selectControl(
    [
      { value: 'true', text: 'Yes' },
      { value: 'false', text: 'No' },
    ],
    (chosen) => chosen === 'true',
    commit,
    String,
  );

export const choiceControl = (values: readonly string[], commit: Commit): Control =>
  selectControl(
    values.map((value) => ({ value, text: titleOf(value) })),
    (chosen) => chosen,
    commit,
    String,
  );

/** A line of text. */
export function textControl(
  commit: Commit,
  format: (own: unknown) => string,
  parse: (text: string) => Value | null,
): Control {
  const input = el('input');
  input.type = 'text';
  input.addEventListener('change', () => {
    commit(parse(input.value));
  });
  return {
    node: input,
    show(own, inherited) {
      input.value = own === undefined ? '' : format(own);
      input.placeholder = inherited ?? '';
    },
  };
}

export type TokenKind = 'color' | 'font';

/** Shows a token in the Theme tab. */
export type OpenToken = (kind: TokenKind, name: string) => void;

const CUSTOM = '\u0000custom';

/** A font as CSS: every family quoted, so that no name can end the declaration. */
const cssFamilies = (families: readonly string[]): string =>
  families.map((family) => JSON.stringify(family)).join(', ');

/** What the list of colors of a property needs beside what it is set to (ADR 0205). */
export type ColorContext = Omit<ColorPickerOptions, 'pick'>;

interface TokenPicker {
  readonly node: HTMLElement;
  show(own: unknown, inherited: string | undefined): void;
}

/** The name of the token a value is, or undefined for a raw value or none. */
const tokenName = (value: unknown): string | undefined => {
  const token = value as { kind?: unknown; name?: unknown } | string | undefined;
  if (typeof token === 'string') return token;
  return token?.kind === 'token' && typeof token.name === 'string' ? token.name : undefined;
};

/** The link from a property to the token it names in the Theme tab (ADR 0067), and a warning. */
function tokenLink(
  kind: TokenKind,
  open: OpenToken,
): {
  readonly link: HTMLElement;
  readonly warning: HTMLElement;
  readonly show: (target: string | undefined, custom: boolean) => void;
} {
  const link = el('button', 'token-link', '\u2192');
  link.type = 'button';
  let target: string | undefined;
  link.addEventListener('click', () => {
    if (target !== undefined) open(kind, target);
  });
  const warning = el('span', 'warning', `Not a ${kind} of the theme. Pick one.`);
  return {
    link,
    warning,
    show(next, custom) {
      target = next;
      warning.hidden = !custom;
      link.hidden = target === undefined;
      link.title = target === undefined ? '' : `Show ${target} in the Theme tab`;
      link.setAttribute('aria-label', link.title);
    },
  };
}

/**
 * The list of colors with the link to the theme. A value that is not a color of the theme is shown
 * as "Custom" with a warning, until one is picked (ADR 0066).
 */
function colorPicker(
  context: ColorContext,
  tokens: () => Tokens,
  pick: (name: string | null, added?: NewColor) => void,
  open: OpenToken,
): TokenPicker {
  const picker = createColorPicker({ ...context, pick });
  const { link, warning, show } = tokenLink('color', open);
  const node = el('span', 'control tokens');
  node.append(picker.node, link, warning);
  return {
    node,
    show(own, inherited) {
      const known = tokens().colors;
      const chosen = tokenName(own);
      const custom = own !== undefined && (chosen === undefined || !known.has(chosen));
      const hex = (own as { hex?: unknown } | undefined)?.hex;
      picker.show(
        chosen ?? (typeof hex === 'string' ? hex : undefined),
        inheritedLabel(inherited),
        inherited,
      );
      const shown = own === undefined ? inherited : chosen;
      show(shown !== undefined && known.has(shown) ? shown : undefined, custom);
    },
  };
}

/**
 * A list of the theme's fonts with a sample. A value that is not a token of the
 * theme is shown as "Custom" with a warning, until a token is picked (ADR 0066).
 */
function fontPicker(
  tokens: () => Tokens,
  pick: (name: string | null) => void,
  open: OpenToken,
): TokenPicker {
  const select = el('select');
  const sample = el('span', 'sample', 'Aa');
  const { link, warning, show } = tokenLink('font', open);
  const node = el('span', 'control tokens');
  node.append(select, sample, link, warning);
  select.addEventListener('change', () => {
    if (select.value !== CUSTOM) pick(select.value === '' ? null : select.value);
  });
  return {
    node,
    show(own, inherited) {
      const known = tokens().fonts;
      const chosen = tokenName(own);
      const custom = own !== undefined && (chosen === undefined || !known.has(chosen));
      select.replaceChildren(
        option('', inheritedLabel(inherited)),
        ...(custom ? [option(CUSTOM, 'Custom')] : []),
        ...[...known.keys()].map((name) => option(name, name)),
      );
      select.value = own === undefined ? '' : custom ? CUSTOM : (chosen ?? '');
      const shown = own === undefined ? inherited : chosen;
      const families = shown === undefined ? undefined : known.get(shown);
      show(families === undefined ? undefined : shown, custom);
      sample.style.fontFamily = families === undefined ? '' : cssFamilies(families);
    },
  };
}

/** A color of the theme, or a font when there is no context of a color. */
export function tokenControl(
  tokens: () => Tokens,
  commit: Commit,
  open: OpenToken,
  color?: ColorContext,
): Control {
  const picker =
    color === undefined
      ? fontPicker(tokens, commit, open)
      : colorPicker(color, tokens, commit, open);
  return {
    node: picker.node,
    show(own, inherited) {
      picker.show(own, inherited);
    },
    origin(own) {
      const known = tokens()[color === undefined ? 'fonts' : 'colors'];
      const name = (own as { name?: unknown } | undefined)?.name;
      return typeof name === 'string' && known.has(name) ? `Theme: ${name}` : undefined;
    },
  };
}

export function lineSpacingControl(commit: Commit): Control {
  const rules = el('select');
  const none = option('', '');
  rules.append(none, ...LINE_SPACING_RULES.map((rule) => option(rule.rule, rule.title)));
  const amount = el('input');
  amount.type = 'number';
  amount.step = 'any';
  amount.min = '0';
  const send = (): void => {
    const rule = LINE_SPACING_RULES.find((candidate) => candidate.rule === rules.value);
    if (rule === undefined) {
      commit(null);
      return;
    }
    const typed = numberFrom(amount.value);
    commit({ [rule.rule]: typeof typed === 'number' ? typed : rule.start });
  };
  rules.addEventListener('change', send);
  amount.addEventListener('change', () => {
    if (rules.value !== '') send();
  });
  const node = el('span', 'control');
  node.append(rules, amount);
  return {
    node,
    show(own, inherited) {
      none.textContent = inheritedLabel(inherited);
      const spacing = own as LineSpacing | undefined;
      rules.value = spacing?.rule ?? '';
      amount.value =
        spacing === undefined
          ? ''
          : String(spacing.rule === 'multiple' ? spacing.factor : spacing.pt);
    },
  };
}

/** The width of a label column (ADR 0182): from the labels, a part of the table, or points. */
export function labelWidthControl(commit: Commit): Control {
  const kinds = el('select');
  const none = option('', '');
  kinds.append(
    none,
    option('auto', 'Automatic'),
    option('percent', 'Percent'),
    option('points', 'Points'),
  );
  const amount = el('input');
  amount.type = 'number';
  amount.step = 'any';
  amount.min = '0';
  amount.setAttribute('aria-label', 'Width of the label column');
  const send = (value: number): void => {
    commit(kinds.value === 'percent' ? `${String(value)}%` : value);
  };
  kinds.addEventListener('change', () => {
    if (kinds.value === '') commit(null);
    else if (kinds.value === 'auto') commit('auto');
    // The number of the other unit would say something else.
    else send(kinds.value === 'percent' ? 25 : 90);
  });
  amount.addEventListener('change', () => {
    const typed = numberFrom(amount.value);
    if (typeof typed === 'number' && typed > 0) send(typed);
  });
  const node = el('span', 'control');
  node.append(kinds, amount);
  return {
    node,
    show(own, inherited) {
      none.textContent = inheritedLabel(inherited);
      const width = own as LabelWidth | undefined;
      kinds.value = width?.kind ?? '';
      amount.hidden = width === undefined || width.kind === 'auto';
      amount.value =
        width === undefined || width.kind === 'auto'
          ? ''
          : String(width.kind === 'percent' ? width.percent : width.pt);
    },
  };
}

/**
 * The names of styles to be based on: the options are drawn again each time they are shown. With
 * `open` it has a link to the style it names, as a color has one to the theme (B-553).
 */
export function styleNameControl(
  names: () => readonly StyleName[],
  commit: Commit,
  open?: (name: StyleName) => void,
): Control {
  const select = el('select');
  select.addEventListener('change', () => {
    commit(select.value === '' ? null : select.value);
  });
  const link = el('button', 'token-link', '\u2192');
  link.type = 'button';
  let target: StyleName | undefined;
  link.addEventListener('click', () => {
    if (target !== undefined) open?.(target);
  });
  const node = el('span', 'control tokens');
  node.append(select, link);
  return {
    node: open === undefined ? select : node,
    show(own, inherited) {
      const known = names();
      select.replaceChildren(
        option('', inherited === undefined ? '(none)' : inheritedLabel(inherited)),
        ...known.map((name) => option(name, name)),
      );
      select.value = typeof own === 'string' ? own : '';
      const shown = own ?? inherited;
      target = known.find((name) => name === shown);
      link.hidden = target === undefined;
      link.title = target === undefined ? '' : `Show the style ${target}`;
      link.setAttribute('aria-label', link.title);
    },
  };
}

export interface Row {
  readonly node: HTMLElement;
  update(): void;
}

/** A property: its title, its control, a button that takes it off, and where it comes from. */
export function row(
  title: string,
  control: Control,
  read: () => PropertyState,
  inheritedText: (value: unknown) => string,
  reset: () => void,
): Row {
  const node = el('div', 'row');
  const name = el('label', 'title', title);
  const button = el('button', 'reset', '\u00d7');
  button.type = 'button';
  button.title = 'Take this property off the style';
  button.addEventListener('click', reset);
  const note = el('span', 'note');
  node.append(name, control.node, button, note);
  return {
    node,
    update() {
      const state = read();
      const text = state.inherited === undefined ? undefined : inheritedText(state.inherited.value);
      control.show(state.own, text);
      button.hidden = state.own === undefined;
      const parts: string[] = [];
      if (state.own === undefined && state.inherited !== undefined) {
        parts.push(`from ${state.inherited.from}`);
      }
      const origin = control.origin?.(state.own ?? state.inherited?.value);
      if (origin !== undefined) parts.push(origin);
      note.textContent = parts.join(' \u00b7 ');
    },
  };
}

const DEFAULT_BORDER_WIDTH = 0.75;

/**
 * A border is one unit in the file, so both its width and its color are always written. A border
 * that the style has is taken off by emptying a field or by a width of 0; a missing half of a new
 * border comes from the base, and a missing color from the first color token.
 */
export function borderControl(
  commit: Commit,
  fallback: () => Border | undefined,
  tokens: () => Tokens,
  open: OpenToken,
  context: ColorContext,
): Control {
  let has = false;
  let chosen = '';
  const width = el('input');
  width.type = 'number';
  width.step = 'any';
  width.min = '0';
  const send = (added?: NewColor): void => {
    const typed = numberFrom(width.value);
    if (typed === undefined) return;
    const incomplete = typed === null || chosen === '';
    const empty = typed === null && chosen === '';
    if (typed === 0 || empty || (incomplete && has)) {
      commit(null);
      return;
    }
    const inherited = fallback();
    const color =
      chosen ||
      (inherited === undefined ? [...tokens().colors.keys()][0] : colorText(inherited.color));
    if (color === undefined) return;
    commit({ width: typed ?? inherited?.widthPt ?? DEFAULT_BORDER_WIDTH, color }, added);
  };
  const picker = colorPicker(
    context,
    tokens,
    (name, added) => {
      chosen = name ?? '';
      send(added);
    },
    open,
  );
  width.addEventListener('change', () => {
    send();
  });
  const node = el('span', 'control');
  node.append(width, el('span', 'unit', 'pt'), picker.node);
  return {
    node,
    show(own) {
      const border = own as Border | undefined;
      has = border !== undefined;
      const inherited = fallback();
      chosen = border === undefined ? '' : colorText(border.color);
      width.value = border === undefined ? '' : String(border.widthPt);
      width.placeholder = inherited === undefined ? '' : String(inherited.widthPt);
      picker.show(border?.color, inherited === undefined ? undefined : colorText(inherited.color));
    },
  };
}
