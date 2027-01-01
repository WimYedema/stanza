import { describe, expect, it } from 'vitest';
import type { Document, ImageFigure } from './document.js';
import { validateDocument } from './document-validation.js';
import {
  BUILT_IN_FIGURE_STYLE,
  FIGURE_STYLE,
  figureLayout,
  figureSrcPath,
  hasFigureExtension,
  resolveFigurePath,
  withBuiltInStyles,
} from './figure.js';
import type { NodeId } from './ids.js';
import { resolveParagraphStyle } from './style-resolution.js';
import { validateStylesheet } from './style-validation.js';
import { BUILT_IN_PAGE_TEMPLATE, type ParagraphStyle } from './stylesheet.js';
import { sheet as testStylesheet } from './stylesheet.testing.js';

const ID = 'k7m2q9x4zb' as NodeId;

const figure = (extra: Partial<ImageFigure> = {}): ImageFigure => ({
  type: 'figure',
  id: ID,
  src: '../assets/pump.png',
  alt: 'Three tanks beside the pump house',
  ...extra,
});

const documentOf = (...blocks: Document['blocks']): Document => ({
  meta: { fields: {} },
  blocks,
});

const codes = (document: Document): string[] =>
  validateDocument(document, testStylesheet()).map((d) => `${d.severity}:${d.code}`);

describe('the path of the image of a figure', () => {
  it('is relative to the document, and found from the project root', () => {
    expect(resolveFigurePath('docs/report.stanza.md', '../assets/pump.png')).toBe(
      'assets/pump.png',
    );
    expect(resolveFigurePath('report.stanza.md', 'assets/pump.png')).toBe('assets/pump.png');
    expect(resolveFigurePath('docs/a/b.stanza.md', './pic.png')).toBe('docs/a/pic.png');
  });

  it('has its URL escapes undone', () => {
    expect(resolveFigurePath('report.stanza.md', 'assets/pump%20house.png')).toBe(
      'assets/pump house.png',
    );
  });

  it('may not lead out of the project, or be a URL or absolute', () => {
    expect(resolveFigurePath('report.stanza.md', '../pump.png')).toBeUndefined();
    expect(resolveFigurePath('docs/report.stanza.md', '../../pump.png')).toBeUndefined();
    for (const src of [
      'https://example.com/a.png',
      '/abs/a.png',
      'C:/a.png',
      'a.png?x',
      '%E0',
      'a%2F..%2F..%2Fb.png',
    ]) {
      expect(figureSrcPath(src)).toBeUndefined();
      expect(resolveFigurePath('report.stanza.md', src)).toBeUndefined();
    }
  });

  it('names a PNG or a JPEG by its extension', () => {
    expect(['a.png', 'a.PNG', 'a.jpg', 'a.jpeg'].every(hasFigureExtension)).toBe(true);
    expect(['a.gif', 'a.svg', 'a'].some(hasFigureExtension)).toBe(false);
  });
});

describe('the checks of a figure', () => {
  it('accepts a figure with an ID, alt text and a PNG', () => {
    expect(codes(documentOf(figure()))).toEqual([]);
    expect(codes(documentOf(figure({ size: 'half', src: 'pic.jpeg' })))).toEqual([]);
  });

  it('asks for an ID, as for headings and tables', () => {
    const { type, src, alt } = figure();
    expect(codes(documentOf({ type, src, alt }))).toEqual(['warning:missing-id']);
  });

  it('requires alt text unless the figure is decorative', () => {
    expect(codes(documentOf(figure({ alt: ' ' })))).toEqual(['error:figure-alt-missing']);
    expect(codes(documentOf(figure({ alt: '', decorative: true })))).toEqual([]);
    expect(codes(documentOf(figure({ decorative: true })))).toEqual([
      'warning:figure-decorative-alt',
    ]);
  });

  it('refuses a path that is not relative, and a file that is not a PNG or JPEG', () => {
    expect(codes(documentOf(figure({ src: 'https://example.com/a.png' })))).toEqual([
      'error:figure-invalid-path',
    ]);
    expect(codes(documentOf(figure({ src: 'pic.gif' })))).toEqual(['error:figure-unsupported']);
  });

  it('refuses a figure in a list', () => {
    const list: Document['blocks'][number] = {
      type: 'list',
      kind: 'bulleted',
      items: [{ blocks: [figure() as never] }],
    };
    expect(codes(documentOf(list))).toContain('error:figure-not-top-level');
  });
});

describe('the figure style', () => {
  it('is built in when the stylesheet has none, and the stylesheet own wins', () => {
    const plain = testStylesheet();
    expect(plain.paragraphStyles.has(FIGURE_STYLE)).toBe(false);
    expect(withBuiltInStyles(plain).paragraphStyles.get(FIGURE_STYLE)).toBe(BUILT_IN_FIGURE_STYLE);
    const own: ParagraphStyle = { text: {}, paragraph: { alignment: 'left' }, variants: {} };
    const declared = withBuiltInStyles(testStylesheet({ paragraph: { figure: own } }));
    expect(declared.paragraphStyles.get(FIGURE_STYLE)).toBe(own);
    expect(validateStylesheet(withBuiltInStyles(plain))).toEqual([]);
  });

  it('may not have an exact line height, which cuts the picture off', () => {
    const exact: ParagraphStyle = {
      text: {},
      paragraph: { lineSpacing: { rule: 'exactly', pt: 12 } },
      variants: {},
    };
    const diagnostics = validateStylesheet(testStylesheet({ paragraph: { figure: exact } }));
    expect(diagnostics.map((d) => [d.code, d.path])).toEqual([
      ['figure-exact-line-height', 'paragraph-styles.figure.line-spacing'],
    ]);
  });
});

describe('the size of a figure on the page', () => {
  // A4 with 72 pt margins: 451.3 pt of text width and 697.9 pt of text height.
  const page = BUILT_IN_PAGE_TEMPLATE;
  const style = resolveParagraphStyle(withBuiltInStyles(testStylesheet()), FIGURE_STYLE);

  it('is the text width, or half of it, with the aspect ratio of the image', () => {
    const image = { format: 'png', widthPx: 2000, heightPx: 1000 } as const;
    const full = figureLayout({}, image, page, style);
    expect(full.widthPt).toBeCloseTo(451.3);
    expect(full.heightPt).toBeCloseTo(225.65);
    expect(full.scale).toBe(1);
    expect(full.pixelsPerInch).toBeCloseTo((2000 * 72) / 451.3);
    const half = figureLayout({ size: 'half' }, image, page, style);
    expect(half.widthPt).toBeCloseTo(225.65);
  });

  it('is made smaller when it and its spacing are higher than the text area', () => {
    const image = { format: 'png', widthPx: 1000, heightPx: 3000 } as const;
    const layout = figureLayout({}, image, page, style);
    // The built-in style has 6 pt before and after.
    expect(layout.heightPt).toBeCloseTo(697.9 - 12);
    expect(layout.widthPt).toBeCloseTo((697.9 - 12) / 3);
    expect(layout.scale).toBeCloseTo((697.9 - 12) / 3 / 451.3);
  });
});
