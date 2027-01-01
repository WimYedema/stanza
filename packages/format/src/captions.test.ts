import { normalizeDocument, type Document } from '@stanza/core';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseDocument } from './parse.js';
import { serializeDocument } from './serialize.js';
import { parseStylesheet } from './stylesheet.js';

const FIGURE = '<!-- keimeno: #k7m2q9x4zb -->\n![The pump house](pump.png)';
const CAPTION = '<!-- keimeno: .caption -->\nThe pump station after the [refit](#a1b2c3d4e5).';
const TABLE = '<!-- keimeno: #b2c3d4e5f6 -->\n| A | B |\n| --- | --- |\n| 1 | 2 |';

function parseBody(body: string) {
  return parseDocument(`---\nkeimeno-format: 2\n---\n\n${body}\n`);
}

function expectRoundTrip(document: Document): void {
  const text = serializeDocument(document);
  const parsed = parseDocument(text);
  expect(parsed.diagnostics, text).toEqual([]);
  expect(parsed.document, text).toEqual(normalizeDocument(document));
  expect(serializeDocument(parsed.document), text).toBe(text);
}

describe('a caption in the file (ADR 0102)', () => {
  it('is the paragraph of the style caption right after a figure', () => {
    const { document, diagnostics } = parseBody(`${FIGURE}\n\n${CAPTION}`);
    expect(diagnostics).toEqual([]);
    expect(document.blocks).toHaveLength(1);
    expect(document.blocks[0]).toMatchObject({
      type: 'figure',
      caption: [
        { text: 'The pump station after the ' },
        { text: 'refit', marks: [{ type: 'link', href: '#a1b2c3d4e5' }] },
        { text: '.' },
      ],
    });
  });

  it('belongs to a table the same way', () => {
    const { document } = parseBody(`${TABLE}\n\n<!-- keimeno: .caption -->\nMeasurements`);
    expect(document.blocks).toEqual([
      expect.objectContaining({
        type: 'table',
        caption: [{ type: 'text', text: 'Measurements', marks: [] }],
      }),
    ]);
  });

  it('is a paragraph when it follows something else, or a block that has a caption', () => {
    const { document } = parseBody(`Text.\n\n${CAPTION}\n\n${FIGURE}\n\n${CAPTION}\n\n${CAPTION}`);
    expect(document.blocks.map((b) => b.type)).toEqual([
      'paragraph',
      'paragraph',
      'figure',
      'paragraph',
    ]);
  });

  it('has no ID of its own: one is reported, and left out', () => {
    const { document, diagnostics } = parseBody(
      `${FIGURE}\n\n<!-- keimeno: #c3d4e5f6g7 .caption -->\nText`,
    );
    expect(diagnostics.map((d) => d.code)).toEqual(['caption-id-unsupported']);
    expect(document.blocks).toHaveLength(1);
  });

  it('is written after its block and reads back the same', () => {
    const { document } = parseBody(`${FIGURE}\n\n${CAPTION}\n\n${TABLE}\n\n${CAPTION}`);
    const text = serializeDocument(document);
    expect(text).toContain(`${FIGURE}\n\n${CAPTION}\n\n${TABLE}\n\n${CAPTION}\n`);
    expectRoundTrip(document);
  });
});

describe('the numbering of captions in the stylesheet', () => {
  const base = readFileSync(
    new URL('../../../fixtures/example-project/styles/default.yaml', import.meta.url),
    'utf8',
  );

  it('is left to the defaults when the stylesheet says nothing', () => {
    expect(parseStylesheet(base).stylesheet.captions).toBeUndefined();
  });

  it('reads the label, the separator and the position of each kind', () => {
    const parsed = parseStylesheet(
      `${base}\ncaptions:\n  figure:\n    label: 'Afbeelding'\n    separator: ': '\n  table:\n    position: below\n`,
    );
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.stylesheet.captions).toEqual({
      figure: { label: 'Afbeelding', separator: ': ', position: 'below' },
      table: { label: 'Table', separator: '. ', position: 'below' },
    });
  });

  it('reports a position that is not one, and a key that is not known', () => {
    const parsed = parseStylesheet(
      `${base}\ncaptions:\n  figure:\n    position: left\n  chart: {}\n`,
    );
    expect(parsed.diagnostics.map((d) => [d.code, d.path])).toEqual([
      ['unknown-property', 'captions.chart'],
      ['invalid-value', 'captions.figure.position'],
    ]);
  });

  it('reads the case of the label in a reference, and reports one that is not known (ADR 0136)', () => {
    expect(parseStylesheet(base).stylesheet.referenceCase).toBeUndefined();
    const label = parseStylesheet(`${base}\ncaptions:\n  reference-case: label\n`);
    expect(label.diagnostics).toEqual([]);
    expect(label.stylesheet.referenceCase).toBe('label');
    const wrong = parseStylesheet(`${base}\ncaptions:\n  reference-case: upper\n`);
    expect(wrong.diagnostics.map((d) => [d.code, d.path])).toEqual([
      ['invalid-value', 'captions.reference-case'],
    ]);
  });
});

describe('the words for numbered headings in the stylesheet (ADR 0133)', () => {
  const base = readFileSync(
    new URL('../../../fixtures/example-project/styles/default.yaml', import.meta.url),
    'utf8',
  );

  it('is left to the defaults when the stylesheet says nothing', () => {
    expect(parseStylesheet(base).stylesheet.headings).toBeUndefined();
  });

  it('reads the words, with the default for one left out', () => {
    const parsed = parseStylesheet(`${base}\nheadings:\n  chapter: Hoofdstuk\n`);
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.stylesheet.headings).toEqual({ chapter: 'Hoofdstuk', section: 'Section' });
  });

  it('reports an empty word and a key that is not known', () => {
    const parsed = parseStylesheet(`${base}\nheadings:\n  section: ''\n  appendix: Annex\n`);
    expect(parsed.diagnostics.map((d) => [d.code, d.path])).toEqual([
      ['unknown-property', 'headings.appendix'],
      ['invalid-value', 'headings.section'],
    ]);
  });
});
