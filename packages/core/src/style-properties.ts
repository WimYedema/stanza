import type { Capitals, ParagraphProps, TextProps } from './stylesheet.js';

/**
 * The properties that a stylesheet file can set, in one list: the name in the file, the kind of
 * value, the unit, and where it can be written (ADR 0033). The parser and the validation read it,
 * and so will the style editor, so that a property is added in one place.
 */

/** A place in the stylesheet file where properties are written. */
export type PropertyPlace =
  | 'paragraph-style'
  | 'character-style'
  | 'table-style'
  /** A style of a break (ADR 0117). */
  | 'break-style'
  /** The frame of a note of one kind (ADR 0157). */
  | 'note-style'
  /** The look of a cell with a certain value (ADR 0181). */
  | 'cell-style'
  /** The text properties of a mark in `variants`. */
  | 'variant'
  | 'header-row'
  /** The row above a group of rows (ADR 0184). */
  | 'group-row'
  /** The last row of a table with a footer (ADR 0184). */
  | 'footer-row'
  /** The `odd` and `even` backgrounds of the `banded-rows` of a table style. */
  | 'banded-rows'
  /** The three sides of the `border` of a table style. */
  | 'borders'
  /** The width and color of one border. */
  | 'border';

/** What a number may be: above zero, zero or more, or any finite number (a hanging indent). */
export type NumberRange = 'positive' | 'non-negative' | 'any';

export type PropertyType =
  | { readonly kind: 'number'; readonly unit: 'pt'; readonly range: NumberRange }
  | { readonly kind: 'boolean' }
  /** A `#RRGGBB` value or the name of a color token. */
  | { readonly kind: 'color' }
  /** The name of a font token or a list of family names. */
  | { readonly kind: 'font' }
  | { readonly kind: 'choice'; readonly values: readonly string[] }
  /** One of `at-least` and `exactly` in points, or `multiple` as a factor. Above zero. */
  | { readonly kind: 'line-spacing' }
  /** `auto`, a percentage as in `25%`, or points (ADR 0182). */
  | { readonly kind: 'label-width' }
  /** Text that people read: a label. */
  | { readonly kind: 'text' }
  /** The name of a style of the same kind, of a paragraph style or of a character style. */
  | { readonly kind: 'style-name'; readonly of: 'same-kind' | 'paragraph' | 'character' }
  /** Written as a mapping that has properties of its own. */
  | { readonly kind: 'variants' }
  | { readonly kind: 'borders' }
  | { readonly kind: 'border' }
  | { readonly kind: 'header-row' }
  | { readonly kind: 'group-row' }
  | { readonly kind: 'footer-row' }
  | { readonly kind: 'banded-rows' }
  /** Codes of checks, each with the reason it is suppressed (ADR 0130). */
  | { readonly kind: 'suppress' };

export interface StyleProperty {
  /** The name in the stylesheet file, in kebab-case. */
  readonly key: string;
  readonly type: PropertyType;
  readonly places: readonly PropertyPlace[];
}

/** A property that is a field of `TextProps`, named by `prop`. */
export interface TextProperty extends StyleProperty {
  readonly prop: keyof TextProps;
}

/** A property that is a field of `ParagraphProps`, named by `prop`. */
export interface ParagraphProperty extends StyleProperty {
  readonly prop: keyof ParagraphProps;
}

export const ALIGNMENT_VALUES: readonly string[] = ['left', 'center', 'right', 'justify'];

/** `none` switches off the capitals of a base style (ADR 0186). */
const CAPITALS_VALUES: readonly Capitals[] = ['all', 'small', 'none'];

const pt = (range: NumberRange): PropertyType => ({ kind: 'number', unit: 'pt', range });
const flag: PropertyType = { kind: 'boolean' };

const TEXT_PLACES: readonly PropertyPlace[] = [
  'paragraph-style',
  'character-style',
  'variant',
  'header-row',
  'group-row',
  'footer-row',
];

const text = (key: string, prop: keyof TextProps, type: PropertyType): TextProperty => ({
  key,
  prop,
  type,
  places: TEXT_PLACES,
});

const paragraph = (
  key: string,
  prop: keyof ParagraphProps,
  type: PropertyType,
): ParagraphProperty => ({ key, prop, type, places: ['paragraph-style'] });

/** The text properties, which a paragraph style, a character style, a variant and the header,
 * group and footer rows of a table share. */
export const TEXT_PROPERTIES: readonly TextProperty[] = [
  text('font', 'font', { kind: 'font' }),
  text('size', 'sizePt', pt('positive')),
  text('bold', 'bold', flag),
  text('italic', 'italic', flag),
  text('underline', 'underline', flag),
  text('capitals', 'capitals', { kind: 'choice', values: CAPITALS_VALUES }),
  text('color', 'color', { kind: 'color' }),
  text('highlight', 'highlight', { kind: 'color' }),
];

