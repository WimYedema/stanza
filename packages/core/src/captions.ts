import { paragraphHeightPt } from './cover-fit.js';
import { inlineText, type Block, type Document, type Inline } from './document.js';
import { numberHeadings } from './heading-numbering.js';
import type { NodeId } from './ids.js';
import { isStyleName, type StyleName } from './style-name.js';
import { VIEW_STANZA_KIND } from './views.js';
import {
  DEFAULT_CAPTIONS,
  DEFAULT_HEADING_WORDS,
  type CaptionKind,
  type CaptionStyle,
  type HeadingWords,
  type ParagraphStyle,
  type Stylesheet,
} from './stylesheet.js';

function styleName(value: string): StyleName {
  if (!isStyleName(value)) throw new Error(`Invalid style name "${value}".`);
  return value;
}

/** The paragraph style of a caption (ADR 0102), and of the paragraph that is one in the file. */
export const CAPTION_STYLE = styleName('caption');

/**
 * The `caption` style of a stylesheet that declares none: the text of the body, centred, kept on
 * one page, with room after it.
 */
export const BUILT_IN_CAPTION_STYLE: ParagraphStyle = {
  basedOn: styleName('body'),
  text: {},
  paragraph: { alignment: 'center', spaceBeforePt: 4, spaceAfterPt: 10, keepTogether: true },
  variants: {},
};

/** How the captions of a kind are drawn, with the defaults for what the stylesheet leaves out. */
export function captionStyle(
  stylesheet: Pick<Stylesheet, 'captions'>,
  kind: CaptionKind,
): CaptionStyle {
  return stylesheet.captions?.[kind] ?? DEFAULT_CAPTIONS[kind];
}

/** The words for numbered headings, with the defaults for what the stylesheet leaves out. */
export function headingWords(stylesheet: Pick<Stylesheet, 'headings'>): HeadingWords {
  return stylesheet.headings ?? DEFAULT_HEADING_WORDS;
}

/** What a reference with computed text shows for its target: "Figure 3", or "2.3" for a heading. */
export interface NumberText {
  readonly text: string;
  /** The label that `text` starts with, "Figure", for a figure or table (ADR 0136). */
  readonly label?: string;
  /** Whether the label is written in lower case inside a sentence (ADR 0136). */
  readonly lowerInSentence?: boolean;
}

/** Whether text before a reference ends a sentence, or is none: the start of a block, or ". ". */
export function startsSentence(before: string): boolean {
  return before.trim() === '' || /[.?!]\s+$/u.test(before);
}

/**
 * The text a reference shows where it stands (ADR 0136): the label of a figure or table in lower
 * case inside a sentence, "as figure 3 shows", and as the stylesheet writes it at the start of
 * one. `before` is the text of the block before the reference.
 */
export function shownNumberText(number: NumberText, before: string): string {
  const { text, label } = number;
  if (label === undefined || number.lowerInSentence !== true || startsSentence(before)) return text;
  return text.startsWith(label) ? `${label.toLowerCase()}${text.slice(label.length)}` : text;
}

/** The number of a captioned block. */
export interface CaptionNumber extends NumberText {
  readonly kind: CaptionKind;
  readonly number: number;
  /** The label and the number, as a reference shows it: "Figure 3". */
  readonly text: string;
  /** What the caption starts with: the label, the number and the separator, "Figure 3. ". */
  readonly prefix: string;
}

export interface CaptionNumbers {
  /** The number of each top-level block that has a caption, by its index. */
  readonly byIndex: readonly (CaptionNumber | undefined)[];
  /** The same by the ID of the block. */
  readonly byId: ReadonlyMap<NodeId, CaptionNumber>;
}

/**
 * Inline content as plain text, as it is drawn: a reference with computed text shows the number
 * of its target, "Figure 2" or "2.3", or its label where the target has none (ADRs 0102, 0133).
 */
export function drawnText(
  content: readonly Inline[],
  numbers: ReadonlyMap<NodeId, NumberText>,
): string {
  let drawn = '';
  for (const inline of content) {
    if (inline.type !== 'number') drawn += inlineText(inline);
    else {
      const number = numbers.get(inline.target);
      drawn += number === undefined ? inline.label : shownNumberText(number, drawn);
    }
  }
  return drawn;
}

/**
 * The kind of caption a block can have: a figure's, or a table's for a table and for a view,
 * which draws a table (ADR 0111). Other blocks have none.
 */
