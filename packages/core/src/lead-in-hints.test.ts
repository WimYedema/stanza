import { describe, expect, it } from 'vitest';
import type { Block, Inline, ListItemBlock, Mark } from './document.js';
import { findHints } from './hints.js';
import { n, plainStyle, sheet } from './stylesheet.testing.js';
import type { ParagraphStyle } from './stylesheet.js';

/** The hint that offers a style with a lead-in (B-349). */

const text = (value: string, ...marks: Mark['type'][]): Inline => ({
  type: 'text',
  text: value,
  marks: marks.map((type) => ({ type }) as Mark),
});
const paragraph = (content: Inline[], style?: string): Block & ListItemBlock => ({
  type: 'paragraph',
  content,
  ...(style === undefined ? {} : { style: n(style) }),
});
const pumps = [paragraph([text('Pumps.', 'strong'), text(' Two big ones.')])];
const plain = [paragraph([text('Nothing in bold.')])];
const list = (items: ListItemBlock[][], extra: object = {}): Block => ({
  type: 'list',
  kind: 'bulleted',
  items: items.map((blocks) => ({ blocks })),
  ...extra,
});

const based = (on: string, extra: Partial<ParagraphStyle> = {}): ParagraphStyle => ({
  ...plainStyle,
  basedOn: n(on),
  ...extra,
});
const leadIn = { variants: { 'lead-in': { bold: true } } };
const BASE = {
  body: { ...plainStyle, variants: { strong: { bold: true } } },
  'list-bulleted': based('body'),
  'list-numbered': based('list-bulleted'),
  indented: based('body', { paragraph: { indentLeftPt: 18 } }),
};
const stylesheet = sheet({
  paragraph: {
    ...BASE,
    'list-terms': based('list-bulleted', { ...leadIn, label: 'Terms' }),
    'list-parts': based('list-terms'),
    'run-in': based('body', leadIn),
  },
});
const found = (blocks: Block[], styles = stylesheet) =>
  findHints(blocks, styles).map((hint) => [hint.kind, hint.first, hint.conversion]);

describe('the hint of a list with bold lead-ins', () => {
  it('offers the first style with a lead-in, once, and names the others', () => {
    const hints = findHints([list([pumps, pumps, plain])], stylesheet);
    expect(hints).toMatchObject([
      {
        kind: 'lead-in',
        first: 0,
        last: 0,
        label: 'Use the style "Terms"',
        conversion: { type: 'style', style: 'list-terms' },
      },
    ]);
    expect(hints[0]?.why).toContain('Other styles that do: "list-parts".');
  });

  it('takes a colon in or after the bold, and a line in bold with its text below', () => {
    const items = [
      [paragraph([text('Pumps:', 'strong'), text(' two')])],
      [paragraph([text('Pumps', 'strong'), text(': two')])],
      [paragraph([text('Pumps', 'strong')]), paragraph([text('Two.')])],
    ];
    expect(found([list(items)])).toHaveLength(1);
  });

  it('offers nothing when half of the items or fewer have one, or the bold is a stress', () => {
    const stress = [paragraph([text('Never', 'strong'), text(' open the valve.')])];
    expect(found([list([pumps, plain])])).toEqual([]);
    expect(found([list([pumps])])).toEqual([]);
    expect(found([list([stress, stress])])).toEqual([]);
  });

  it('offers nothing for a list with a style, or without a style for it in the stylesheet', () => {
    expect(found([list([pumps, pumps], { style: n('list-bulleted') })])).toEqual([]);
    expect(found([list([pumps, pumps])], sheet({ paragraph: BASE }))).toEqual([]);
    // The only style of the stylesheet is for paragraphs.
    const other = sheet({ paragraph: { ...BASE, 'run-in': based('body', leadIn) } });
    expect(found([list([pumps, pumps])], other)).toEqual([]);
  });

  it('leaves out a style that does not take the other marks of the list', () => {
    const strict = sheet({
      paragraph: {
        ...BASE,
        'list-terms': based('list-bulleted', {
          variants: { strong: null, 'lead-in': { bold: true } },
        }),
      },
    });
    const later = [paragraph([text('A.', 'strong'), text(' and '), text('b', 'strong')])];
    expect(found([list([pumps, pumps])], strict)).toHaveLength(1);
    expect(found([list([pumps, later])], strict)).toEqual([]);
  });
});

describe('the hint of a paragraph in bold above an indented one', () => {
  const bold = paragraph([text('Water damage', 'strong')]);

  it('offers a paragraph style with a lead-in, in place of a heading', () => {
    expect(found([bold, paragraph([], 'indented')])).toEqual([
      ['lead-in', 0, { type: 'style', style: 'run-in' }],
    ]);
  });

  it('leaves the hint of a heading where the text below is not indented', () => {
    expect(found([bold, paragraph([text('Text.')])]).map(([kind]) => kind)).toEqual([
      'bold-line-heading',
    ]);
  });
});
