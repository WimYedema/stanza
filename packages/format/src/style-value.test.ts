import {
  BUILT_IN_CAPTION_STYLE,
  BUILT_IN_FIGURE_STYLE,
  BUILT_IN_TABLE_OF_FIGURES_STYLE,
  type ParagraphStyle,
} from '@stanza/core';
import { describe, expect, it } from 'vitest';
import { setProperty } from './edit-stylesheet.js';
import { paragraphStyleValue, stylesheetChangeCount } from './style-value.js';
import { parseStylesheet } from './stylesheet.js';

const RESERVED = [
  'body',
  'heading-1',
  'heading-2',
  'heading-3',
  'heading-4',
  'heading-5',
  'heading-6',
  'code',
  'list-bulleted',
  'list-numbered',
]
  .map((style) => `  ${style}: {}\n`)
  .join('');

const SHEET = `keimeno-format: 1\ntokens:\n  colors:\n    ink: '#1F2328'\n  fonts:\n    serif: ['Georgia']\nparagraph-styles:\n${RESERVED}table-styles:\n  table: {}\n`;

/** The style as the stylesheet reads it after it was written with its value. */
function roundTrip(name: string, style: ParagraphStyle): ParagraphStyle | undefined {
  const result = setProperty(SHEET, ['paragraph-styles', name], paragraphStyleValue(style));
  if (!result.ok) throw new Error(result.message);
  const parsed = parseStylesheet(result.text);
  expect(parsed.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  return parsed.stylesheet.paragraphStyles.get(name as never);
}

describe('paragraphStyleValue', () => {
  it.each([
    ['caption', BUILT_IN_CAPTION_STYLE],
    ['figure', BUILT_IN_FIGURE_STYLE],
    ['table-of-figures', BUILT_IN_TABLE_OF_FIGURES_STYLE],
  ])('writes the built-in %s so that it reads back the same', (name, style) => {
    expect(roundTrip(name, style)).toEqual(style);
  });

  it('writes tokens, families, line spacing and variants as the file has them', () => {
    const style: ParagraphStyle = {
      basedOn: 'body' as never,
      label: 'Note',
      text: { font: { kind: 'token', name: 'serif' }, color: { kind: 'token', name: 'ink' } },
      paragraph: { lineSpacing: { rule: 'exactly', pt: 14 }, keepWithNext: true },
      variants: { strong: { bold: true }, code: null },
    };
    expect(paragraphStyleValue(style)).toEqual({
      'based-on': 'body',
      label: 'Note',
      font: 'serif',
      color: 'ink',
      'line-spacing': { exactly: 14 },
      'keep-with-next': true,
      variants: { strong: { bold: true }, code: false },
    });
    expect(roundTrip('note', style)).toEqual(style);
  });
});

describe('stylesheetChangeCount', () => {
  const base = `paragraph-styles:\n  body:\n    size: 11\n    italic: false\n  note:\n    based-on: body\ntokens:\n  colors:\n    ink: '#1F2328'\n`;

  it('is nothing for the same stylesheet, whatever its comments and layout', () => {
    expect(stylesheetChangeCount(base, base)).toBe(0);
    expect(
      stylesheetChangeCount(
        base,
        `# a comment\nparagraph-styles:\n  body: { size: 11, italic: false }\n  note: { based-on: body }\ntokens:\n  colors: { ink: '#1F2328' }\n`,
      ),
    ).toBe(0);
  });

  it('counts each property set, changed or taken off, and each token changed', () => {
    const changed = base
      .replace('size: 11', 'size: 12')
      .replace('    italic: false\n', '')
      .replace('based-on: body', 'based-on: body\n    bold: true')
      .replace("'#1F2328'", "'#000000'");
    expect(stylesheetChangeCount(base, changed)).toBe(4);
  });

  it('counts a style added or deleted once, whatever it holds', () => {
    const added = base.replace(
      'tokens:',
      'character-styles:\n  term:\n    italic: true\n    bold: true\ntokens:',
    );
    expect(stylesheetChangeCount(base, added)).toBe(1);
    expect(stylesheetChangeCount(base, base.replace('  note:\n    based-on: body\n', ''))).toBe(1);
  });

  it('counts each property of a new variant', () => {
    const declared = base.replace(
      'based-on: body',
      'based-on: body\n    variants:\n      strong: { bold: true, italic: true }',
    );
    expect(stylesheetChangeCount(base, declared)).toBe(2);
  });

  it('reads a file that is not YAML as empty', () => {
    expect(stylesheetChangeCount(': : :\n  -', base)).toBeGreaterThan(0);
  });
});
