import { describe, expect, it } from 'vitest';
import type { Block, HeadingLevel, Mark } from './document.js';
import { BOLD_LINE_MAX, LARGER_LINE_MAX, findHints } from './hints.js';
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

describe('findHints: a pasted line in a larger size becomes a heading (ADR 0187)', () => {
  const at = (level?: 1 | 2) => () => (level === undefined ? {} : { level });
  const find = (blocks: Block[], larger: Parameters<typeof findHints>[4]) =>
    findHints(blocks, stylesheet, undefined, undefined, larger);

  it('offers the level of its size, also for a long line that is not bold', () => {
    const [hint] = find([heading(1), plain('A title '.repeat(15).trim())], (index) =>
      index === 1 ? { level: 1 } : undefined,
    );
    expect(hint).toMatchObject({
      kind: 'larger-line-heading',
      first: 1,
      conversion: { type: 'heading', level: 1 },
    });
    expect(hint?.why).toMatch(/^A line larger than the text around it reads as a title/);
  });

  it('is offered in place of the hint for a bold line, one below the heading above with no level', () => {
    const hints = find([heading(1), bold('Title')], (index) => (index === 1 ? {} : undefined));
    expect(hints.map((hint) => [hint.kind, hint.conversion])).toEqual([
      ['larger-line-heading', { type: 'heading', level: 2 }],
    ]);
  });

  it('offers nothing for a larger sentence, a very long line or a paragraph with a style', () => {
    expect(find([plain('A first paragraph in larger letters.')], at(1))).toEqual([]);
    expect(find([plain('x'.repeat(LARGER_LINE_MAX + 1))], at(1))).toEqual([]);
    expect(find([{ ...bold('Warning'), style: n('note') }], at(1))).toEqual([]);
  });
});

describe('findHints: a table that reads as data (ADR 0145)', () => {
  const cell = { blocks: [] };
  const table = (rows: number, extra: object = {}): Block => ({
    type: 'table',
    header: [cell, cell, cell],
    rows: Array.from({ length: rows }, () => [cell, cell, cell]),
    ...extra,
  });

  it('offers Set column types on a table with a header row and three rows or more', () => {
    expect(findHints([table(3)], stylesheet)).toEqual([
      expect.objectContaining({
        kind: 'table-data',
        label: 'Set column types…',
        conversion: { type: 'open', action: 'set-column-types' },
      }),
    ]);
  });

  it('offers nothing for a table with fewer rows, two columns, no header row, a type or a form', () => {
    expect(findHints([table(2)], stylesheet)).toEqual([]);
    const pairs = {
      type: 'table',
      header: [cell, cell],
      rows: [
        [cell, cell],
        [cell, cell],
        [cell, cell],
      ],
    };
    expect(findHints([pairs as Block], stylesheet)).toEqual([]);
    expect(findHints([{ ...table(3), header: [] } as Block], stylesheet)).toEqual([]);
    expect(findHints([table(3, { recordType: 'risk' })], stylesheet)).toEqual([]);
    expect(findHints([table(3, { form: 'risk' })], stylesheet)).toEqual([]);
  });
});