export const PARAGRAPH_PROPERTIES: readonly ParagraphProperty[] = [
  paragraph('space-before', 'spaceBeforePt', pt('non-negative')),
  // A table style has space after too (ADR 0149).
  {
    ...paragraph('space-after', 'spaceAfterPt', pt('non-negative')),
    places: ['paragraph-style', 'table-style', 'note-style'],
  },
  // Word's "Don't add space between paragraphs of the same style", the other way round (ADR 0183).
  paragraph('space-between-same', 'spaceBetweenSame', flag),
  paragraph('indent-left', 'indentLeftPt', pt('non-negative')),
  paragraph('first-line-indent', 'firstLineIndentPt', pt('any')),
  paragraph('line-spacing', 'lineSpacing', { kind: 'line-spacing' }),
  paragraph('alignment', 'alignment', { kind: 'choice', values: ALIGNMENT_VALUES }),
  paragraph('keep-with-next', 'keepWithNext', flag),
  paragraph('keep-together', 'keepTogether', flag),
  paragraph('page-break-before', 'pageBreakBefore', flag),
  // A note style has a background too (ADR 0157).
  {
    ...paragraph('background', 'background', { kind: 'color' }),
    places: ['paragraph-style', 'note-style'],
  },
  paragraph('numbered', 'numbered', flag),
];

/** Every property that a stylesheet file can set, in the order they are read. */
export const STYLE_PROPERTIES: readonly StyleProperty[] = [
  {
    key: 'based-on',
    type: { kind: 'style-name', of: 'same-kind' },
    places: [
      'paragraph-style',
      'character-style',
      'table-style',
      'break-style',
      'note-style',
      'cell-style',
    ],
  },
  {
    key: 'label',
    type: { kind: 'text' },
    places: [
      'paragraph-style',
      'character-style',
      'table-style',
      'break-style',
      'note-style',
      'cell-style',
    ],
  },
  {
    key: 'suppress',
    type: { kind: 'suppress' },
    places: [
      'paragraph-style',
      'character-style',
      'table-style',
      'break-style',
      'note-style',
      'cell-style',
    ],
  },
  ...TEXT_PROPERTIES,
  ...PARAGRAPH_PROPERTIES,
  { key: 'variants', type: { kind: 'variants' }, places: ['paragraph-style'] },
  {
    key: 'cell-style',
    type: { kind: 'style-name', of: 'paragraph' },
    places: ['table-style'],
  },
  { key: 'border', type: { kind: 'borders' }, places: ['table-style'] },
  { key: 'header-row', type: { kind: 'header-row' }, places: ['table-style'] },
  // The row above a group of rows, and the last row of a table with a footer (ADR 0184).
  { key: 'group-row', type: { kind: 'group-row' }, places: ['table-style'] },
  { key: 'footer-row', type: { kind: 'footer-row' }, places: ['table-style'] },
  { key: 'banded-rows', type: { kind: 'banded-rows' }, places: ['table-style'] },
  { key: 'cell-padding', type: pt('non-negative'), places: ['table-style'] },
  // The least height of a row with space to fill in by hand (ADR 0172).
  { key: 'fill-height', type: pt('non-negative'), places: ['table-style'] },
  // The label column of a table of labels and values (ADR 0182).
  { key: 'label-width', type: { kind: 'label-width' }, places: ['table-style'] },
  {
    key: 'paragraph-style',
    type: { kind: 'style-name', of: 'paragraph' },
    places: ['break-style', 'note-style'],
  },
  { key: 'border', type: { kind: 'border' }, places: ['note-style'] },
  { key: 'padding', type: pt('non-negative'), places: ['note-style'] },
  {
    key: 'label-style',
    type: { kind: 'style-name', of: 'character' },
    places: ['note-style'],
  },
  { key: 'text', type: { kind: 'text' }, places: ['break-style'] },
  { key: 'rule', type: { kind: 'border' }, places: ['break-style'] },
  { key: 'text', type: { kind: 'style-name', of: 'character' }, places: ['cell-style'] },
  {
    key: 'background',
    type: { kind: 'color' },
    places: ['header-row', 'group-row', 'footer-row', 'cell-style'],
  },
  { key: 'repeat', type: flag, places: ['header-row'] },
  { key: 'odd', type: { kind: 'color' }, places: ['banded-rows'] },
  { key: 'even', type: { kind: 'color' }, places: ['banded-rows'] },
  { key: 'outer', type: { kind: 'border' }, places: ['borders'] },
  { key: 'inside-horizontal', type: { kind: 'border' }, places: ['borders'] },
  { key: 'inside-vertical', type: { kind: 'border' }, places: ['borders'] },
  { key: 'width', type: pt('positive'), places: ['border'] },
  { key: 'color', type: { kind: 'color' }, places: ['border'] },
];

/** The properties that can be written in a place. */
export function propertiesAt(place: PropertyPlace): readonly StyleProperty[] {
  return STYLE_PROPERTIES.filter((property) => property.places.includes(place));
}

/** The names that can be written in a place, which the parser allows and reports others against. */
export function propertyKeys(place: PropertyPlace): readonly string[] {
  return propertiesAt(place).map((property) => property.key);
}
