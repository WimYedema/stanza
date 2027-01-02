import type { ColorValue, StyleName, Stylesheet } from '@stanza/core';
import type { NewColor, StylesWebviewMessage } from '../../shared/styles-protocol.js';
import { createColorPicker } from './color-picker.js';

/**
 * The background of a row of a cover or of an area of a grid (ADR 0093): the list of colors of the
 * style panel (ADR 0205), for a panel that is drawn again after every change.
 */

export interface BackgroundOptions {
  readonly stylesheet: () => Stylesheet | undefined;
  /** The page template, and the part of it that the row or area is in. */
  readonly template: string;
  readonly area: 'cover' | 'header' | 'footer';
  /** A name for a new color: "Logo background". */
  readonly suggestion: string;
  readonly value: ColorValue | undefined;
  readonly send: (message: StylesWebviewMessage) => void;
  readonly set: (value: ColorValue | undefined, color: NewColor | undefined) => void;
}

export function backgroundPicker(options: BackgroundOptions): HTMLElement {
  const picker = createColorPicker({
    title: 'Background',
    stylesheet: options.stylesheet,
    where: () => ({
      place: {
        kind: 'page-layout',
        template: options.template as StyleName,
        area: options.area,
      },
      property: 'background',
      suggestion: options.suggestion,
    }),
    pick: (name, color) => {
      options.set(name === null ? undefined : { kind: 'token', name }, color);
    },
    change: ({ name, hex }) => {
      options.send({ type: 'set', path: ['tokens', 'colors', name], value: hex });
    },
  });
  const { value } = options;
  picker.show(value?.kind === 'hex' ? value.hex : value?.name, '(none)');
  return picker.node;
}

/** The stylesheet with a color that was just asked for, until the host sends it back. */
export const withNewColor = (stylesheet: Stylesheet, { name, hex }: NewColor): Stylesheet => ({
  ...stylesheet,
  tokens: {
    ...stylesheet.tokens,
    colors: new Map([...stylesheet.tokens.colors, [name, hex]]),
  },
});
