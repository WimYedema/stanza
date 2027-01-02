import {
  tokenUses,
  usesOfToken,
  type Diagnostic,
  type Stylesheet,
  type TokenKind,
  type TokenPlace,
  type TokenUse,
} from '@stanza/core';
import type { StylesWebviewMessage, Value } from '../../shared/styles-protocol.js';
import type { Entry, Family } from './families.js';
import { el, simpleRow as row } from '../shared/dom.js';
import { titleOf } from '../shared/style-properties.js';
import { checksBox, drawOwnChecks } from './own-checks.js';
import { familiesFrom } from './tokens-view.js';
import { partTitle } from './table-parts.js';

/**
 * The inspector of a token in the Theme view (ADR 0107, after ADR 0050): the breadcrumb, the value
 * of the colour or font, edited as ADR 0050 has it, and every place that uses it, each a link to
 * that place, with a line that says a change reaches all of them. Changes go to the host as edits
 * of the text of the stylesheet. A token is never renamed or removed here, since styles refer to
 * tokens by name.
 */

const HEX = /^#[0-9a-f]{6}$/i;

/** A section of the inspector under its heading, as the style's has them (ADR 0107). */
const section = (title: string, ...parts: HTMLElement[]): HTMLElement => {
  const node = el('section', 'inspector-section');
  node.append(el('h2', undefined, title), ...parts);
  return node;
};

const KEYS: Record<TokenKind, 'colors' | 'fonts'> = { color: 'colors', font: 'fonts' };
const KIND_TITLE: Record<TokenKind, string> = { color: 'Colors', font: 'Fonts' };

export interface ThemePanelOptions {
  readonly root: HTMLElement;
  readonly send: (message: StylesWebviewMessage) => void;
  /** Goes to a place that uses the token: a style, a part of a table style, a page layout. */
  readonly openPlace?: (place: TokenPlace) => void;
  /** Selects a level of the breadcrumb above the token: the theme, or the tokens of a kind. */
  readonly selectKind?: (kind: TokenKind | undefined) => void;
}

export interface ThemePanel {
  /**
   * Shows the selected token, or hides the panel when the Theme view is not the one shown or no
   * token is selected, and says whether it is shown.
   */
  show(
    entry: Entry | undefined,
    family: Family,
    stylesheet: Stylesheet,
    checks?: readonly Diagnostic[],
  ): boolean;
  /** A change was refused: says why, and shows the stylesheet as it is. */
  refused(message: string): void;
}

/** A place in a few words: "table-grid › Header row", "Page layout page › Cover". */
export function placeText(place: TokenPlace): string {
  switch (place.kind) {
    case 'paragraph-style':
    case 'character-style':
      return place.mark === undefined ? place.style : `${place.style} › ${titleOf(place.mark)}`;
    case 'table-style':
      return `${place.style} › ${partTitle(place.part)}`;
    case 'break-style':
      return `${place.style} › Rule`;
    case 'note-style':
      return `${place.style} (note)`;
    case 'cell-style':
      return `${place.style} (cell style)`;
    case 'page-layout':
      return `Page layout ${place.template} › ${titleOf(place.area)}`;
    case 'diagrams':
      return 'Diagrams';
  }
}

/** The uses of a token by place, each place once with the properties that use it there. */
export function usesByPlace(
  uses: readonly TokenUse[],
): readonly { readonly place: TokenPlace; readonly properties: readonly string[] }[] {
  const places = new Map<string, { place: TokenPlace; properties: string[] }>();
  for (const { place, property } of uses) {
    const key = JSON.stringify(place);
    const found = places.get(key);
    if (found === undefined) places.set(key, { place, properties: [property] });
    else if (!found.properties.includes(property)) found.properties.push(property);
  }
  return [...places.values()];
}

