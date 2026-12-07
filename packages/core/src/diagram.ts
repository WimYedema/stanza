import { BODY_STYLE } from './default-styles.js';
import type { NodeId } from './ids.js';
import type { ImageAsset } from './image-info.js';
import { sha256Hex, utf8 } from './source-stamp.js';
import { resolveParagraphStyle } from './style-resolution.js';
import type { DiagramColorRole, Stylesheet } from './stylesheet.js';

/**
 * The Mermaid version that Stanza draws with (ADR 0104). It is part of the hash of every diagram,
 * so changing it makes every stored picture out of date; it is changed on purpose, with the
 * package that draws.
 */
export const MERMAID_VERSION = '12.3.0';

/** Where the pictures of diagrams are stored, from the root of the project (ADR 0104). */
export const DIAGRAMS_DIRECTORY = 'assets/diagrams';

/** The language of a fence that is a diagram at the top level of a document. */
export const MERMAID_LANGUAGE = 'mermaid';

/** How many hexadecimal characters of the SHA-256 name a picture. */
const HASH_LENGTH = 12;

/** The colours of a diagram when the stylesheet names none: greys that suit any document. */
export const DEFAULT_DIAGRAM_COLORS: Readonly<Record<DiagramColorRole, string>> = {
  fill: '#EEEEEE',
  'fill-alt': '#F7F7F7',
  border: '#999999',
  line: '#666666',
  text: '#333333',
};

/** The size of the body text when the stylesheet gives none, in points. */
const DEFAULT_FONT_SIZE_PT = 11;

/** The look of the diagrams of a stylesheet as values: what a picture is drawn with. */
export interface DiagramTheme {
  /** A CSS font-family list, the families of the body font in order. */
  readonly fontFamily: string;
  readonly fontSizePx: number;
  readonly colors: Readonly<Record<DiagramColorRole, string>>;
}

const cssFamily = (family: string): string =>
  /^[A-Za-z-]+$/.test(family) ? family : `"${family.replace(/["\\]/g, '\\$&')}"`;

/**
 * The theme of diagrams (ADR 0104): the font and size of the style `body`, and a colour for each
 * role from the `diagrams` section, or its default. A token that is not there is reported by the
 * stylesheet check; here it falls back to the default.
 */
export function resolveDiagramTheme(stylesheet: Stylesheet): DiagramTheme {
  const body = resolveParagraphStyle(stylesheet, BODY_STYLE)?.text;
  const font = body?.font;
  const families =
    font === undefined
      ? []
      : font.kind === 'families'
        ? font.families
        : (stylesheet.tokens.fonts.get(font.name) ?? []);
  const colors = { ...DEFAULT_DIAGRAM_COLORS };
  for (const [role, value] of Object.entries(stylesheet.diagrams?.colors ?? {})) {
    const hex = value.kind === 'hex' ? value.hex : stylesheet.tokens.colors.get(value.name);
    if (hex !== undefined) colors[role as DiagramColorRole] = hex;
  }
  return {
    fontFamily: [...families.map(cssFamily), 'sans-serif'].join(', '),
    fontSizePx: ((body?.sizePt ?? DEFAULT_FONT_SIZE_PT) * 4) / 3,
    colors,
  };
}

/**
 * The configuration Mermaid draws with (ADR 0104): the `base` theme with the variables of the
 * stylesheet, strict mode, and labels as SVG text, since Word does not draw HTML inside SVG.
 */
export function mermaidConfig(theme: DiagramTheme): Readonly<Record<string, unknown>> {
  const { colors } = theme;
  const fontSize = Math.round(theme.fontSizePx * 100) / 100;
  return {
    startOnLoad: false,
    theme: 'base',
    securityLevel: 'strict',
    deterministicIds: true,
    htmlLabels: false,
    flowchart: { htmlLabels: false },
    // Sequence diagrams take their fonts from these, not from the theme; their own settings
    // (`sequence.messageFontSize` and the like) were ignored in Mermaid 12.3.0.
    fontFamily: theme.fontFamily,
    fontSize,
    themeVariables: {
      fontFamily: theme.fontFamily,
      fontSize: `${String(fontSize)}px`,
      primaryColor: colors.fill,
      primaryTextColor: colors.text,
      primaryBorderColor: colors.border,
      secondaryColor: colors['fill-alt'],
      secondaryTextColor: colors.text,
      secondaryBorderColor: colors.border,
      tertiaryColor: colors['fill-alt'],
      tertiaryTextColor: colors.text,
      tertiaryBorderColor: colors.border,
      lineColor: colors.line,
      textColor: colors.text,
      nodeTextColor: colors.text,
    },
  };
}

/** What the element ID that Mermaid draws a diagram under starts with. */
const ELEMENT_PREFIX = 'diagram-';

/**
 * The ID that Mermaid draws a diagram under, which is the ID of its SVG. Mermaid's CSS selects
 * everything by it (`#<id> .cluster rect`), and an ID selector cannot start with a digit, as a
 * block ID can: the CSS was then dropped and the picture drawn without it (item 323). So the ID
 * starts with a letter.
 */
export const mermaidElementId = (id: string): string => `${ELEMENT_PREFIX}${id}`;

/**
 * The hash of what a picture is drawn from (ADR 0104): the source, the Mermaid version, the
 * configuration with the theme, and the element ID it is drawn under. The stored picture is current
 * when its name holds this hash. The prefix of the element ID is in it since item 323, so that the
 * pictures drawn without their CSS are drawn again.
 */
