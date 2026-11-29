import { describe, expect, it } from 'vitest';
import type { Document, NodeId } from '@stanza/core';
import { figureImageUrls, imageDataUrls } from './cover-images.js';

describe('imageDataUrls', () => {
  it('makes a data URL of each image, by path in order, with the type of its format', () => {
    const urls = imageDataUrls(
      new Map([
        [
          'b/mark.jpg',
          { format: 'jpeg' as const, widthPx: 1, heightPx: 1, bytes: new Uint8Array([255, 216]) },
        ],
        [
          'a/logo.png',
          { format: 'png' as const, widthPx: 1, heightPx: 1, bytes: new Uint8Array([137, 80]) },
        ],
      ]),
    );
    expect(Object.entries(urls)).toEqual([
      ['a/logo.png', 'data:image/png;base64,iVA='],
      ['b/mark.jpg', 'data:image/jpeg;base64,/9g='],
    ]);
  });

  it('is empty without images', () => {
    expect(imageDataUrls(new Map())).toEqual({});
  });
});

describe('figureImageUrls', () => {
  const png = { format: 'png' as const, widthPx: 1, heightPx: 1, bytes: new Uint8Array([137, 80]) };
  const figure = (src: string) => ({
    type: 'figure' as const,
    id: 'k7m2q9x4zb' as NodeId,
    src,
    alt: 'A pump',
  });
  const document: Document = {
    meta: { fields: {} },
    blocks: [
      figure('../assets/pump.png'),
      figure('../assets/gone.png'),
      figure('../assets/pump.png'),
    ],
  };

  it('gives the image of each figure of the document by its src, once', () => {
    const urls = figureImageUrls(
      document,
      'docs/report.stanza.md',
      new Map([['assets/pump.png', png]]),
      1000,
    );
    expect(urls).toEqual({ '../assets/pump.png': 'data:image/png;base64,iVA=' });
  });

  it('leaves out what does not fit in the budget, and is empty without a document', () => {
    const images = new Map([['assets/pump.png', png]]);
    expect(figureImageUrls(document, 'docs/report.stanza.md', images, 10)).toEqual({});
    expect(figureImageUrls(undefined, 'docs/report.stanza.md', images, 1000)).toEqual({});
  });
});
