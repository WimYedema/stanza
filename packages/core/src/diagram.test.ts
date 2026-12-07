import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DIAGRAM_COLORS,
  diagramHash,
  diagramPicturePath,
  diagramSourceProblems,
  mermaidConfig,
  mermaidElementId,
  parseDiagramPictureName,
  readSvgSize,
  resolveDiagramTheme,
  sizedSvg,
} from './diagram.js';
import type { Document, DiagramFigure } from './document.js';
import { validateDocument } from './document-validation.js';
import { diagramLayout } from './figure.js';
import { isNodeId, type NodeId } from './ids.js';
import { sheet } from './stylesheet.testing.js';
import type { PageTemplate, Stylesheet } from './stylesheet.js';

const ID = 'p4c8w2m7ra' as NodeId;
const SOURCE = 'flowchart LR\n  A --> B';

const DEFAULT_STYLESHEET: Stylesheet = sheet({
  paragraph: {
    body: {
      text: { font: { kind: 'token', name: 'body' }, sizePt: 11 },
      paragraph: {},
      variants: {},
    },
  },
  fonts: { body: ['Aptos', 'Segoe UI'] },
});

const withDiagrams = (diagrams: Stylesheet['diagrams']): Stylesheet => ({
  ...DEFAULT_STYLESHEET,
  tokens: { ...DEFAULT_STYLESHEET.tokens, colors: new Map([['band', '#17607F']]) },
  ...(diagrams === undefined ? {} : { diagrams }),
});

describe('the theme of diagrams (ADR 0104)', () => {
  it('takes the font and size of the body style', () => {
    const theme = resolveDiagramTheme(DEFAULT_STYLESHEET);
    expect(theme.fontFamily).toBe('Aptos, "Segoe UI", sans-serif');
    expect(theme.fontSizePx).toBeCloseTo(14.67, 2);
  });

  it('takes the colour tokens the stylesheet names, and the defaults for the rest', () => {
    const theme = resolveDiagramTheme(
      withDiagrams({ colors: { border: { kind: 'token', name: 'band' } } }),
    );
    expect(theme.colors.border).toBe('#17607F');
    expect(theme.colors.fill).toBe(DEFAULT_DIAGRAM_COLORS.fill);
  });

  it('draws in strict mode with labels as SVG text', () => {
    const config = mermaidConfig(resolveDiagramTheme(DEFAULT_STYLESHEET));
    expect(config).toMatchObject({ securityLevel: 'strict', htmlLabels: false, theme: 'base' });
  });
});

describe('the hash of a diagram', () => {
  const theme = resolveDiagramTheme(DEFAULT_STYLESHEET);

  it('is twelve hexadecimal characters, the same for the same input', () => {
    expect(diagramHash(SOURCE, theme)).toMatch(/^[0-9a-f]{12}$/);
    expect(diagramHash(SOURCE, theme)).toBe(diagramHash(SOURCE, theme));
  });

  it('changes with the source and with the theme', () => {
    expect(diagramHash(`${SOURCE}\n`, theme)).not.toBe(diagramHash(SOURCE, theme));
    const other = resolveDiagramTheme(
      withDiagrams({ colors: { line: { kind: 'token', name: 'band' } } }),
    );
    expect(diagramHash(SOURCE, other)).not.toBe(diagramHash(SOURCE, theme));
  });

  it('is drawn under an element ID that starts with a letter, also for an ID that does not (item 323)', () => {
    expect(mermaidElementId('7c7tfjqmkj')).toBe('diagram-7c7tfjqmkj');
    expect(mermaidElementId('7c7tfjqmkj')).toMatch(/^[A-Za-z]/);
  });

  it('names the stored files, which can be read back', () => {
    const hash = diagramHash(SOURCE, theme);
    const path = diagramPicturePath(ID, hash, 'svg');
    expect(path).toBe(`assets/diagrams/${ID}-${hash}.svg`);
    expect(parseDiagramPictureName(path.slice('assets/diagrams/'.length))).toEqual({
      id: ID,
      hash,
      kind: 'svg',
    });
    expect(parseDiagramPictureName('notes.txt')).toBeUndefined();
    expect(isNodeId(ID)).toBe(true);
  });
});

