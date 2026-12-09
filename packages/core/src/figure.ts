import { BODY_STYLE, RECORD_HEADING_STYLE } from './default-styles.js';
import type { Figure } from './document.js';
import type { ImageInfo } from './image-info.js';
import { PAGE_SIZES } from './page-template.js';
import { isStyleName, type StyleName } from './style-name.js';
import type { ResolvedParagraphStyle } from './style-resolution.js';
import {
  BUILT_IN_CAPTION_STYLE,
  BUILT_IN_TABLE_OF_FIGURES_STYLE,
  CAPTION_STYLE,
  TABLE_OF_FIGURES_STYLE,
  captionHeightPt,
} from './captions.js';
import type { CaptionNumber } from './captions.js';
import type { Inline } from './document.js';
import type { NodeId } from './ids.js';
import type { PageTemplate, ParagraphStyle, Stylesheet } from './stylesheet.js';

function styleName(value: string): StyleName {
  if (!isStyleName(value)) throw new Error(`Invalid style name "${value}".`);
  return value;
}

/** The paragraph style of a figure's image paragraph (ADR 0102). */
export const FIGURE_STYLE = styleName('figure');

/**
 * The `figure` style of a stylesheet that declares none: centred, with a little room around the
 * picture. It is not based on `body`, so an exact line height there does not cut the picture off.
 */
export const BUILT_IN_FIGURE_STYLE: ParagraphStyle = {
  text: {},
  paragraph: {
    alignment: 'center',
    spaceBeforePt: 6,
    spaceAfterPt: 6,
    lineSpacing: { rule: 'multiple', factor: 1 },
  },
  variants: {},
};

/**
 * The `record-heading` style of a stylesheet that declares none (ADR 0126): the text of the body,
 * bold, with space before, kept with the record it starts.
 */
export const BUILT_IN_RECORD_HEADING_STYLE: ParagraphStyle = {
  basedOn: BODY_STYLE,
  text: { bold: true },
  paragraph: { spaceBeforePt: 12, spaceAfterPt: 4, keepWithNext: true },
  variants: {},
};

/**
 * The stylesheet with the styles that it may leave out filled in (ADR 0102, ADR 0103): the
 * `figure`, `caption` and `table-of-figures` styles. What builds and draws documents uses this; what edits the stylesheet file does
 * not.
 */
export function withBuiltInStyles(stylesheet: Stylesheet): Stylesheet {
  const missing = (
    [
      [FIGURE_STYLE, BUILT_IN_FIGURE_STYLE],
      [CAPTION_STYLE, BUILT_IN_CAPTION_STYLE],
      [TABLE_OF_FIGURES_STYLE, BUILT_IN_TABLE_OF_FIGURES_STYLE],
      [RECORD_HEADING_STYLE, BUILT_IN_RECORD_HEADING_STYLE],
    ] as const
  ).filter(([name]) => !stylesheet.paragraphStyles.has(name));
  if (missing.length === 0) return stylesheet;
  return {
    ...stylesheet,
    paragraphStyles: new Map([...stylesheet.paragraphStyles, ...missing]),
  };
}

/** The file types a figure can show, by the extension of its path. */
const FIGURE_EXTENSIONS = /\.(png|jpe?g)$/i;

