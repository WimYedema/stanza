import {
  PARAGRAPH_PROPERTIES,
  TEXT_PROPERTIES,
  resolveParagraphStyle,
  resolveTableStyle,
  type PropertyType,
  type StyleName,
  type Stylesheet,
} from '@stanza/core';
import { borderText, colorText, stateOf, titleOf, valueText } from './styles-properties.js';

/**
 * What a style looks like, read only, with its bases applied (ADR 0054, ADR 0105): the rows of
 * properties and where an inherited value comes from. The Object tab of the inspector writes them
 * as one paragraph under Appearance.
 */

export type Rows = readonly (readonly [string, string])[];

/** `a → b → body`: the style and the styles it is based on, nearest first. */
export function chainOf(
  styles: ReadonlyMap<StyleName, { readonly basedOn?: StyleName }>,
  name: StyleName,
): readonly StyleName[] {
  const chain: StyleName[] = [];
  for (let next: StyleName | undefined = name; next !== undefined && !chain.includes(next);) {
    chain.push(next);
    next = styles.get(next)?.basedOn;
  }
  return chain;
}

export function paragraphRows(sheet: Stylesheet, name: StyleName): Rows {
  const rows: [string, string][] = [];
  const add = (
    group: 'text' | 'paragraph',
    entry: { readonly key: string; readonly prop: string; readonly type: PropertyType },
  ): void => {
    const state = stateOf(sheet.paragraphStyles, name, group, entry.prop);
    const value = state.own ?? state.inherited?.value;
    if (value === undefined) return;
    const from =
      state.own === undefined && state.inherited !== undefined
        ? ` (from ${state.inherited.from})`
        : '';
    rows.push([titleOf(entry.key), `${valueText(entry.type, value)}${from}`]);
  };
  for (const entry of TEXT_PROPERTIES) add('text', entry);
  for (const entry of PARAGRAPH_PROPERTIES) add('paragraph', entry);
  const marks = Object.keys(resolveParagraphStyle(sheet, name)?.variants ?? {});
  rows.push(['Marks', marks.length === 0 ? 'none' : marks.join(', ')]);
  return rows;
}

export function tableRows(sheet: Stylesheet, name: StyleName): Rows {
  const resolved = resolveTableStyle(sheet, name);
  if (resolved === undefined) return [];
  const rows: [string, string][] = [['Cell style', resolved.cellStyle ?? 'body']];
  if (resolved.cellPaddingPt !== undefined) {
    rows.push(['Cell padding', `${String(resolved.cellPaddingPt)} pt`]);
  }
  const { border, headerRow } = resolved;
  if (border?.outer !== undefined) rows.push(['Outer border', borderText(border.outer)]);
  if (border?.insideHorizontal !== undefined) {
    rows.push(['Inside horizontal', borderText(border.insideHorizontal)]);
  }
  if (border?.insideVertical !== undefined) {
    rows.push(['Inside vertical', borderText(border.insideVertical)]);
  }
  if (headerRow?.background !== undefined) {
    rows.push(['Header background', colorText(headerRow.background)]);
  }
  if (headerRow?.repeat !== undefined) {
    rows.push(['Header repeats', headerRow.repeat ? 'yes' : 'no']);
  }
  if (resolved.bandedRows?.odd !== undefined) {
    rows.push(['Odd rows', colorText(resolved.bandedRows.odd)]);
  }
  if (resolved.bandedRows?.even !== undefined) {
    rows.push(['Even rows', colorText(resolved.bandedRows.even)]);
  }
  return rows;
}

/** The look of a style in a sentence or two: what it is based on, then each property it has. */
export function describeAppearance(
  sheet: Stylesheet,
  family: 'paragraph' | 'table',
  name: StyleName,
): string {
  const styles = family === 'table' ? sheet.tableStyles : sheet.paragraphStyles;
  const chain = chainOf(styles, name);
  const based = chain.length > 1 ? `Based on ${chain.slice(1).join(' \u2192 ')}. ` : '';
  const rows = family === 'table' ? tableRows(sheet, name) : paragraphRows(sheet, name);
  const parts = rows.map(([title, value]) => `${title}: ${value}`);
  return `${based}${parts.length === 0 ? 'Nothing set.' : `${parts.join('; ')}.`}`;
}
