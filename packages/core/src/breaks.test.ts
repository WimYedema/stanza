import { describe, expect, it } from 'vitest';
import { validateDocument } from './document-validation.js';
import type { Block, Break, Document, Inline, Paragraph } from './document.js';
import { isNodeId, type NodeId } from './ids.js';
import { tidyBreaks } from './normalize.js';
import { breakStyles, resolveBreakStyle } from './style-resolution.js';
import { validateStylesheet } from './style-validation.js';
import { n, sheet } from './stylesheet.testing.js';
import { BUILT_IN_BREAK_STYLE, type BreakStyle, type Stylesheet } from './stylesheet.js';

/** Breaks between parts (ADR 0117): their checks, their tidying, and their styles. */

const id = (value: string): NodeId => {
  if (!isNodeId(value)) throw new Error(`invalid test ID ${value}`);
  return value;
};

const text = (value: string): Inline => ({ type: 'text', text: value, marks: [] });
const p = (value: string): Paragraph => ({ type: 'paragraph', content: [text(value)] });
const h = (value: string): Block => ({
  type: 'heading',
  level: 1,
  id: id('hhhhhhhhhh'),
  content: [text(value)],
});
const br: Break = { type: 'break' };
const documentOf = (...blocks: Block[]): Document => ({ meta: { fields: {} }, blocks });

const withBreaks = (styles: Record<string, BreakStyle>): Stylesheet => ({
  ...sheet(),
  breakStyles: new Map(Object.entries(styles).map(([name, style]) => [n(name), style])),
});

const codes = (document: Document, stylesheet = sheet()) =>
  validateDocument(document, stylesheet).map((d) => [d.code, d.path]);

describe('the checks of breaks', () => {
  it('accept a break between two parts', () => {
    expect(codes(documentOf(p('a'), br, p('b')))).toEqual([]);
  });

  it('report a break that repeats the one before it', () => {
    expect(codes(documentOf(p('a'), br, br, p('b')))).toEqual([['break-repeated', 'blocks[2]']]);
  });

  it('report a break at an edge: first, last, after a heading, or before one', () => {
    expect(codes(documentOf(br, p('a')))).toEqual([['break-at-edge', 'blocks[0]']]);
    expect(codes(documentOf(p('a'), br))).toEqual([['break-at-edge', 'blocks[1]']]);
    expect(codes(documentOf(h('A'), br, p('a')))).toEqual([['break-at-edge', 'blocks[1]']]);
    expect(codes(documentOf(p('a'), br, h('A')))).toEqual([['break-at-edge', 'blocks[1]']]);
  });

  it('check the blocks of a list item as their own parts', () => {
    const list: Block = { type: 'list', kind: 'bulleted', items: [{ blocks: [p('a'), br] }] };
    expect(codes(documentOf(list))).toEqual([['break-at-edge', 'blocks[0].items[0].blocks[1]']]);
  });

  it('take the built-in style break, a declared one, and refuse another', () => {
    const scene: Block = { type: 'break', style: n('scene') };
    const builtIn: Block = { type: 'break', style: n('break') };
    expect(codes(documentOf(p('a'), builtIn, p('b')))).toEqual([]);
    expect(codes(documentOf(p('a'), scene, p('b')))).toEqual([['unknown-style', 'blocks[1]']]);
    expect(codes(documentOf(p('a'), scene, p('b')), withBreaks({ scene: {} }))).toEqual([]);
  });
});

describe('tidyBreaks', () => {
  it('keeps one break of two in a row, and none at an edge or next to a heading', () => {
    const tidy = tidyBreaks(documentOf(br, p('a'), br, br, p('b'), br, h('A'), br, p('c'), br));
    expect(tidy.blocks).toEqual([p('a'), br, p('b'), h('A'), p('c')]);
  });

  it('tidies the blocks of list items too', () => {
    const list: Block = {
      type: 'list',
      kind: 'bulleted',
      items: [{ blocks: [p('a'), br] }],
    };
    expect(tidyBreaks(documentOf(list)).blocks).toEqual([
      { type: 'list', kind: 'bulleted', items: [{ blocks: [p('a')] }] },
    ]);
  });
});

describe('break styles', () => {
  it('have the built-in break, which draws * * *, unless the stylesheet declares one', () => {
    expect(breakStyles(sheet()).get(n('break'))).toBe(BUILT_IN_BREAK_STYLE);
    expect(resolveBreakStyle(sheet(), n('break'))).toEqual({ name: 'break', text: '* * *' });
    const space = withBreaks({ break: {} });
    expect(resolveBreakStyle(space, n('break'))).toEqual({ name: 'break' });
  });

  it('inherit from their base, property by property', () => {
    const stylesheet = withBreaks({
      scene: { text: '* * *', paragraphStyle: n('code') },
      chapter: { basedOn: n('scene'), label: 'Chapter' },
    });
    expect(resolveBreakStyle(stylesheet, n('chapter'))).toEqual({
      name: 'chapter',
      label: 'Chapter',
      text: '* * *',
      paragraphStyle: 'code',
    });
  });

  it('are checked: their paragraph style, a text and a rule together, and their bases', () => {
    const stylesheet = withBreaks({
      lost: { paragraphStyle: n('missing') },
      both: { text: '⁂', rule: { widthPt: 1, color: { kind: 'hex', hex: '#000000' } } },
      loop: { basedOn: n('loop') },
    });
    expect(validateStylesheet(stylesheet).map((d) => [d.code, d.path])).toEqual(
      expect.arrayContaining([
        ['unknown-break-paragraph-style', 'break-styles.lost.paragraph-style'],
        ['break-text-and-rule', 'break-styles.both'],
        ['style-cycle', 'break-styles.loop.based-on'],
      ]),
    );
  });
});
