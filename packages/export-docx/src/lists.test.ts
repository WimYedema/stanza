import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readTocOptions, validateDocument, withBuiltInStyles, type ImageAsset } from '@stanza/core';
import { parseDocument, parseStylesheet } from '@stanza/format';
import { exportDocx } from './export.js';

const stylesheet = parseStylesheet(
  readFileSync(
    new URL('../../../fixtures/example-project/styles/default.yaml', import.meta.url),
    'utf8',
  ),
).stylesheet;

const PNG: ImageAsset = {
  format: 'png',
  widthPx: 2000,
  heightPx: 1000,
  bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]),
};

const BODY = [
  '```keimeno-toc',
  'of: figures',
  '```',
  '',
  '```keimeno-toc',
  'of: tables',
  '```',
  '',
  '<!-- keimeno: #aaaaaaaaaa -->',
  '![A pump](pump.png)',
  '',
  '<!-- keimeno: .caption -->',
  'The "pump" house.',
  '',
  '<!-- keimeno: #bbbbbbbbbb -->',
  '![An intake](pump.png)',
  '',
  '<!-- keimeno: #cccccccccc -->',
  '| A |',
  '| --- |',
  '| 1 |',
  '',
  '<!-- keimeno: .caption -->',
  'Measurements.',
  '',
].join('\n');

function documentOf(body: string) {
  const parsed = parseDocument(`---\nkeimeno-format: 2\n---\n\n${body}`);
  expect(parsed.diagnostics).toEqual([]);
  return parsed.document;
}

async function documentXml(body: string, pageNumbers: boolean): Promise<string> {
  const sheet = { ...stylesheet, tableOfContents: { pageNumbers } };
  const result = await exportDocx(documentOf(body), sheet, {
    timestamp: new Date('2026-03-04T05:06:07Z'),
    images: new Map([['pump.png', PNG]]),
  });
  expect(result.diagnostics).toEqual([]);
  return strFromU8(
    unzipSync(result.bytes ?? new Uint8Array())['word/document.xml'] ?? new Uint8Array(),
  );
}

/** The paragraphs in the style of the lists, each as its text. */
const entries = (xml: string): string[] =>
  [...xml.matchAll(/<w:p>(.*?)<\/w:p>/gs)]
    .map(([, inner = '']) => inner)
    .filter((inner) => inner.includes('<w:pStyle w:val="TableofFigures"/>'))
    .map((inner) =>
      [...inner.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)]
        .map((m) => m[1] ?? '')
        .join('')
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&'),
    );

describe('the options of a list of figures or tables (ADR 0103)', () => {
  it('are "of: figures" or "of: tables", without a depth', () => {
    expect(readTocOptions('of: figures').options.of).toBe('figure');
    expect(readTocOptions('of: tables').options.of).toBe('table');
    expect(readTocOptions('of: tables\ndepth: 2').diagnostics.map((d) => d.code)).toEqual([
      'invalid-toc-options',
    ]);
    expect(readTocOptions('of: charts').diagnostics.map((d) => d.code)).toEqual([
      'invalid-toc-options',
    ]);
  });

  it('need no toc styles, and warn when there is nothing to list', () => {
    const sheet = withBuiltInStyles(stylesheet);
    expect(validateDocument(documentOf(BODY), sheet)).toEqual([]);
    const empty = documentOf('```keimeno-toc\nof: tables\n```\n');
    expect(validateDocument(empty, sheet).map((d) => d.code)).toEqual(['toc-empty']);
  });
});

describe('a list of figures or tables in DOCX', () => {
  it('lists the captions of its kind as they are drawn, linked to their blocks', async () => {
    const xml = await documentXml(BODY, false);
    expect(entries(xml)).toEqual(['Figure 1. The "pump" house.', 'Table 1. Measurements.']);
    expect(xml).toContain('w:anchor="_keimeno_aaaaaaaaaa"');
    expect(xml).not.toContain('TC ');
    expect(xml).not.toContain('\\f F');
  });

  it('with page numbers is a field over hidden entry fields in the captions', async () => {
    const xml = await documentXml(BODY, true);
    expect(xml).toContain(' TOC \\h \\f F ');
    expect(xml).toContain(' TOC \\h \\f T ');
    expect(xml).toContain(' TC &quot;Figure 1. The \\&quot;pump\\&quot; house.&quot; \\f F \\l 1 ');
    expect(xml).toContain(' TC &quot;Table 1. Measurements.&quot; \\f T \\l 1 ');
    expect(xml).toContain('w:dirty="true"');
    expect(entries(xml)).toEqual(['Figure 1. The "pump" house.', 'Table 1. Measurements.']);
  });

  it('with page numbers links its entries to a bookmark of their own (ADR 0141)', async () => {
    const xml = await documentXml(BODY, true);
    // Word deletes the bookmarks that a list links to when it updates the list.
    expect(xml).toContain('w:anchor="_Toc_aaaaaaaaaa"');
    expect(xml).not.toContain('w:anchor="_keimeno_aaaaaaaaaa"');
    expect(xml).toMatch(
      /<w:bookmarkStart w:name="_keimeno_aaaaaaaaaa" w:id="\d+"\/><w:bookmarkStart w:name="_Toc_aaaaaaaaaa"/,
    );
  });

  it('gives a caption no entry field when no list with page numbers lists its kind', async () => {
    const xml = await documentXml(BODY.split('\n').slice(4).join('\n'), true);
    expect(xml).toContain(' TC &quot;Table 1');
    expect(xml).not.toContain(' TC &quot;Figure 1');
  });
});