export function captionKind(block: Block): CaptionKind | undefined {
  if (block.type === 'figure' || block.type === 'table') return block.type;
  return block.type === 'stanza' && block.kind === VIEW_STANZA_KIND ? 'table' : undefined;
}

/** The caption of a block, when it is one that has a caption and the caption has text. */
export function captionOf(block: Block): readonly Inline[] | undefined {
  const caption = captionKind(block) === undefined ? undefined : writtenCaption(block);
  return caption !== undefined && caption.length > 0 ? caption : undefined;
}

/** The caption of a block as it is written, even without text: figures, tables and views. */
export function writtenCaption(block: Block): readonly Inline[] | undefined {
  return block.type === 'figure' || block.type === 'table' || block.type === 'stanza'
    ? block.caption
    : undefined;
}

/**
 * The numbers of the captioned figures and tables of a document (ADR 0102): in document order,
 * each kind on its own, from 1 in each document. A block without a caption has no number.
 */
export function numberCaptions(
  document: Document,
  stylesheet: Pick<Stylesheet, 'captions' | 'referenceCase'>,
): CaptionNumbers {
  const lowerInSentence = (stylesheet.referenceCase ?? 'sentence') === 'sentence';
  const counts: Record<CaptionKind, number> = { figure: 0, table: 0 };
  const byId = new Map<NodeId, CaptionNumber>();
  const byIndex = document.blocks.map((block): CaptionNumber | undefined => {
    const kind = captionKind(block);
    if (captionOf(block) === undefined || kind === undefined) return undefined;
    counts[kind] += 1;
    const { label, separator } = captionStyle(stylesheet, kind);
    const text = `${label} ${String(counts[kind])}`.trim();
    const number = {
      kind,
      number: counts[kind],
      text,
      prefix: `${text}${separator}`,
      ...(label.trim() === '' ? {} : { label, lowerInSentence }),
    };
    if (block.id !== undefined) byId.set(block.id, number);
    return number;
  });
  return { byIndex, byId };
}

/**
 * What a reference with computed text shows for each target of a document that has a number: a
 * captioned figure or table its label and number, "Figure 3" (ADR 0102), and a numbered heading
 * its number alone, "2.3", since the author types the word before it (ADR 0133).
 */
export function numberTargets(
  document: Document,
  stylesheet: Stylesheet,
): ReadonlyMap<NodeId, NumberText> {
  const numbers = new Map<NodeId, NumberText>(numberCaptions(document, stylesheet).byId);
  const { labels } = numberHeadings(document, stylesheet);
  document.blocks.forEach((block, index) => {
    const label = labels[index];
    if (label !== undefined && block.id !== undefined) numbers.set(block.id, { text: label });
  });
  return numbers;
}

/** The paragraph style of the entries of a list of figures or tables (ADR 0103). */
export const TABLE_OF_FIGURES_STYLE = styleName('table-of-figures');

/** The `table-of-figures` style of a stylesheet that declares none: the body text, no spacing. */
export const BUILT_IN_TABLE_OF_FIGURES_STYLE: ParagraphStyle = {
  basedOn: styleName('body'),
  text: {},
  paragraph: { spaceBeforePt: 0, spaceAfterPt: 0 },
  variants: {},
};

/** An entry of a list of figures or tables: the caption as it is drawn, and its block. */
export interface CaptionEntry {
  /** "Figure 1. The pump house." */
  readonly text: string;
  readonly id: NodeId | undefined;
}

/** The entries of a list of figures or of tables, in document order (ADR 0103). */
export function collectCaptionEntries(
  document: Document,
  stylesheet: Stylesheet,
  kind: CaptionKind,
): readonly CaptionEntry[] {
  const { byIndex } = numberCaptions(document, stylesheet);
  const byId = numberTargets(document, stylesheet);
  const entries: CaptionEntry[] = [];
  document.blocks.forEach((block, index) => {
    const number = byIndex[index];
    const caption = captionOf(block);
    if (number?.kind !== kind || caption === undefined) return;
    entries.push({ text: number.prefix + drawnText(caption, byId), id: block.id });
  });
  return entries;
}

/**
 * An estimate of the height of a caption in a width, in points, as for the text of a cover (ADR
 * 0099): a character is half the font size, which leaves room to spare.
 */
export function captionHeightPt(
  prefix: string,
  caption: readonly Inline[],
  widthPt: number,
  stylesheet: Stylesheet,
  numbers: ReadonlyMap<NodeId, NumberText> = new Map(),
): number {
  const text = prefix + drawnText(caption, numbers);
  return paragraphHeightPt(text, widthPt, stylesheet, CAPTION_STYLE);
}
