import { describe, expect, it } from 'vitest';
import { markGaps, markState, stylesTakingMarks } from './mark-states.js';
import { markAllowed } from './style-resolution.js';
import type { StyleName } from './style-name.js';
import { plainStyle, sheet } from './stylesheet.testing.js';
import { RESERVED_PARAGRAPH_STYLES, type ParagraphStyle } from './stylesheet.js';

const n = (value: string): StyleName => value as StyleName;
const style = (variants: ParagraphStyle['variants'], basedOn?: string): ParagraphStyle => ({
  ...plainStyle,
  variants,
  ...(basedOn === undefined ? {} : { basedOn: n(basedOn) }),
});

const stylesheet = sheet({
  paragraph: {
    body: style({ strong: { bold: true }, emphasis: { italic: true } }),
    caption: style({ strong: null }, 'body'),
    note: style({}, 'caption'),
    'warm-note': style({ strong: { bold: true } }, 'note'),
    'code-like': style({}, 'code'),
  },
});

describe('markState', () => {
  it('says that a mark is declared, and in which style', () => {
    expect(markState(stylesheet, n('body'), 'strong')).toEqual({ state: 'declared', from: 'body' });
    expect(markState(stylesheet, n('note'), 'emphasis')).toEqual({
      state: 'declared',
      from: 'body',
    });
  });

  it('says that a mark is left off on purpose, here or in a base', () => {
    expect(markState(stylesheet, n('caption'), 'strong')).toEqual({
      state: 'left-off',
      from: 'caption',
    });
    expect(markState(stylesheet, n('note'), 'strong')).toEqual({
      state: 'left-off',
      from: 'caption',
    });
  });

  it('takes the nearest style that mentions the mark, as resolution does', () => {
    expect(markState(stylesheet, n('warm-note'), 'strong')).toEqual({
      state: 'declared',
      from: 'warm-note',
    });
    expect(markAllowed(stylesheet, n('warm-note'), 'strong')).toBe(true);
  });

  it('says that no style of the chain mentions a mark, and where the chain starts', () => {
    expect(markState(stylesheet, n('note'), 'code')).toEqual({
      state: 'undeclared',
      start: 'body',
    });
    expect(markState(stylesheet, n('missing'), 'code')).toEqual({
      state: 'undeclared',
      start: 'missing',
    });
  });
});

describe('stylesTakingMarks', () => {
  it('leaves out code, figure and the styles based on them', () => {
    const names = stylesTakingMarks(
      sheet({ paragraph: { figure: plainStyle, 'code-like': style({}, 'code') } }),
    );
    expect(names).not.toContain('code');
    expect(names).not.toContain('figure');
    expect(names).not.toContain('code-like');
    expect(names).toContain('body');
  });
});

describe('markGaps', () => {
  it('lists each undeclared mark of each style, with where its gap starts', () => {
    const gaps = markGaps(stylesheet);
    expect(gaps.filter((gap) => gap.style === 'note')).toEqual([
      { style: 'note', mark: 'code', start: 'body' },
      { style: 'note', mark: 'link', start: 'body' },
    ]);
    expect(gaps.some((gap) => gap.style === 'code-like')).toBe(false);
    // A style that is not based on body has every mark as a gap.
    expect(RESERVED_PARAGRAPH_STYLES).toContain('heading-1');
    expect(gaps.filter((gap) => gap.style === 'heading-1')).toHaveLength(4);
  });
});
