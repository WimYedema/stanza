import {
  PARAGRAPH_PROPERTIES,
  TEXT_PROPERTIES,
  VARIANT_MARKS,
  type ColorValue,
  type FontValue,
  type LineSpacing,
  type ParagraphStyle,
  type TextProps,
} from '@stanza/core';
import { parse } from 'yaml';
import type { YamlValue } from './edit-stylesheet.js';

/**
 * A paragraph style as it is written in a stylesheet, as the value of its name: what the style
 * editor writes when a built-in style that the file leaves out (ADR 0102, ADR 0103) is changed for
 * the first time, so that the file has the whole style and it looks as before apart from the
 * change (ADR 0107). The keys are in the order of the property list.
 */
export function paragraphStyleValue(style: ParagraphStyle): { readonly [key: string]: YamlValue } {
  const value: Record<string, YamlValue> = {};
  if (style.basedOn !== undefined) value['based-on'] = style.basedOn;
  if (style.label !== undefined) value['label'] = style.label;
  Object.assign(value, textValue(style.text));
  for (const property of PARAGRAPH_PROPERTIES) {
    const own = style.paragraph[property.prop];
    if (own !== undefined) value[property.key] = propertyValue(own);
  }
  const variants: Record<string, YamlValue> = {};
  for (const mark of VARIANT_MARKS) {
    const declared = style.variants[mark];
    if (declared === undefined) continue;
    variants[mark] = declared === null ? false : textValue(declared);
  }
  if (Object.keys(variants).length > 0) value['variants'] = variants;
  return value;
}

function textValue(text: TextProps): Record<string, YamlValue> {
  const value: Record<string, YamlValue> = {};
  for (const property of TEXT_PROPERTIES) {
    const own = text[property.prop];
    if (own !== undefined) value[property.key] = propertyValue(own);
  }
  return value;
}

type PropertyValue = string | number | boolean | ColorValue | FontValue | LineSpacing;

function propertyValue(value: PropertyValue): YamlValue {
  if (typeof value !== 'object') return value;
  if ('rule' in value) {
    return value.rule === 'multiple' ? { multiple: value.factor } : { [value.rule]: value.pt };
  }
  switch (value.kind) {
    case 'hex':
      return value.hex;
    case 'token':
      return value.name;
    case 'families':
      return value.families;
  }
}

/** The sections of a stylesheet whose entries are counted once when they are added or removed. */
const NAMED_SECTIONS = new Set([
  'paragraph-styles',
  'character-styles',
  'table-styles',
  'break-styles',
  'note-styles',
  'cell-styles',
  'page-templates',
]);

type Plain = Record<string, unknown>;

const isPlain = (value: unknown): value is Plain =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The values at the ends of a mapping, at least one, as a change that adds or removes it counts. */
function leaves(value: unknown): number {
  if (!isPlain(value)) return 1;
  const count = Object.values(value).reduce<number>((sum, inner) => sum + leaves(inner), 0);
  return Math.max(1, count);
}

function differences(before: unknown, after: unknown): number {
  if (isPlain(before) && isPlain(after)) {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    let count = 0;
    for (const key of keys) count += differences(before[key], after[key]);
    return count;
  }
  if (before === undefined) return after === undefined ? 0 : leaves(after);
  if (after === undefined) return leaves(before);
  return JSON.stringify(before) === JSON.stringify(after) ? 0 : 1;
}

function read(text: string): Plain {
  try {
    const value: unknown = parse(text);
    return isPlain(value) ? value : {};
  } catch {
    return {};
  }
}

/**
 * How many changes the text of a stylesheet has against its saved version, for the top bar of the
 * style editor (ADR 0107): each property set, changed or taken off, and each token changed, once; a
 * style or page layout that was added or deleted, once. Comments and layout are not changes.
 */
export function stylesheetChangeCount(saved: string, current: string): number {
  const before = read(saved);
  const after = read(current);
  let count = 0;
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const named = NAMED_SECTIONS.has(key);
    const was = named && before[key] === undefined ? {} : before[key];
    const now = named && after[key] === undefined ? {} : after[key];
    if (named && isPlain(was) && isPlain(now)) {
      for (const name of new Set([...Object.keys(was), ...Object.keys(now)])) {
        const one = was[name];
        const other = now[name];
        count += one === undefined || other === undefined ? 1 : differences(one, other);
      }
    } else {
      count += differences(was, now);
    }
  }
  return count;
}
