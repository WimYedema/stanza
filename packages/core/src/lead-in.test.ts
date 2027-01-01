import { describe, expect, it } from 'vitest';
import type { Block, Inline } from './document.js';
import { validateDocument } from './document-validation.js';
import { hasLeadIn, leadInRuns } from './lead-in.js';
import type { StyleName } from './style-name.js';
import { resolveTextProps } from './style-resolution.js';
import { plainStyle, sheet } from './stylesheet.testing.js';

const n = (value: string): StyleName => value as StyleName;
const strong = (text: string): Inline => ({ type: 'text', text, marks: [{ type: 'strong' }] });
const plain = (text: string): Inline => ({ type: 'text', text, marks: [] });

const stylesheet = sheet({
  paragraph: {
    body: plainStyle,
    terms: { ...plainStyle, variants: { 'lead-in': { bold: true } } },
    warm: { ...plainStyle, basedOn: n('terms'), variants: { strong: { italic: true } } },
    off: { ...plainStyle, basedOn: n('terms'), variants: { 'lead-in': null } },
  },
});

describe('a lead-in (ADR 0189)', () => {
  it('is in the styles that declare it and in those based on them', () => {
    expect(['body', 'terms', 'warm', 'off'].map((name) => hasLeadIn(stylesheet, n(name)))).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  it('is the strong text up to the first that is not', () => {
    expect(leadInRuns([strong('A'), strong('b'), plain(' c '), strong('d')])).toBe(2);
    expect(leadInRuns([strong('A')])).toBe(1);
    expect(leadInRuns([plain('A'), strong('b')])).toBe(0);
  });

  it('takes the look of the variant in place of that of strong', () => {
    const marks = strong('').marks;
    expect(resolveTextProps(stylesheet, n('warm'), marks, {}, true)).toEqual({ bold: true });
    expect(resolveTextProps(stylesheet, n('warm'), marks)).toEqual({ italic: true });
  });

  const messages = (block: Block): string[] =>
    validateDocument({ meta: { fields: {} }, blocks: [block] }, stylesheet)
      .filter((each) => each.code === 'mark-not-allowed')
      .map((each) => `${String(each.path)}: ${each.message}`);
  const list = (style: string): Block => ({
    type: 'list',
    kind: 'bulleted',
    style: n(style),
    items: [
      {
        blocks: [
          { type: 'paragraph', content: [strong('A'), plain(' b')] },
          { type: 'paragraph', content: [strong('Further')] },
        ],
      },
    ],
  });

  it('allows bold at the start only, in a style without strong', () => {
    const only = '"strong" is offered only at the start of a block by the style "terms".';
    expect(
      messages({ type: 'paragraph', style: n('terms'), content: [strong('A'), plain(' b')] }),
    ).toEqual([]);
    expect(
      messages({ type: 'paragraph', style: n('terms'), content: [plain('b '), strong('A')] }),
    ).toEqual([`blocks[0].content: ${only}`]);
    // In an item only the first paragraph has one.
    expect(messages(list('terms'))).toEqual([`blocks[0].items[0].blocks[1].content: ${only}`]);
    expect(messages(list('warm'))).toEqual([]);
  });
});
