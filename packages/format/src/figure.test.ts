import { normalizeDocument, type Document, type Figure, type NodeId } from '@stanza/core';
import { describe, expect, it } from 'vitest';
import { parseDocument } from './parse.js';
import { serializeDocument } from './serialize.js';

const ID = 'k7m2q9x4zb' as NodeId;

const documentOf = (...blocks: Document['blocks']): Document => ({ meta: { fields: {} }, blocks });

const figure = (extra: Partial<Figure> = {}): Figure => ({
  type: 'figure',
  id: ID,
  src: '../assets/pump-station.png',
  alt: 'Three tanks beside the pump house, seen from the road',
  ...extra,
});

function parseBody(body: string, version = 2) {
  return parseDocument(`---\nkeimeno-format: ${String(version)}\n---\n\n${body}\n`);
}

function expectRoundTrip(document: Document): void {
  const text = serializeDocument(document);
  const parsed = parseDocument(text);
  expect(parsed.diagnostics, text).toEqual([]);
  expect(parsed.document, text).toEqual(normalizeDocument(document));
  expect(serializeDocument(parsed.document), text).toBe(text);
}

describe('a figure in the file (ADR 0102)', () => {
  it('is an image alone in a paragraph, with its annotation before it', () => {
    const { document, diagnostics } = parseBody(
      '<!-- keimeno: #k7m2q9x4zb size="half" -->\n![Three tanks](../assets/pump.png)',
    );
    expect(diagnostics).toEqual([]);
    expect(document.blocks).toEqual([
      { type: 'figure', id: ID, src: '../assets/pump.png', alt: 'Three tanks', size: 'half' },
    ]);
  });

  it('reads a decorative figure, and the size full as the default', () => {
    const { document, diagnostics } = parseBody(
      '<!-- keimeno: #k7m2q9x4zb size="full" decorative="true" -->\n![](rule.png)',
    );
    expect(diagnostics).toEqual([]);
    expect(document.blocks).toEqual([
      { type: 'figure', id: ID, src: 'rule.png', alt: '', decorative: true },
    ]);
  });

  it('has its alt text as plain text', () => {
    const { document } = parseBody('![A *big* `pump` [house]](p.png)');
    expect(document.blocks[0]).toMatchObject({ type: 'figure', alt: 'A big pump [house]' });
  });

  it('is written in document format 2, with the annotation and the image', () => {
    const text = serializeDocument(documentOf(figure({ size: 'half' })));
    expect(text).toBe(
      [
        '---',
        'keimeno-format: 2',
        '---',
        '',
        '<!-- keimeno: #k7m2q9x4zb size="half" -->',
        '![Three tanks beside the pump house, seen from the road](../assets/pump-station.png)',
        '',
      ].join('\n'),
    );
  });

  it('leaves a document without figures in format 1', () => {
    const text = serializeDocument(documentOf({ type: 'paragraph', content: [] }));
    expect(text.startsWith('---\nkeimeno-format: 1\n')).toBe(true);
  });

  it('survives a round trip, with a path that needs escapes', () => {
    expectRoundTrip(documentOf(figure()));
    expectRoundTrip(documentOf(figure({ alt: '', decorative: true, size: 'half' })));
    const { document } = parseBody('![Pump](<../assets/pump house (1).png>)');
    expect(document.blocks[0]).toMatchObject({ src: '../assets/pump%20house%20(1).png' });
    expectRoundTrip(document);
    expectRoundTrip(documentOf(figure({ src: '../assets/a%2Cb%23c%3F%20caf%C3%A9.png' })));
  });

  it('keeps alt text with characters that Markdown reads', () => {
    for (const alt of ['a*b*', '[x]', 'a_b_', '`c`', 'a\\b', '<b>', '&amp;', 'x](y)', '!', '#1']) {
      expectRoundTrip(documentOf(figure({ alt })));
    }
  });

  it('is a paragraph when the image is not alone in it', () => {
    const { document, diagnostics } = parseBody('See ![pump](p.png) here');
    expect(document.blocks[0]?.type).toBe('paragraph');
    expect(diagnostics.map((d) => d.code)).toEqual(['image-unsupported']);
  });

  it('is only at the top level: in a list the alt text is kept, with a warning', () => {
    const { document, diagnostics } = parseBody('- ![pump](p.png)');
    expect(diagnostics.map((d) => d.code)).toEqual(['figure-not-top-level']);
    expect(document.blocks[0]).toMatchObject({
      type: 'list',
      items: [{ blocks: [{ type: 'paragraph', content: [{ text: 'pump' }] }] }],
    });
  });

  it('reports an image title, a size on another block and a size that is not one', () => {
    expect(parseBody('![a](p.png "title")').diagnostics.map((d) => d.code)).toEqual([
      'image-title-unsupported',
    ]);
    expect(parseBody('<!-- keimeno: size="half" -->\nText').diagnostics.map((d) => d.code)).toEqual(
      ['annotation-not-figure'],
    );
    expect(
      parseBody('<!-- keimeno: size="big" decorative="yes" -->\n![a](p.png)').diagnostics.map(
        (d) => d.code,
      ),
    ).toEqual(['annotation-invalid-size', 'annotation-invalid-decorative']);
    expect(
      parseBody('<!-- keimeno: #k7m2q9x4zb widths="30 70" -->\n![a](p.png)').diagnostics.map(
        (d) => d.code,
      ),
    ).toEqual(['widths-not-table']);
  });
});
