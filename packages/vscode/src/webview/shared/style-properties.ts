import {
  propertyState,
  type Border,
  type ColorValue,
  type FontValue,
  type LineSpacing,
  type ParagraphProps,
  type PropertyState,
  type PropertyType,
  type StyleName,
  type TextProps,
  type LabelWidth,
} from '@stanza/core';

/**
 * What the paragraph panel needs to know about a property of a style (ADR 0037): whether the style
 * sets it itself or has it from a base (through `propertyState` of `core`), how to write a value
 * so that a person can read it, and how to read what a person typed.
 */

export type Group = 'text' | 'paragraph';

/** What paragraph styles and character styles have in common for the panel. */
export interface StyleLike {
  readonly basedOn?: StyleName;
  readonly label?: string;
  readonly text: TextProps;
  readonly paragraph?: ParagraphProps;
}

/** The value of a property that a style sets itself, or from the nearest base that sets it. */
export function stateOf(
  styles: ReadonlyMap<StyleName, StyleLike>,
  name: StyleName,
  group: Group,
  prop: string,
): PropertyState {
  return propertyState(styles, name, (style): unknown =>
    group === 'text'
      ? style.text[prop as keyof TextProps]
      : style.paragraph?.[prop as keyof ParagraphProps],
  );
}

export const colorText = (value: ColorValue): string =>
  value.kind === 'hex' ? value.hex : value.name;
const fontText = (value: FontValue): string =>
  value.kind === 'token' ? value.name : value.families.join(', ');

export function lineSpacingText(value: LineSpacing): string {
  if (value.rule === 'multiple') return `${String(value.factor)} lines`;
  return `${value.rule === 'at-least' ? 'at least' : 'exactly'} ${String(value.pt)} pt`;
}

/** A border as a person reads it: "0.75 pt rule". */
export const borderText = (value: Border): string =>
  `${String(value.widthPt)} pt ${colorText(value.color)}`;

/** "automatic", "25%" or "90 pt". */
const labelWidthText = (width: LabelWidth): string =>
  width.kind === 'auto'
    ? 'automatic'
    : width.kind === 'percent'
      ? `${String(width.percent)}%`
      : `${String(width.pt)} pt`;

/** A value as a person reads it. */
export function valueText(type: PropertyType, value: unknown): string {
  switch (type.kind) {
    case 'boolean':
      return value === true ? 'yes' : 'no';
    case 'color':
      return colorText(value as ColorValue);
    case 'font':
      return fontText(value as FontValue);
    case 'line-spacing':
      return lineSpacingText(value as LineSpacing);
    case 'label-width':
      return labelWidthText(value as LabelWidth);
    case 'number':
      return `${String(value)} ${type.unit}`;
    default:
      return String(value);
  }
}

/** Names that the words of the key do not say well enough. */
const TITLES: Readonly<Record<string, string>> = {
  'label-width': 'Label column',
  'space-between-same': 'Space between paragraphs of this style',
  'lead-in': 'Lead-in',
};

/** The name of a property for people: `space-before` is "Space before". */
export function titleOf(key: string): string {
  const title = TITLES[key];
  if (title !== undefined) return title;
  const words = key.replaceAll('-', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A number that was typed, `null` for none, or undefined for text that is not a number. */
export function numberFrom(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : undefined;
}

/** The rules of a line spacing, with what a number of each means and a number to start from. */
export const LINE_SPACING_RULES: readonly {
  rule: LineSpacing['rule'];
  title: string;
  start: number;
}[] = [
  { rule: 'multiple', title: 'Lines', start: 1 },
  { rule: 'at-least', title: 'At least (pt)', start: 12 },
  { rule: 'exactly', title: 'Exactly (pt)', start: 12 },
];
