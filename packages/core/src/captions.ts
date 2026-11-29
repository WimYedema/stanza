import { paragraphHeightPt } from './cover-fit.js';
import { inlineText, type Block, type Document, type Inline } from './document.js';
import type { NodeId } from './ids.js';
import { isStyleName, type StyleName } from './style-name.js';
import {
  DEFAULT_CAPTIONS,
  type CaptionKind,
  type CaptionStyle,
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

/** The number of a captioned block. */
export interface CaptionNumber {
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

/** The caption of a block, when it is one that has a caption and the caption has text. */
export function captionOf(block: Block): readonly Inline[] | undefined {
  if (block.type !== 'figure' && block.type !== 'table') return undefined;
  return block.caption !== undefined && block.caption.length > 0 ? block.caption : undefined;
}

/**
 * The numbers of the captioned figures and tables of a document (ADR 0102): in document order,
 * each kind on its own, from 1 in each document. A block without a caption has no number.
 */
export function numberCaptions(
  document: Document,
  stylesheet: Pick<Stylesheet, 'captions'>,
): CaptionNumbers {
  const counts: Record<CaptionKind, number> = { figure: 0, table: 0 };
  const byId = new Map<NodeId, CaptionNumber>();
  const byIndex = document.blocks.map((block): CaptionNumber | undefined => {
    if (captionOf(block) === undefined || (block.type !== 'figure' && block.type !== 'table')) {
      return undefined;
    }
    const kind = block.type;
    counts[kind] += 1;
    const { label, separator } = captionStyle(stylesheet, kind);
    const text = `${label} ${String(counts[kind])}`.trim();
    const number = { kind, number: counts[kind], text, prefix: `${text}${separator}` };
    if (block.id !== undefined) byId.set(block.id, number);
    return number;
  });
  return { byIndex, byId };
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
): number {
  const text = prefix + caption.map(inlineText).join('');
  return paragraphHeightPt(text, widthPt, stylesheet, CAPTION_STYLE);
}
