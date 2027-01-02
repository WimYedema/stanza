import type { StyleName } from './style-name.js';
import { PARAGRAPH_PROPERTIES, TEXT_PROPERTIES } from './style-properties.js';
import {
  VARIANT_NAMES,
  type ColorValue,
  type Cover,
  type FontValue,
  type Stylesheet,
  type TextProps,
  type VariantName,
} from './stylesheet.js';

/**
 * Where the stylesheet uses a colour or font token (ADR 0107, the Theme view): each style that
 * names it in a property of its own, a mark's variant, a part of a table style, the rule of a break
 * style, the background of
 * a cover row or area, a header or footer area of a page layout, and the colours of diagrams. A
 * value a style inherits is not a use of its own: the base that sets it is listed.
 */

export type TokenKind = 'color' | 'font';

/** The part of a table style a token is used in, as the Styles view names them. */
export type TableTokenPart = 'header-row' | 'group-row' | 'footer-row' | 'banded-rows' | 'borders';

export type TokenPlace =
  | {
      readonly kind: 'paragraph-style' | 'character-style';
      readonly style: StyleName;
      /** A variant of a paragraph style that uses the token. */
      readonly mark?: VariantName;
    }
  | { readonly kind: 'table-style'; readonly style: StyleName; readonly part: TableTokenPart }
  /** The rule a break style draws (ADR 0117). */
  | { readonly kind: 'break-style'; readonly style: StyleName }
  /** The border and background of a note's frame (ADR 0157). */
  | { readonly kind: 'note-style'; readonly style: StyleName }
  /** The background of a cell with a certain value (ADR 0181). */
  | { readonly kind: 'cell-style'; readonly style: StyleName }
  | {
      readonly kind: 'page-layout';
      readonly template: StyleName;
      readonly area: 'cover' | 'header' | 'footer';
    }
  | { readonly kind: 'diagrams' };

export interface TokenUse {
  readonly token: string;
  readonly tokenKind: TokenKind;
  readonly place: TokenPlace;
  /** The property, as the file writes it: `color`, `background`, `inside-horizontal`. */
  readonly property: string;
}

/** Every use of a token in the stylesheet, styles first, in the order of the file. */
export function tokenUses(stylesheet: Stylesheet): readonly TokenUse[] {
  const uses: TokenUse[] = [];
  const color = (value: ColorValue | undefined, place: TokenPlace, property: string): void => {
    if (value?.kind === 'token')
      uses.push({ token: value.name, tokenKind: 'color', place, property });
  };
  const font = (value: FontValue | undefined, place: TokenPlace, property: string): void => {
    if (value?.kind === 'token')
      uses.push({ token: value.name, tokenKind: 'font', place, property });
  };
  const text = (props: TextProps, place: TokenPlace): void => {
    for (const { key, prop, type } of TEXT_PROPERTIES) {
      if (type.kind === 'color') color(props[prop] as ColorValue | undefined, place, key);
      if (type.kind === 'font') font(props[prop] as FontValue | undefined, place, key);
    }
  };

  for (const [name, style] of stylesheet.paragraphStyles) {
    const place: TokenPlace = { kind: 'paragraph-style', style: name };
    text(style.text, place);
    for (const { key, prop, type } of PARAGRAPH_PROPERTIES) {
      const value = (style.paragraph as Readonly<Record<string, unknown>>)[prop];
      if (type.kind === 'color') color(value as ColorValue | undefined, place, key);
    }
    for (const mark of VARIANT_NAMES) {
      const variant = style.variants[mark];
      if (variant !== undefined && variant !== null) {
        text(variant, { kind: 'paragraph-style', style: name, mark });
      }
    }
  }
  for (const [name, style] of stylesheet.characterStyles) {
    text(style.text, { kind: 'character-style', style: name });
  }
  for (const [name, style] of stylesheet.tableStyles) {
    const part = (which: TableTokenPart): TokenPlace => ({
      kind: 'table-style',
      style: name,
      part: which,
    });
    if (style.headerRow !== undefined) {
      text(style.headerRow.text, part('header-row'));
      color(style.headerRow.background, part('header-row'), 'background');
    }
    for (const [which, look] of [
      ['group-row', style.groupRow],
      ['footer-row', style.footerRow],
    ] as const) {
      if (look === undefined) continue;
      text(look.text, part(which));
      color(look.background, part(which), 'background');
    }
    color(style.bandedRows?.odd, part('banded-rows'), 'odd');
    color(style.bandedRows?.even, part('banded-rows'), 'even');
    color(style.border?.outer?.color, part('borders'), 'outer');
    color(style.border?.insideHorizontal?.color, part('borders'), 'inside-horizontal');
    color(style.border?.insideVertical?.color, part('borders'), 'inside-vertical');
  }
  for (const [name, style] of stylesheet.breakStyles ?? []) {
    color(style.rule?.color, { kind: 'break-style', style: name }, 'rule');
  }
  for (const [name, style] of stylesheet.noteStyles ?? []) {
    color(style.border?.color, { kind: 'note-style', style: name }, 'border');
    color(style.background, { kind: 'note-style', style: name }, 'background');
  }
  for (const [name, style] of stylesheet.cellStyles ?? []) {
    color(style.background, { kind: 'cell-style', style: name }, 'background');
  }
  const cover = (shape: Cover | undefined, place: TokenPlace): void => {
    if (shape === undefined || shape.kind === 'list') return;
    if (shape.kind === 'rows') {
      for (const row of shape.rows) color(row.background, place, 'background');
      return;
    }
    for (const area of Object.values(shape.area)) color(area.background, place, 'background');
  };
  for (const [template, page] of stylesheet.pageTemplates) {
    cover(page.cover, { kind: 'page-layout', template, area: 'cover' });
    cover(page.header?.grid, { kind: 'page-layout', template, area: 'header' });
    cover(page.footer?.grid, { kind: 'page-layout', template, area: 'footer' });
  }
  for (const [role, value] of Object.entries(stylesheet.diagrams?.colors ?? {})) {
    color(value, { kind: 'diagrams' }, role);
  }
  return uses;
}

/** The uses of one token. */
export const usesOfToken = (
  uses: readonly TokenUse[],
  kind: TokenKind,
  name: string,
): readonly TokenUse[] => uses.filter((use) => use.tokenKind === kind && use.token === name);

/** How many styles use a token, each style counted once whatever the property or part. */
export function stylesUsingToken(uses: readonly TokenUse[], kind: TokenKind, name: string): number {
  const styles = new Set<string>();
  for (const use of usesOfToken(uses, kind, name)) {
    const { place } = use;
    if (
      place.kind === 'paragraph-style' ||
      place.kind === 'character-style' ||
      place.kind === 'table-style' ||
      place.kind === 'break-style' ||
      place.kind === 'note-style' ||
      place.kind === 'cell-style'
    ) {
      styles.add(`${place.kind}:${place.style}`);
    }
  }
  return styles.size;
}