export function createThemePanel({
  root,
  send,
  openPlace,
  selectKind,
}: ThemePanelOptions): ThemePanel {
  const status = el('p', 'status');
  status.setAttribute('role', 'status');
  let selected: { readonly kind: TokenKind; readonly name: string } | undefined;
  let stylesheet: Stylesheet | undefined;

  const set = (kind: TokenKind, name: string, value: Value): void => {
    status.textContent = '';
    send({ type: 'set', path: ['tokens', KEYS[kind], name], value });
  };

  const ownChecks = checksBox();
  const crumb = el('nav', 'breadcrumb');
  crumb.setAttribute('aria-label', 'Selection path');

  const swatch = el('input');
  swatch.type = 'color';
  const colorText = el('input');
  colorText.type = 'text';
  const colorRow = row('Value', swatch, colorText);
  const families = el('input');
  families.type = 'text';
  const fontRow = row('Families', families);

  const setColor = (text: string): void => {
    if (selected?.kind !== 'color') return;
    if (HEX.test(text.trim())) set('color', selected.name, text.trim().toUpperCase());
    else {
      status.textContent = 'A color is written as #RRGGBB.';
      refresh();
    }
  };
  swatch.addEventListener('change', () => {
    setColor(swatch.value);
  });
  colorText.addEventListener('change', () => {
    setColor(colorText.value);
  });
  families.addEventListener('change', () => {
    if (selected?.kind !== 'font') return;
    const typed = familiesFrom(families.value);
    if (typed === undefined) {
      status.textContent = 'A font needs at least one family.';
      refresh();
    } else {
      set('font', selected.name, typed);
    }
  });

  const value = el('section');
  value.append(colorRow, fontRow);
  const usedBy = el('ul', 'used-by');
  const reach = el('p', 'hint reach');
  const usedBySection = section('Used by', usedBy, reach);
  const note = el(
    'p',
    'hint',
    'A color or a font is renamed or removed in the text of the stylesheet, since styles refer to it by name.',
  );
  root.append(status, crumb, ownChecks, section('Value', value), usedBySection, note);

  function drawCrumb(kind: TokenKind, name: string): void {
    const link = (text: string, to: TokenKind | undefined): HTMLButtonElement => {
      const button = el('button', 'crumb', text);
      button.type = 'button';
      button.addEventListener('click', () => {
        selectKind?.(to);
      });
      return button;
    };
    crumb.replaceChildren(
      link('Theme', undefined),
      ' › ',
      link(KIND_TITLE[kind], kind),
      ' › ',
      el('b', 'crumb-current', name),
    );
  }

  function drawUses(kind: TokenKind, name: string): void {
    if (stylesheet === undefined) return;
    const places = usesByPlace(usesOfToken(tokenUses(stylesheet), kind, name));
    usedBy.replaceChildren(
      ...places.map(({ place, properties }) => {
        const item = el('li');
        const where = placeText(place);
        const what = `: ${properties.map((property) => titleOf(property).toLowerCase()).join(', ')}`;
        if (place.kind === 'diagrams') {
          item.append(el('b', undefined, where), what);
        } else {
          const link = el('button', 'place-link');
          link.type = 'button';
          link.append(el('b', undefined, where), what);
          link.addEventListener('click', () => {
            openPlace?.(place);
          });
          item.append(link);
        }
        return item;
      }),
    );
    usedBy.hidden = places.length === 0;
    reach.textContent =
      places.length === 0
        ? 'No style or page layout uses it yet.'
        : places.length === 1
          ? 'A change of its value reaches this place, in every document of the project.'
          : `A change of its value reaches all ${String(places.length)} places, in every document of the project.`;
  }

  function refresh(): void {
    if (stylesheet === undefined || selected === undefined) return;
    if (selected.kind === 'color') {
      const hex = stylesheet.tokens.colors.get(selected.name) ?? '';
      colorText.value = hex;
      if (HEX.test(hex)) swatch.value = hex.toLowerCase();
    } else {
      families.value = (stylesheet.tokens.fonts.get(selected.name) ?? []).join(', ');
    }
    drawCrumb(selected.kind, selected.name);
    drawUses(selected.kind, selected.name);
  }

  return {
    show(entry, family, next, checks = []) {
      selected =
        family === 'theme' && (entry?.kind === 'color' || entry?.kind === 'font')
          ? { kind: entry.kind, name: entry.name }
          : undefined;
      if (selected === undefined) {
        root.hidden = true;
        return false;
      }
      stylesheet = next;
      colorRow.hidden = selected.kind !== 'color';
      fontRow.hidden = selected.kind !== 'font';
      root.hidden = false;
      refresh();
      drawOwnChecks(ownChecks, `tokens.${KEYS[selected.kind]}.${selected.name}`, checks);
      return true;
    },
    refused(message) {
      status.textContent = message;
      refresh();
    },
  };
}
