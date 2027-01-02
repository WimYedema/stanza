import {
  tokenUses,
  usesOfToken,
  type Stylesheet,
  type TokenPlace,
  type TokenUse,
} from '@stanza/core';
import type { NewColor } from '../../shared/styles-protocol.js';
import { el } from '../shared/dom.js';
import { createColorForm, freeName, nameFrom, type ColorForm } from './color-form.js';
import { placeText } from './theme.js';

/**
 * The list of colors of a property (ADR 0205): the colors of the theme with a swatch each, those
 * that styles of the same kind use first, then New color and Change this color, which open a form
 * under the property. A color is made and changed here, but it stays a color of the theme that the
 * property names.
 */

/** The property that names the color: where it is, as the uses of the theme say it, and a name. */
export interface ColorPlace {
  readonly place: TokenPlace;
  /** The property as the file writes it: `background`, `inside-horizontal`. */
  readonly property: string;
  /** A name for a new color here, as people write it: "Warning background". */
  readonly suggestion: string;
}

export interface ColorPickerOptions {
  /** The name of the property, for a screen reader. */
  readonly title: string;
  readonly stylesheet: () => Stylesheet | undefined;
  readonly where: () => ColorPlace | undefined;
  /** Gives the property a color of the theme, added in the same change if it is new; null for none. */
  readonly pick: (name: string | null, added?: NewColor) => void;
  /** Gives a color of the theme another value, for everything that uses it. */
  readonly change: (color: NewColor) => void;
}

export interface ColorPicker {
  readonly node: HTMLElement;
  /**
   * Shows the color a property has: the name of one of the theme, a hex code that is not in the
   * theme, or nothing, with the words for that.
   */
  show(own: string | undefined, none: string, inherited?: string): void;
}

const KIND_WORDS: Record<TokenPlace['kind'], string> = {
  'paragraph-style': 'paragraph styles',
  'character-style': 'character styles',
  'table-style': 'tables',
  'break-style': 'breaks',
  'note-style': 'notes',
  'cell-style': 'cell styles',
  'page-layout': 'page layouts',
  diagrams: 'diagrams',
};

const NAMED_USES = 3;

const samePlace = (a: TokenPlace, b: TokenPlace): boolean => {
  const entries = (place: TokenPlace): string =>
    JSON.stringify(Object.entries(place).sort(([one], [other]) => (one < other ? -1 : 1)));
  return entries(a) === entries(b);
};

/** The uses of a color other than the one of the property itself, which is left out once. */
export function otherUses(
  stylesheet: Stylesheet,
  name: string,
  { place, property }: Pick<ColorPlace, 'place' | 'property'>,
): readonly TokenUse[] {
  const uses = [...usesOfToken(tokenUses(stylesheet), 'color', name)];
  const own = uses.findIndex((use) => use.property === property && samePlace(use.place, place));
  if (own >= 0) uses.splice(own, 1);
  return uses;
}

/** The label of a style as its place in words, or its name. */
function useText(stylesheet: Stylesheet, place: TokenPlace): string {
  if (!('style' in place)) return placeText(place);
  const styles: Partial<
    Record<TokenPlace['kind'], ReadonlyMap<string, { readonly label?: string }>>
  > = {
    'paragraph-style': stylesheet.paragraphStyles,
    'character-style': stylesheet.characterStyles,
    'table-style': stylesheet.tableStyles,
    'break-style': stylesheet.breakStyles ?? new Map(),
    'note-style': stylesheet.noteStyles ?? new Map(),
    'cell-style': stylesheet.cellStyles ?? new Map(),
  };
  const label = styles[place.kind]?.get(place.style)?.label;
  return placeText(label === undefined ? place : { ...place, style: label as typeof place.style });
}

/** Who else uses a color: "Caution (note) uses this color too." */
export function reachText(stylesheet: Stylesheet, others: readonly TokenUse[]): string {
  const names = [...new Set(others.map(({ place }) => useText(stylesheet, place)))];
  if (names.length === 0) return 'Nothing else uses this color.';
  const more = names.length - NAMED_USES;
  const shown = more > 0 ? [...names.slice(0, NAMED_USES), `${String(more)} more`] : names.slice();
  const last = shown.pop() ?? '';
  const list = shown.length === 0 ? last : `${shown.join(', ')} and ${last}`;
  return `${list} ${names.length === 1 ? 'uses' : 'use'} this color too.`;
}

