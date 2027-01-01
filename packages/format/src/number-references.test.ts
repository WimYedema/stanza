import {
  normalizeDocument,
  suggestReferences,
  validateDocument,
  withBuiltInStyles,
  type Document,
} from '@stanza/core';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blockStartLines, parseDocument } from './parse.js';
import { serializeDocument } from './serialize.js';
import { parseStylesheet } from './stylesheet.js';

const stylesheet = withBuiltInStyles(
  parseStylesheet(
    readFileSync(
      new URL('../../../fixtures/example-project/styles/default.yaml', import.meta.url),
      'utf8',
    ),
  ).stylesheet,
);

const FIGURE =
  '<!-- keimeno: #k7m2q9x4zb -->\n![A pump](pump.png)\n\n<!-- keimeno: .caption -->\nThe pump.';
const SOURCE = `---\nkeimeno-format: 2\n---\n\n${FIGURE}\n\nThe intake is shown in ![figure](keimeno:number:k7m2q9x4zb).\n`;

function parse(source: string) {
  const parsed = parseDocument(source);
  expect(parsed.diagnostics).toEqual([]);
  return parsed.document;
}

const codes = (document: Document, projectIds?: ReadonlySet<string>): string[] =>
  validateDocument(document, stylesheet, projectIds === undefined ? {} : { projectIds }).map(
    (d) => d.code,
  );

describe('a reference with computed text (ADR 0102)', () => {
  it('is an atom with its target and label, between the text around it', () => {
    const document = parse(SOURCE);
    expect(document.blocks[1]).toEqual({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'The intake is shown in ', marks: [] },
        { type: 'number', target: 'k7m2q9x4zb', label: 'figure', marks: [] },
        { type: 'text', text: '.', marks: [] },
      ],
    });
    expect(codes(document)).toEqual([]);
  });

  it('is not a figure, even alone in a paragraph', () => {
    const document = parse(`---\nkeimeno-format: 2\n---\n\n![table](keimeno:number:k7m2q9x4zb)\n`);
    expect(document.blocks[0]?.type).toBe('paragraph');
  });

  it('is written as it was read, with its marks, in document format 2', () => {
    const text = `---\nkeimeno-format: 2\n---\n\n${FIGURE}\n\nSee **![figure](keimeno:number:k7m2q9x4zb) and more**.\n`;
    const document = parse(text);
    expect(serializeDocument(document)).toBe(text);
    const plain: Document = {
      meta: { fields: {} },
      blocks: [
        {
          type: 'paragraph',
          content: [{ type: 'number', target: 'k7m2q9x4zb' as never, label: 'figure', marks: [] }],
        },
      ],
    };
    expect(serializeDocument(plain)).toContain('keimeno-format: 2');
    expect(parse(serializeDocument(plain))).toEqual(normalizeDocument(plain));
  });

  it('keeps the bracket text of a value Stanza does not compute yet, and says so', () => {
    const parsed = parseDocument('---\nkeimeno-format: 2\n---\n\nBy ![page](keimeno:page).\n');
    expect(parsed.diagnostics.map((d) => d.code)).toEqual(['computed-value-unsupported']);
    expect(parsed.document.blocks[0]).toMatchObject({ content: [{ text: 'By page.' }] });
  });

  it('needs a target with a number, in the same document', () => {
    const uncaptioned = parse(
      '---\nkeimeno-format: 2\n---\n\n<!-- keimeno: #k7m2q9x4zb -->\n![A pump](pump.png)\n\nSee ![figure](keimeno:number:k7m2q9x4zb).\n',
    );
    expect(codes(uncaptioned)).toEqual(['number-reference-no-number']);
    const gone = parse(
      '---\nkeimeno-format: 2\n---\n\nSee ![figure](keimeno:number:a1b2c3d4e5).\n',
    );
    expect(codes(gone)).toEqual(['broken-reference']);
    expect(codes(gone, new Set(['a1b2c3d4e5']))).toEqual(['number-reference-other-document']);
  });

  it('may point at a numbered heading, and not at one whose style does not number it (ADR 0133)', () => {
    const text = `---\nkeimeno-format: 2\n---\n\n<!-- keimeno: #a1b2c3d4e5 -->\n# Plant\n\nSee section ![number](keimeno:number:a1b2c3d4e5).\n`;
    const document = parse(text);
    expect(codes(document)).toEqual([]);
    expect(serializeDocument(document)).toBe(text);
    const sheet = new Map(stylesheet.paragraphStyles);
    const heading = sheet.get('heading-1' as never);
    if (heading === undefined) throw new Error('The fixture has heading-1.');
    sheet.set('heading-1' as never, {
      ...heading,
      paragraph: { ...heading.paragraph, numbered: false },
    });
    const unnumbered = validateDocument(document, { ...stylesheet, paragraphStyles: sheet });
    expect(unnumbered.map((d) => d.code)).toEqual(['number-reference-no-number']);
    expect(unnumbered[0]?.message).toMatch(/a heading whose style does not number it/);
  });

  it('takes no link or code mark, being a link of its own', () => {
    const linked = parse(
      `---\nkeimeno-format: 2\n---\n\n${FIGURE}\n\n[See ![figure](keimeno:number:k7m2q9x4zb)](https://example.com).\n`,
    );
    expect(codes(linked)).toContain('number-reference-mark');
  });

  it('is offered for the numbered figures and tables, with the headings', () => {
    const document = parse(
      `---\nkeimeno-format: 2\n---\n\n<!-- keimeno: #a1b2c3d4e5 -->\n# Plant\n\n${FIGURE}\n`,
    );
    expect(suggestReferences(document, '', stylesheet)).toEqual([
      // The stylesheet numbers its headings, so the heading has its number too (item 326).
      { id: 'a1b2c3d4e5', kind: 'heading', level: 1, text: 'Plant', number: '1' },
      {
        id: 'k7m2q9x4zb',
        kind: 'figure',
        level: 2,
        text: 'Figure 1: The pump.',
        number: 'Figure 1',
      },
    ]);
    expect(suggestReferences(document, 'pump', stylesheet).map((s) => s.id)).toEqual([
      'k7m2q9x4zb',
    ]);
  });
});

describe('a heading with a reference with computed text', () => {
  it('is offered with the number that the page shows, and found by it (B-250)', () => {
    const document = parse(
      `---\nkeimeno-format: 2\n---\n\n<!-- keimeno: #a1b2c3d4e5 -->\n# Parts of ![figure](keimeno:number:k7m2q9x4zb)\n\n${FIGURE}\n\n<!-- keimeno: #b1b2c3d4e5 -->\n# After ![number](keimeno:number:a1b2c3d4e5)\n`,
    );
    const offered = suggestReferences(document, '', stylesheet);
    expect(offered.map((each) => each.text)).toEqual([
      'Parts of figure 1',
      'Figure 1: The pump.',
      'After 1',
    ]);
    const found = suggestReferences(document, 'parts of figure 1', stylesheet);
    expect(found[0]).toMatchObject({ id: 'a1b2c3d4e5', match: 'title' });
  });
});

describe('the lines of the blocks', () => {
  it('count a figure or table and its caption as one block, as the document does', () => {
    expect(blockStartLines(SOURCE)).toEqual([5, 11]);
    const table = `---\nkeimeno-format: 2\n---\n\n| A |\n| --- |\n| 1 |\n\n<!-- keimeno: .caption -->\nT\n\nAfter.\n`;
    expect(blockStartLines(table)).toEqual([5, 12]);
    expect(parse(table).blocks).toHaveLength(2);
  });
});