export const hasFigureExtension = (src: string): boolean =>
  FIGURE_EXTENSIONS.test(src.replace(/[?#].*$/, ''));

/**
 * The `src` of a figure as a relative path with its URL escapes undone, or undefined when it is a
 * URL, absolute, or has a query or a fragment.
 */
export function figureSrcPath(src: string): string | undefined {
  if (src === '' || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(src) || src.startsWith('/')) return undefined;
  if (/[?#\\]/.test(src)) return undefined;
  // Each segment is decoded on its own, so that an escaped `/` cannot add a folder.
  const segments: string[] = [];
  for (const segment of src.split('/')) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      return undefined;
    }
    if (/[/\\]/.test(decoded)) return undefined;
    segments.push(decoded);
  }
  const path = segments.join('/');
  return /^[A-Za-z]:/.test(path) ? undefined : path;
}

/**
 * The path in the project of the image of a figure, from the path of its document, relative to
 * the project root, and the figure's `src` (ADR 0102). Undefined when `src` is not a relative
 * path or leads out of the project.
 */
export function resolveFigurePath(documentPath: string, src: string): string | undefined {
  const path = figureSrcPath(src);
  if (path === undefined) return undefined;
  const segments = documentPath.split('/').slice(0, -1);
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (segments.length === 0) return undefined;
      segments.pop();
    } else segments.push(segment);
  }
  return segments.length === 0 ? undefined : segments.join('/');
}

/** Below this many pixels per inch at its printed width, a picture looks blurred in print. */
export const MIN_FIGURE_PIXELS_PER_INCH = 150;

/** A picture that would have to shrink below this share of its width gets a warning. */
export const MIN_FIGURE_SCALE = 0.5;

/** How a figure is drawn on the page. */
export interface FigureLayout {
  readonly widthPt: number;
  readonly heightPt: number;
  /** The share of the asked width that the picture keeps, so that it fits on a page; at most 1. */
  readonly scale: number;
  /** Pixels per inch at the printed width. */
  readonly pixelsPerInch: number;
}

/** The width of the text of a page template, in points. */
export function textWidthPt(template: PageTemplate): number {
  return PAGE_SIZES[template.size].widthPt - template.margins.leftPt - template.margins.rightPt;
}

/** The room a caption needs below or above its figure, in points; 0 without one. */
export function figureCaptionHeightPt(
  caption: readonly Inline[] | undefined,
  prefix: string,
  template: PageTemplate,
  stylesheet: Stylesheet,
  numbers: ReadonlyMap<NodeId, CaptionNumber> = new Map(),
): number {
  if (caption === undefined || caption.length === 0) return 0;
  return captionHeightPt(prefix, caption, textWidthPt(template), stylesheet, numbers);
}

/**
 * The size of the picture of a figure on the page (ADR 0102): the share of the text width that
 * its size asks for, with the aspect ratio of the image, made smaller when it, the spacing of its
 * paragraph and its caption would not fit in the height of the text area, which Word never does
 * itself. The image and its caption are kept on one page.
 */
export function figureLayout(
  figure: Pick<Figure, 'size'>,
  image: ImageInfo,
  template: PageTemplate,
  style: ResolvedParagraphStyle | undefined,
  captionHeightPt = 0,
): FigureLayout {
  const askedPt = textWidthPt(template) * (figure.size === 'half' ? 0.5 : 1);
  return fitOnPage(askedPt, image, template, style, captionHeightPt);
}

/**
 * The size of the picture of a diagram on the page (ADR 0104): its own size, never enlarged, so
 * that its text keeps the size of the body text, and at most the share of the text width that its
 * size asks for; then made smaller to fit on the page with its caption, as an image is.
 * `image` is the size of the SVG in CSS pixels.
 */
export function diagramLayout(
  figure: Pick<Figure, 'size'>,
  image: Pick<ImageInfo, 'widthPx' | 'heightPx'>,
  template: PageTemplate,
  style: ResolvedParagraphStyle | undefined,
  captionHeightPt = 0,
): FigureLayout {
  const ownPt = image.widthPx * PT_PER_CSS_PIXEL;
  const askedPt = Math.min(ownPt, textWidthPt(template) * (figure.size === 'half' ? 0.5 : 1));
  return fitOnPage(askedPt, image, template, style, captionHeightPt);
}

/** Points per CSS pixel: 72 points and 96 pixels to the inch. */
const PT_PER_CSS_PIXEL = 0.75;

function fitOnPage(
  askedPt: number,
  image: Pick<ImageInfo, 'widthPx' | 'heightPx'>,
  template: PageTemplate,
  style: ResolvedParagraphStyle | undefined,
  captionHeightPt: number,
): FigureLayout {
  const page = PAGE_SIZES[template.size];
  const { margins } = template;
  const textHeightPt = page.heightPt - margins.topPt - margins.bottomPt;
  const askedHeightPt = (askedPt * image.heightPx) / image.widthPx;
  const spacing = (style?.paragraph.spaceBeforePt ?? 0) + (style?.paragraph.spaceAfterPt ?? 0);
  const availablePt = Math.max(0, textHeightPt - spacing - captionHeightPt);
  const scale = askedHeightPt > availablePt ? availablePt / askedHeightPt : 1;
  const widthPt = askedPt * scale;
  return {
    widthPt,
    heightPt: askedHeightPt * scale,
    scale,
    pixelsPerInch: widthPt > 0 ? (image.widthPx * 72) / widthPt : 0,
  };
}
