import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { ImageAsset } from '@stanza/core';
import { parseDocument, parseStylesheet } from '@stanza/format';
import { exportDocx } from './export.js';

const stylesheet = parseStylesheet(
  readFileSync(
    new URL('../../../fixtures/example-project/styles/default.yaml', import.meta.url),
    'utf8',
  ),
).stylesheet;

const TIMESTAMP = new Date('2026-03-04T05:06:07Z');

const PNG: ImageAsset = {
  format: 'png',
  widthPx: 2000,
  heightPx: 1000,
  bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]),
};

function documentWith(annotation: string, image = '![A pump](../assets/pump.png)') {
  const parsed = parseDocument(
    `---\nstanza-format: 2\n---\n\n<!-- stanza: #k7m2q9x4zb${annotation} -->\n${image}\n`,
  );
  expect(parsed.diagnostics).toEqual([]);
  return parsed.document;
}

async function exportFigure(annotation = '', images = new Map([['assets/pump.png', PNG]])) {
  return exportDocx(documentWith(annotation), stylesheet, {
    timestamp: TIMESTAMP,
    images,
    documentPath: 'docs/report.stanza.md',
  });
}

const documentXml = (bytes: Uint8Array | undefined): string =>
  strFromU8(unzipSync(bytes ?? new Uint8Array())['word/document.xml'] ?? new Uint8Array());

describe('a figure in DOCX (ADR 0102)', () => {
  it('is a paragraph of the figure style with its bookmark and the picture inline', async () => {
    const result = await exportFigure();
    expect(result.diagnostics).toEqual([]);
    const xml = documentXml(result.bytes);
    expect(xml).toContain('<w:pStyle w:val="Figure"/>');
    expect(xml).toContain('w:name="_stanza_k7m2q9x4zb"');
    expect(xml).toContain('<wp:inline');
    expect(xml).not.toContain('<wp:anchor');
    expect(xml).toContain('descr="A pump"');
  });

  it('is as wide as the text, or half of it, with the aspect ratio of the image', async () => {
    const extent = async (annotation: string): Promise<number[]> => {
      const match = /<wp:extent cx="(\d+)" cy="(\d+)"/.exec(
        documentXml((await exportFigure(annotation)).bytes),
      );
      return [Number(match?.[1]), Number(match?.[2])];
    };
    const [width = 0, height = 0] = await extent('');
    // The text of the example page is 6.5 inches of 914400 EMU, less a rounding.
    expect(Math.abs(width - 2 * height)).toBeLessThanOrEqual(2);
    const [halfWidth = 0] = await extent(' size="half"');
    expect(Math.abs(width / 2 - halfWidth)).toBeLessThanOrEqual(1);
  });

  it('is marked decorative, with no alt text, when it says so', async () => {
    const result = await exportDocx(
      documentWith(' decorative="true"', '![](../assets/pump.png)'),
      stylesheet,
      {
        timestamp: TIMESTAMP,
        images: new Map([['assets/pump.png', PNG]]),
        documentPath: 'docs/r.stanza.md',
      },
    );
    const xml = documentXml(result.bytes);
    expect(xml).not.toMatch(/<wp:docPr[^>]*descr=/);
    expect(xml).toContain('<adec:decorative');
    // A figure with alt text is not.
    expect(documentXml((await exportFigure()).bytes)).not.toContain('<adec:decorative');
  });

  it('gives the same bytes for the same input', async () => {
    const [first, second] = await Promise.all([exportFigure(), exportFigure()]);
    expect(first.bytes).toEqual(second.bytes);
  });

  it('is an error when the project did not load the image', async () => {
    const result = await exportFigure('', new Map());
    expect(result.bytes).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toEqual(['image-not-found']);
  });
});
