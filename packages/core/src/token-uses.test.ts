import { describe, expect, it } from 'vitest';
import { BUILT_IN_PAGE_TEMPLATE } from './stylesheet.js';
import { n, plainStyle, sheet } from './stylesheet.testing.js';
import { stylesUsingToken, tokenUses, usesOfToken } from './token-uses.js';

const brand = { kind: 'token', name: 'brand' } as const;
const rule = { kind: 'token', name: 'rule' } as const;
const serif = { kind: 'token', name: 'serif' } as const;

const stylesheet = sheet({
  colors: { brand: '#2E75B6', rule: '#BFBFBF', unused: '#000000' },
  fonts: { serif: ['Georgia'] },
  paragraph: {
    body: { ...plainStyle, text: { font: serif, color: brand } },
    note: {
      ...plainStyle,
      basedOn: n('body'),
      paragraph: { background: rule },
      variants: { strong: { color: brand }, emphasis: null },
    },
  },
  character: { status: { text: { highlight: brand } } },
  table: {
    'table-grid': {
      headerRow: { text: { color: brand }, background: rule },
      bandedRows: { odd: rule },
      border: {
        outer: { widthPt: 1, color: brand },
        insideVertical: { widthPt: 0.5, color: rule },
      },
    },
  },
  pageTemplates: {
    page: {
      ...BUILT_IN_PAGE_TEMPLATE,
      cover: {
        kind: 'rows',
        rows: [{ height: { kind: 'auto' }, valign: 'top', background: brand, content: [] }],
      },
      footer: {
        left: [],
        center: [],
        right: [],
        grid: {
          kind: 'grid',
          columns: [{ kind: 'share', fr: 1 }],
          rows: [{ kind: 'auto' }],
          areas: [['main']],
          area: { main: { valign: 'top', background: rule, content: [] } },
        },
      },
    },
  },
});

describe('tokenUses (ADR 0107)', () => {
  const uses = tokenUses(stylesheet);
  const of = (kind: 'color' | 'font', name: string): string[] =>
    usesOfToken(uses, kind, name).map(({ place, property }) => {
      switch (place.kind) {
        case 'paragraph-style':
        case 'character-style':
          return `${place.style}${place.mark === undefined ? '' : `/${place.mark}`}.${property}`;
        case 'table-style':
          return `${place.style}/${place.part}.${property}`;
        case 'page-layout':
          return `${place.template}/${place.area}.${property}`;
        case 'break-style':
          return `${place.style}/break.${property}`;
        default:
          return `diagrams.${property}`;
      }
    });

  it('finds a colour in styles, variants, the parts of a table style and page layouts', () => {
    expect(of('color', 'brand')).toEqual([
      'body.color',
      'note/strong.color',
      'status.highlight',
      'table-grid/header-row.color',
      'table-grid/borders.outer',
      'page/cover.background',
    ]);
    expect(of('color', 'rule')).toEqual([
      'note.background',
      'table-grid/header-row.background',
      'table-grid/banded-rows.odd',
      'table-grid/borders.inside-vertical',
      'page/footer.background',
    ]);
  });

  it('finds a font, and nothing for a token no one uses', () => {
    expect(of('font', 'serif')).toEqual(['body.font']);
    expect(of('color', 'unused')).toEqual([]);
  });

  it('counts each style once, and not the page layouts', () => {
    expect(stylesUsingToken(uses, 'color', 'brand')).toBe(4);
    expect(stylesUsingToken(uses, 'color', 'rule')).toBe(2);
    expect(stylesUsingToken(uses, 'color', 'unused')).toBe(0);
  });

  it('finds the colour of the rule of a break style, and counts the style (ADR 0117)', () => {
    const withBreaks = {
      ...stylesheet,
      breakStyles: new Map([[n('scene'), { rule: { widthPt: 0.5, color: rule } }]]),
    };
    const found = tokenUses(withBreaks);
    expect(usesOfToken(found, 'color', 'rule').at(-2)).toEqual({
      token: 'rule',
      tokenKind: 'color',
      place: { kind: 'break-style', style: 'scene' },
      property: 'rule',
    });
    expect(stylesUsingToken(found, 'color', 'rule')).toBe(3);
  });

  it('counts a cell style, so that its color is not shown as unused (B-553)', () => {
    const withCells = { ...stylesheet, cellStyles: new Map([[n('alarm'), { background: rule }]]) };
    expect(stylesUsingToken(tokenUses(withCells), 'color', 'rule')).toBe(3);
  });

  it('finds the colours of diagrams', () => {
    const withDiagrams = { ...stylesheet, diagrams: { colors: { line: rule } } };
    expect(usesOfToken(tokenUses(withDiagrams), 'color', 'rule').at(-1)).toEqual({
      token: 'rule',
      tokenKind: 'color',
      place: { kind: 'diagrams' },
      property: 'line',
    });
  });
});
