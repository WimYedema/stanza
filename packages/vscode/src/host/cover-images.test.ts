import { describe, expect, it } from 'vitest';
import type { Document, NodeId } from '@stanza/core';
import { droppedImagesText, parseHostMessage } from '../shared/protocol.js';
import { IMAGES_TOO_LARGE, figureImageUrls, imageDataUrls } from './cover-images.js';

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
    const { urls } = figureImageUrls(
      document,
      'docs/report.stanza.md',
      new Map([['assets/pump.png', png]]),
      1000,
    );
    expect(urls).toEqual({ '../assets/pump.png': 'data:image/png;base64,iVA=' });
  });

  it('names what does not fit in the budget once, and is empty without a document (B-250)', () => {
    const images = new Map([['assets/pump.png', png]]);
    const { urls, dropped } = figureImageUrls(document, 'docs/report.stanza.md', images, 10);
    expect(urls).toEqual({});
    expect(dropped).toEqual([{ key: '../assets/pump.png', reason: IMAGES_TOO_LARGE }]);
    // The webview takes them as the host names them, and says each reason once.
    const message = { type: 'figure-images', images: urls, dropped };
    expect(parseHostMessage(message)).toEqual(message);
    expect(parseHostMessage({ ...message, dropped: [{ key: 1 }] })).toBeUndefined();
    expect(droppedImagesText([...dropped, { key: 'b.png', reason: IMAGES_TOO_LARGE }])).toBe(
      `2 pictures were not shown: ../assets/pump.png, b.png (${IMAGES_TOO_LARGE}).`,
    );
    expect(figureImageUrls(undefined, 'docs/report.stanza.md', images, 1000)).toEqual({
      urls: {},
      dropped: [],
    });
  });

  it('gives the stored SVG of a diagram by its key, which the webview takes (ADR 0104)', () => {
    const withDiagram: Document = {
      meta: { fields: {} },
      blocks: [
        figure('../assets/pump.png'),
        {
          type: 'figure',
          id: 'p4c8w2m7ra' as NodeId,
          mermaid: 'flowchart LR',
          alt: 'From A to B',
        },
      ],
    };
    const svg = new TextEncoder().encode('<svg viewBox="0 0 10 5"></svg>');
    const { urls } = figureImageUrls(
      withDiagram,
      'docs/report.stanza.md',
      new Map([['assets/pump.png', png]]),
      10_000,
      new Map([['p4c8w2m7ra' as NodeId, { svg, widthPx: 10, heightPx: 5, png }]]),
    );
    expect(Object.keys(urls)).toEqual(['../assets/pump.png', 'mermaid:p4c8w2m7ra']);
    expect(urls['mermaid:p4c8w2m7ra']).toMatch(/^data:image\/svg\+xml;base64,/);
    // Every picture must pass the check of the message, or the webview shows none of them.
    expect(parseHostMessage({ type: 'figure-images', images: urls })).toEqual({
      type: 'figure-images',
      images: urls,
    });
  });
});
