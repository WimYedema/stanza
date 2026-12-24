import { describe, expect, it } from 'vitest';
import type { Block, HeadingLevel, Mark } from './document.js';
import { findHints } from './hints.js';
import { n, plainStyle, sheet } from './stylesheet.testing.js';

/** Typed section numbers, lists and captions (B-333, B-351, B-347). */

const heading = (level: HeadingLevel, text: string): Block => ({
  type: 'heading',
  level,
  content: [{ type: 'text', text, marks: [] }],
});
const para = (text: string, marks: readonly Mark[] = []): Block => ({
  type: 'paragraph',
  content: [{ type: 'text', text, marks }],
});
const figure: Block = { type: 'figure', src: 'a.png', alt: 'A' };
const table: Block = { type: 'table', header: [], rows: [] };

/** Level 1 is numbered, level 2 is not. */
const stylesheet = sheet({
  paragraph: {
    'heading-1': { ...plainStyle, paragraph: { numbered: true } },
    'heading-2': { ...plainStyle, basedOn: n('heading-1'), paragraph: { numbered: false } },
  },
});
const conversions = (...blocks: Block[]) =>
  findHints(blocks, stylesheet).map((hint) => [hint.kind, hint.first, hint.last, hint.conversion]);

describe('a typed section number (B-333)', () => {
  const removed = (text: string, level: HeadingLevel = 1): number => {
    const [hint] = findHints([heading(level, text)], stylesheet);
    return hint?.conversion.type === 'remove-start' ? hint.conversion.length : 0;
  };

  it('is taken away with the space after it, where the level is numbered', () => {
    expect(removed('2.3 Pumps')).toBe(4);
    expect(removed('2.3.1.  Pumps')).toBe(8);
    expect(removed('2) Pumps')).toBe(3);
    expect(removed('2.3 Pumps', 2)).toBe(0);
  });

  it('is not a number that belongs to the title', () => {
    expect(removed('3 ways to start')).toBe(0);
    expect(removed('2026 in review')).toBe(0);
    expect(removed('2.3')).toBe(0);
    // The heading is number 1, so a bare 1 is that number.
    expect(removed('1 Introduction')).toBe(2);
  });

  it('is not the key of a record', () => {
    expect(findHints([heading(1, '1.2 Pumps')], stylesheet, undefined, () => true)).toEqual([]);
  });
});

describe('typed list markers (B-351)', () => {
  it('make one list of a run, nested by its indents', () => {
    expect(conversions(para('Buy:'), para('•\tPipes'), para('  - long'), para('• Pumps'))).toEqual([
      [
        'typed-list',
        1,
        3,
        {
          type: 'list',
          items: [
            { depth: 0, kind: 'bulleted', marker: 2 },
            { depth: 1, kind: 'bulleted', marker: 4 },
            { depth: 0, kind: 'bulleted', marker: 2 },
          ],
        },
      ],
    ]);
  });

  it('make a numbered list when the numbers count from 1', () => {
    expect(conversions(para('1. Drain'), para('2. Clean'), para('3) Fill'))).toHaveLength(1);
    expect(conversions(para('3. Drain'), para('4. Clean'))).toEqual([]);
    expect(conversions(para('1. Drain'), para('5. Clean'))).toEqual([]);
  });

  it('end the list where the kind of marker changes', () => {
    expect(
      conversions(para('- a'), para('- b'), para('1. c'), para('2. d')).map((each) =>
        each.slice(1, 3),
      ),
    ).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  it('are no list on one paragraph, in a named style, or without a space', () => {
    expect(conversions(para('- alone'), para('Text.'))).toEqual([]);
    expect(conversions(para('-a'), para('-b'))).toEqual([]);
    expect(
      conversions({ ...para('- a'), style: n('quote') }, { ...para('- b'), style: n('quote') }),
    ).toEqual([]);
  });
});

describe('a typed caption (B-347)', () => {
  it('belongs to the figure or table beside it', () => {
    expect(conversions(figure, para('Figure 3: The pump house'))).toEqual([
      ['typed-caption', 1, 1, { type: 'caption', of: 'before', prefix: 10 }],
    ]);
    expect(conversions(para('Table 2. Costs'), table)).toEqual([
      ['typed-caption', 0, 0, { type: 'caption', of: 'after', prefix: 9 }],
    ]);
    expect(conversions(figure, para('Fig. 3 – The pump house'))).toHaveLength(1);
  });

  it('goes to the block it would be drawn at, between two', () => {
    expect(conversions(table, para('Table 2: Costs'), table)[0]?.[3]).toMatchObject({
      of: 'after',
    });
    expect(conversions(figure, para('Figure 2: Pump'), figure)[0]?.[3]).toMatchObject({
      of: 'before',
    });
  });

  it('is not a sentence, a caption of another kind, or for a block that has one', () => {
    expect(conversions(figure, para('Figure 3 shows the pump house.'))).toEqual([]);
    expect(conversions(table, para('Figure 3: The pump house'))).toEqual([]);
    expect(conversions({ ...figure, caption: [] }, para('Figure 3: The pump house'))).toEqual([]);
  });

  it('is not offered as a heading too when it is bold', () => {
    expect(
      conversions(figure, para('Figure 3: Pump', [{ type: 'strong' }])).map(([kind]) => kind),
    ).toEqual(['typed-caption']);
  });
});