export function createColorPicker(options: ColorPickerOptions): ColorPicker {
  const node = el('span', 'color-picker');
  const button = el('button', 'color-button');
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'listbox');
  const pop = el('div', 'color-pop');
  const said = el('span', 'color-said');
  said.setAttribute('role', 'status');
  node.append(button, pop, said);

  let mode: 'closed' | 'list' | 'form' = 'closed';
  let own: string | undefined;
  let noneText = '';
  /** What to say once the stylesheet has a change that was asked for. */
  let pending: { readonly color: NewColor; readonly text: string } | undefined;

  const colors = (): ReadonlyMap<string, string> =>
    options.stylesheet()?.tokens.colors ?? new Map();

  const swatch = (hex: string | undefined): HTMLElement => {
    const made = el('span', 'swatch');
    made.setAttribute('aria-hidden', 'true');
    made.style.background = hex ?? '';
    made.classList.toggle('none', hex === undefined);
    return made;
  };

  const outside = (event: Event): void => {
    if (mode === 'list' && !(event.target instanceof Node && node.contains(event.target))) close();
  };

  function open(next: 'list' | 'form'): void {
    if (mode === 'closed') document.addEventListener('pointerdown', outside, true);
    mode = next;
    button.setAttribute('aria-expanded', 'true');
    said.textContent = '';
  }

  function close(refocus = false): void {
    if (mode === 'closed') return;
    mode = 'closed';
    document.removeEventListener('pointerdown', outside, true);
    pop.replaceChildren();
    button.setAttribute('aria-expanded', 'false');
    if (refocus) button.focus();
  }

  const ask = (color: NewColor, text: string, run: () => void): void => {
    // The focus is back on the button before the change, so that a panel drawn again keeps it.
    close(true);
    pending = { color, text };
    run();
  };

  function openForm(form: ColorForm): void {
    open('form');
    pop.replaceChildren(form.element);
    form.focus();
  }

  const shownHex = (): string | undefined =>
    own === undefined ? undefined : (colors().get(own) ?? (own.startsWith('#') ? own : undefined));

  function newColor(): void {
    openForm(
      createColorForm({
        title: 'New color',
        hex: shownHex() ?? '',
        name: options.where()?.suggestion ?? '',
        taken: colors(),
        actions: [
          {
            text: 'Add and use',
            run: (hex, name) => {
              const color = { name, hex };
              ask(color, `${name} is in the theme, and used here.`, () => {
                options.pick(name, color);
              });
            },
          },
        ],
        cancel: () => {
          close(true);
        },
      }),
    );
  }

  function changeColor(name: string): void {
    const stylesheet = options.stylesheet();
    const where = options.where();
    if (stylesheet === undefined || where === undefined) return;
    const others = otherUses(stylesheet, name, where);
    const everywhere = {
      text: others.length === 0 ? 'Change it' : 'Change it everywhere',
      run: (hex: string): void => {
        ask({ name, hex }, `${name} is changed in every document of the project.`, () => {
          options.change({ name, hex });
        });
      },
    };
    const here = {
      text: 'Only here, as a new color',
      run: (hex: string): void => {
        const added = {
          name: freeName(nameFrom(where.suggestion) ?? 'color', stylesheet.tokens.colors),
          hex,
        };
        ask(added, `${name} stays as it was. This has the new color ${added.name}.`, () => {
          options.pick(added.name, added);
        });
      },
    };
    openForm(
      createColorForm({
        title: `Change ${name}`,
        hex: stylesheet.tokens.colors.get(name) ?? '',
        taken: stylesheet.tokens.colors,
        reach: reachText(stylesheet, others),
        actions: others.length === 0 ? [everywhere] : [everywhere, here],
        cancel: () => {
          close(true);
        },
      }),
    );
  }

  function openList(): void {
    const stylesheet = options.stylesheet();
    const where = options.where();
    const known = [...colors().keys()];
    const kind = where?.place.kind;
    const near = new Set(
      stylesheet === undefined
        ? []
        : tokenUses(stylesheet)
            .filter((use) => use.tokenKind === 'color' && use.place.kind === kind)
            .map((use) => use.token),
    );
    const item = (name: string | undefined, text: string): HTMLElement => {
      const made = el('button', 'color-option');
      made.type = 'button';
      made.tabIndex = -1;
      made.setAttribute('role', 'option');
      made.setAttribute('aria-selected', String(name === own));
      if (name !== undefined) made.dataset['color'] = name;
      made.append(swatch(name === undefined ? undefined : colors().get(name)), text);
      made.addEventListener('click', () => {
        close(true);
        options.pick(name ?? null);
      });
      return made;
    };
    const group = (title: string, names: readonly string[]): HTMLElement[] => {
      if (names.length === 0) return [];
      const made = el('div', 'color-group');
      made.setAttribute('role', 'group');
      made.setAttribute('aria-label', title);
      const heading = el('div', 'color-heading', title);
      heading.setAttribute('aria-hidden', 'true');
      made.append(heading, ...names.map((name) => item(name, name)));
      return [made];
    };
    const list = el('div', 'color-list');
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', options.title);
    const first = known.filter((name) => near.has(name));
    const rest = known.filter((name) => !near.has(name));
    list.append(
      item(undefined, noneText),
      ...group(kind === undefined ? 'Colors' : `Used in ${KIND_WORDS[kind]}`, first),
      ...group(first.length === 0 ? 'Colors' : 'Other colors', rest),
    );
    const action = (text: string, run: () => void): HTMLElement => {
      const made = el('button', 'color-action', text);
      made.type = 'button';
      made.tabIndex = -1;
      made.addEventListener('click', run);
      return made;
    };
    const actions = el('div', 'color-actions');
    actions.append(action('New color…', newColor));
    const set = own;
    if (set !== undefined && colors().has(set)) {
      actions.append(
        action('Change this color…', () => {
          changeColor(set);
        }),
      );
    }
    open('list');
    pop.replaceChildren(list, actions);
    (pop.querySelector<HTMLElement>('[aria-selected="true"]') ?? entries()[0])?.focus();
  }

  const entries = (): HTMLElement[] => [
    ...pop.querySelectorAll<HTMLElement>('.color-option, .color-action'),
  ];

  button.addEventListener('click', () => {
    if (mode === 'closed') openList();
    else close();
  });
  button.addEventListener('keydown', (event) => {
    if (mode !== 'closed' || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    event.preventDefault();
    openList();
  });
  pop.addEventListener('keydown', (event) => {
    if (mode !== 'list') return;
    const all = entries();
    const at = all.findIndex((entry) => entry === document.activeElement);
    const go = (index: number): void => {
      event.preventDefault();
      all[(index + all.length) % all.length]?.focus();
    };
    if (event.key === 'ArrowDown') go(at + 1);
    else if (event.key === 'ArrowUp') go(at - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(all.length - 1);
    else if (event.key === 'Tab') close(true);
    else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (/^[a-z0-9]$/i.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // A letter goes to the next color that starts with it, as in a list of the browser.
      const letter = event.key.toLowerCase();
      const next = [...all.slice(at + 1), ...all.slice(0, at + 1)].find(
        (entry) => entry.dataset['color']?.startsWith(letter) === true,
      );
      if (next !== undefined) go(all.indexOf(next));
    }
  });

  return {
    node,
    show(next, none, inherited) {
      if (next !== own && mode === 'list') close();
      own = next;
      noneText = none;
      const known = next !== undefined && colors().has(next);
      const text = next === undefined ? none : known ? next : 'Custom';
      const hex =
        next === undefined
          ? inherited === undefined
            ? undefined
            : colors().get(inherited)
          : shownHex();
      button.replaceChildren(swatch(hex), el('span', 'color-text', text));
      button.setAttribute('aria-label', `${options.title}: ${text}`);
      button.setAttribute('aria-expanded', String(mode !== 'closed'));
      if (pending !== undefined && colors().get(pending.color.name) === pending.color.hex) {
        said.textContent = pending.text;
        pending = undefined;
      }
    },
  };
}
