/**
 * The width of the label column of a table of labels and values (ADR 0182): a form, a key-value
 * view, the properties of a record, or a table on a cover. The editor and the DOCX both take it
 * from here, so that they agree. No font is measured: it is an estimate from the number of
 * characters, as for cover text that does not fit (ADR 0099).
 */
import { BODY_STYLE } from './default-styles.js';
import type { StyleName } from './style-name.js';
import { resolveParagraphStyle, resolveTableStyle } from './style-resolution.js';
import type { LabelWidth, Stylesheet } from './stylesheet.js';

/** The width of an average character of a label, as a share of its font size. */
const CHARACTER_EM = 0.55;
/** The part of the table that a width from the labels has at least and at most. */
export const LABEL_SHARE = { least: 0.15, most: 0.4 } as const;
/** The part of the table that a width in points has at most, so that the values keep a place. */
const MOST_SHARE = 0.9;

/** A width to draw: a part of the table, points, or points within the least and most share. */
export type LabelColumn =
  | { readonly kind: 'share'; readonly share: number }
  | { readonly kind: 'points'; readonly pt: number }
  | { readonly kind: 'fitted'; readonly pt: number };

/**
 * The width of the label column for these labels. `header` says that the labels look as the header
 * row does, as they do everywhere but on a cover.
 */
export function labelColumn(
  stylesheet: Stylesheet,
  tableStyle: StyleName,
  labels: readonly string[],
  header = true,
): LabelColumn {
  const table = resolveTableStyle(stylesheet, tableStyle);
  const width: LabelWidth = table?.labelWidth ?? { kind: 'auto' };
  if (width.kind === 'percent') return { kind: 'share', share: width.percent / 100 };
  if (width.kind === 'points') return width;
  const cell = resolveParagraphStyle(stylesheet, table?.cellStyle ?? BODY_STYLE);
  const size = (header ? table?.headerRow?.text.sizePt : undefined) ?? cell?.text.sizePt ?? 11;
  const longest = Math.max(0, ...labels.map((label) => label.length));
  const pt = longest * size * CHARACTER_EM + 2 * (table?.cellPaddingPt ?? 0);
  return { kind: 'fitted', pt: Math.round(pt * 100) / 100 };
}

/** The part of a table of a width that its label column takes. */
export function labelShare(column: LabelColumn, tablePt: number): number {
  if (column.kind === 'share') return column.share;
  const share = tablePt <= 0 ? 0 : column.pt / tablePt;
  return column.kind === 'points'
    ? Math.min(MOST_SHARE, share)
    : Math.min(LABEL_SHARE.most, Math.max(LABEL_SHARE.least, share));
}
