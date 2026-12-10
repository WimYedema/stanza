import { describe, expect, it } from 'vitest';
import type { Block, HeadingLevel, Mark } from './document.js';
import { BOLD_LINE_MAX, findHints } from './hints.js';
import { n, plainStyle, sheet } from './stylesheet.testing.js';
import type { ParagraphStyle } from './stylesheet.js';

const strong: Mark = { type: 'strong' };
const heading = (level: HeadingLevel): Block => ({
  type: 'heading',
  level,
  content: [{ type: 'text', text: 'H', marks: [] }],
});
const bold = (text: string): Block => ({
  type: 'paragraph',
  content: [{ type: 'text', text, marks: [strong] }],
});
const plain = (text: string): Block => ({
  type: 'paragraph',
  content: [{ type: 'text', text, marks: [] }],
});

const numbered = (value: boolean): ParagraphStyle => ({
  ...plainStyle,
  paragraph: { numbered: value },
});
/** Levels 1 and 2 are numbered, level 3 is not. */
const stylesheet = sheet({
  paragraph: {
    'heading-1': numbered(true),
    'heading-2': { ...plainStyle, basedOn: n('heading-1') },
    'heading-3': { ...plainStyle, basedOn: n('heading-2'), paragraph: { numbered: false } },
  },
});

describe('findHints: a bold line becomes a heading (item 331)', () => {
  it('offers a heading one level below the heading above, with the number it would get', () => {
    const blocks = [heading(1), plain('Text.'), heading(1), bold('Water damage')];
    expect(findHints(blocks, stylesheet)).toEqual([
      expect.objectContaining({
        kind: 'bold-line-heading',
        first: 3,
        last: 3,
        label: 'Make heading 2.1',
        conversion: { type: 'heading', level: 2 },
      }),
    ]);
  });

  it('offers level 1 when there is no heading above', () => {
    const [hint] = findHints([bold('Summary')], stylesheet);
    expect(hint?.conversion).toEqual({ type: 'heading', level: 1 });
    expect(hint?.label).toBe('Make heading 1');
  });

  it('names the level when the level is not numbered', () => {
    const [hint] = findHints([heading(1), heading(2), bold('Detail')], stylesheet);
    expect(hint?.label).toBe('Make heading (level 3)');
  });

  it('goes no deeper than level 6', () => {
    const [hint] = findHints([heading(6), bold('Deep')], stylesheet);
    expect(hint?.conversion).toEqual({ type: 'heading', level: 6 });
  });

  it('offers nothing for a bold start of a longer paragraph', () => {
    const lead: Block = {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Note:', marks: [strong] },
        { type: 'text', text: ' the roof leaks.', marks: [] },
      ],
    };
    expect(findHints([lead], stylesheet)).toEqual([]);
  });

  it('offers nothing for a sentence, a long line, a styled paragraph or plain text', () => {
    const styled: Block = { ...bold('Warning'), style: n('note') };
    const blocks = [
      bold('The roof leaks.'),
      bold('x'.repeat(BOLD_LINE_MAX + 1)),
      styled,
      plain('Water damage'),
      { type: 'paragraph', content: [] } satisfies Block,
    ];
    expect(findHints(blocks, stylesheet)).toEqual([]);
  });

  it('looks only at the blocks it is asked about', () => {
    const blocks = [bold('One'), bold('Two')];
    expect(findHints(blocks, stylesheet, (index) => index === 1).map((h) => h.first)).toEqual([1]);
  });
});