describe('what a diagram may not set', () => {
  const codes = (source: string): string[] =>
    diagramSourceProblems(source).map((p) => `${p.severity}:${p.code}:${String(p.line)}`);

  it('refuses an init directive and config in the front matter', () => {
    expect(codes("%%{init: {'theme': 'dark'}}%%\nflowchart LR")).toEqual([
      'error:diagram-config:1',
    ]);
    expect(codes('---\ntitle: Orders\nconfig:\n  theme: dark\n---\nflowchart LR')).toEqual([
      'error:diagram-config:3',
    ]);
    expect(codes('---\ntitle: Orders\n---\nflowchart LR')).toEqual([]);
  });

  it('warns about colours set in the diagram', () => {
    expect(
      codes(
        'flowchart LR\n  A --> B\n  style A fill:#f9f\n  classDef x fill:#fff\n  linkStyle 0 x',
      ),
    ).toEqual([
      'warning:diagram-direct-style:3',
      'warning:diagram-direct-style:4',
      'warning:diagram-direct-style:5',
    ]);
  });

  it('are reported by the document check, with the alt text', () => {
    const diagram: DiagramFigure = {
      type: 'figure',
      id: ID,
      mermaid: '%%{init: {}}%%\nflowchart LR',
      alt: '',
    };
    const document: Document = { meta: { fields: {} }, blocks: [diagram] };
    const codes = validateDocument(document, DEFAULT_STYLESHEET).map((d) => d.code);
    expect(codes).toContain('diagram-config');
    expect(codes).toContain('figure-alt-missing');
    expect(codes).not.toContain('figure-invalid-path');
  });
});

describe('the size of a diagram', () => {
  it('is read from the viewBox, else from width and height', () => {
    expect(
      readSvgSize('<svg width="100%" viewBox="0 0 523 300" style="max-width: 523px;">'),
    ).toEqual({ widthPx: 523, heightPx: 300 });
    expect(readSvgSize('<svg width="40px" height="20">')).toEqual({ widthPx: 40, heightPx: 20 });
    expect(readSvgSize('<svg width="100%">')).toBeUndefined();
    expect(readSvgSize('<html>')).toBeUndefined();
  });

  const template: PageTemplate = {
    size: 'A4',
    margins: { topPt: 72, bottomPt: 72, leftPt: 72, rightPt: 72 },
  };

  it('is its own, never enlarged', () => {
    const layout = diagramLayout({}, { widthPx: 200, heightPx: 100 }, template, undefined);
    expect(layout.widthPt).toBe(150);
    expect(layout.heightPt).toBe(75);
    expect(layout.scale).toBe(1);
  });

  it('is at most the width its size asks for', () => {
    const full = diagramLayout({}, { widthPx: 2000, heightPx: 100 }, template, undefined);
    expect(full.widthPt).toBeCloseTo(595.3 - 144, 0);
    const half = diagramLayout(
      { size: 'half' },
      { widthPx: 2000, heightPx: 100 },
      template,
      undefined,
    );
    expect(half.widthPt).toBeCloseTo((595.3 - 144) / 2, 0);
  });
});

describe('sizedSvg (ADR 0104)', () => {
  it('gives the root of a Mermaid SVG the size of its picture', () => {
    const svg =
      '<svg id="d" width="100%" xmlns="http://www.w3.org/2000/svg" style="max-width: 523px;" viewBox="0 0 523 300"><g style="fill:red"/></svg>';
    expect(sizedSvg(svg, { widthPx: 523, heightPx: 300 })).toBe(
      '<svg width="523" height="300" id="d" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 523 300"><g style="fill:red"/></svg>',
    );
  });
});