export function diagramHash(source: string, theme: DiagramTheme): string {
  const input = JSON.stringify({
    mermaid: MERMAID_VERSION,
    element: ELEMENT_PREFIX,
    config: mermaidConfig(theme),
    source,
  });
  return sha256Hex(utf8(input)).slice(0, HASH_LENGTH);
}

export type DiagramPictureKind = 'svg' | 'png';

/** The path in the project of a stored picture: `assets/diagrams/<id>-<hash>.svg`. */
export function diagramPicturePath(id: NodeId, hash: string, kind: DiagramPictureKind): string {
  return `${DIAGRAMS_DIRECTORY}/${id}-${hash}.${kind}`;
}

const PICTURE_NAME = /^([0-9a-hjkmnp-tv-z]{10})-([0-9a-f]{12})\.(svg|png)$/;

/** The ID, hash and kind in the name of a stored picture, or undefined for another file. */
export function parseDiagramPictureName(
  name: string,
): { readonly id: string; readonly hash: string; readonly kind: DiagramPictureKind } | undefined {
  const match = PICTURE_NAME.exec(name);
  if (match === null) return undefined;
  const [, id = '', hash = '', kind] = match;
  return { id, hash, kind: kind === 'png' ? 'png' : 'svg' };
}

/** A problem in the source of a diagram that can be seen without drawing it. */
export interface DiagramSourceProblem {
  readonly severity: 'error' | 'warning';
  readonly code: 'diagram-config' | 'diagram-direct-style';
  readonly message: string;
  /** The line in the source, counted from 1. */
  readonly line: number;
}

const DIRECTIVE = /^\s*%%\{/;
const DIRECT_STYLE = /^\s*(style|classDef|linkStyle)\s/;

/**
 * What a diagram may not set (ADR 0104): an init directive or `config` in its front matter set
 * the theme from the document, which is an error; `style`, `classDef` and `linkStyle` set colours
 * on single parts, which is direct formatting and a warning.
 */
export function diagramSourceProblems(source: string): DiagramSourceProblem[] {
  const problems: DiagramSourceProblem[] = [];
  const lines = source.split('\n');
  let frontMatterEnd = -1;
  if (lines[0]?.trim() === '---') {
    frontMatterEnd = lines.findIndex((line, index) => index > 0 && line.trim() === '---');
  }
  lines.forEach((line, index) => {
    if (index > 0 && index < frontMatterEnd && /^config\s*:/.test(line)) {
      problems.push({
        severity: 'error',
        code: 'diagram-config',
        message:
          'A diagram may not set its own configuration; its look comes from the stylesheet. Remove "config".',
        line: index + 1,
      });
    } else if (index > frontMatterEnd && DIRECTIVE.test(line)) {
      problems.push({
        severity: 'error',
        code: 'diagram-config',
        message:
          'A diagram may not set its own configuration; its look comes from the stylesheet. Remove the "%%{…}%%" directive.',
        line: index + 1,
      });
    } else if (index > frontMatterEnd && DIRECT_STYLE.test(line)) {
      const word = DIRECT_STYLE.exec(line)?.[1] ?? 'style';
      problems.push({
        severity: 'warning',
        code: 'diagram-direct-style',
        message: `"${word}" sets colours in the diagram itself; the colours of diagrams come from the stylesheet (diagrams.colors).`,
        line: index + 1,
      });
    }
  });
  return problems;
}

/**
 * The size of an SVG picture in CSS pixels, from the `viewBox` of its root element, else its
 * numeric `width` and `height`. Undefined when it has neither.
 */
export function readSvgSize(
  svg: string,
): { readonly widthPx: number; readonly heightPx: number } | undefined {
  const root = /<svg\b[^>]*>/i.exec(svg)?.[0];
  if (root === undefined) return undefined;
  const attribute = (name: string): string | undefined =>
    new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(root)?.[1];
  const box = attribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if (box?.length === 4) {
    const [, , widthPx = 0, heightPx = 0] = box;
    if (widthPx > 0 && heightPx > 0) return { widthPx, heightPx };
  }
  const widthPx = Number(attribute('width')?.replace(/px$/, ''));
  const heightPx = Number(attribute('height')?.replace(/px$/, ''));
  return widthPx > 0 && heightPx > 0 ? { widthPx, heightPx } : undefined;
}

/** The stored picture of a diagram, as the project loaded it for the build (ADR 0104). */
export interface DiagramPicture {
  /** The SVG as it is stored. */
  readonly svg: Uint8Array;
  /** The size of the SVG in CSS pixels. */
  readonly widthPx: number;
  readonly heightPx: number;
  /** The PNG that Word shows where it cannot draw SVG. */
  readonly png: ImageAsset;
}

/**
 * The key of the picture of a diagram among the figure images that the editor is given (ADR
 * 0104): a diagram has no `src`, so its picture goes by its ID.
 */
export const diagramImageKey = (id: string): string => `mermaid:${id}`;

/**
 * The SVG with its root sized in pixels, as the size of its picture: Mermaid writes
 * `width="100%"` and a `max-width` style, which leave a picture on its own without a size.
 */
export function sizedSvg(
  svg: string,
  size: { readonly widthPx: number; readonly heightPx: number },
): string {
  return svg.replace(/<svg\b[^>]*>/i, (root) =>
    root
      .replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/gi, '')
      .replace(/\sstyle\s*=\s*("[^"]*"|'[^']*')/i, '')
      .replace(
        /^<svg\b/i,
        `<svg width="${String(size.widthPx)}" height="${String(size.heightPx)}"`,
      ),
  );
}
