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

const PNG: ImageAsset = {
  format: 'png',
  widthPx: 2000,
  heightPx: 1000,
  bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]),
};

async function documentXml(body: string, sheet = stylesheet): Promise<string> {
  const parsed = parseDocument(`---\nkeimeno-format: 2\n---\n\n${body}\n`);
  expect(parsed.diagnostics).toEqual([]);
  const result = await exportDocx(parsed.document, sheet, {
    timestamp: new Date('2026-03-04T05:06:07Z'),
    images: new Map([['pump.png', PNG]]),
  });
  expect(result.diagnostics).toEqual([]);
  return strFromU8(
    unzipSync(result.bytes ?? new Uint8Array())['word/document.xml'] ?? new Uint8Array(),
  );
}

const figure = (id: string, caption?: string): string =>
  `<!-- keimeno: #${id} -->\n![A pump](pump.png)\n\n` +
  (caption === undefined ? '' : `<!-- keimeno: .caption -->\n${caption}\n\n`);

const table = (id: string, caption: string): string =>
  `<!-- keimeno: #${id} -->\n| A |\n| --- |\n| 1 |\n\n<!-- keimeno: .caption -->\n${caption}\n\n`;

/** The paragraphs of the body, each as its style and its text. */
function paragraphs(xml: string): string[] {
  return [...xml.matchAll(/<w:p>(.*?)<\/w:p>/gs)].map(([, inner = '']) => {
    const style = /<w:pStyle w:val="([^"]+)"/.exec(inner)?.[1] ?? '';
    const text = [...inner.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('');
    const keep = inner.includes('<w:keepNext/>') ? ' +next' : '';
    return `${style}${keep}: ${text}`;
  });
}

describe('captions in DOCX (ADR 0102)', () => {
  it('put the label and the number before the text, below a figure that keeps with it', async () => {
    const xml = await documentXml(figure('aaaaaaaaaa', 'The pump house.'));
    expect(paragraphs(xml)).toEqual(['Figure +next: ', 'Caption: Figure 1. The pump house.']);
    expect(xml).toContain('<w:keepLines/>');
    expect(xml).not.toContain('SEQ');
  });

  it('number figures and tables each on their own, and leave a figure without caption out', async () => {
    const xml = await documentXml(
      figure('aaaaaaaaaa', 'One') +
        figure('bbbbbbbbbb') +
        table('cccccccccc', 'Measurements') +
        figure('dddddddddd', 'Two'),
    );
    expect(paragraphs(xml).filter((p) => p.startsWith('Caption'))).toEqual([
      'Caption: Figure 1. One',
      'Caption +next: Table 1. Measurements',
      'Caption: Figure 2. Two',
    ]);
  });

  it('put a table caption above the table, as the default, keeping with it', async () => {
    const xml = await documentXml(table('cccccccccc', 'Measurements'));
    expect(xml.indexOf('Table 1. ')).toBeLessThan(xml.indexOf('<w:tbl>'));
  });

  it('follow the label, separator and position of the stylesheet', async () => {
    const xml = await documentXml(figure('aaaaaaaaaa', 'Pomp'), {
      ...stylesheet,
      captions: {
        figure: { label: 'Afbeelding', separator: ': ', position: 'above' },
        table: { label: 'Tabel', separator: ': ', position: 'above' },
      },
    });
    expect(paragraphs(xml)).toEqual(['Caption +next: Afbeelding 1: Pomp', 'Figure: ']);
  });
});

describe('references with computed text in DOCX (ADR 0102)', () => {
  it('are links to the bookmark of their target, with its label and number as text', async () => {
    const xml = await documentXml(
      `${figure('bbbbbbbbbb', 'First')}${figure('aaaaaaaaaa', 'Second')}` +
        'See ![figure](keimeno:number:aaaaaaaaaa) and ![x](keimeno:number:bbbbbbbbbb).\n',
    );
    const links = [
      ...xml.matchAll(/<w:hyperlink[^>]*w:anchor="([^"]+)"[^>]*>(.*?)<\/w:hyperlink>/gs),
    ].map(
      ([, anchor = '', inner = '']) =>
        `${anchor}: ${[...inner.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('')}`,
    );
    // Inside a sentence the label is in lower case (ADR 0136).
    expect(links).toEqual(['_keimeno_aaaaaaaaaa: figure 2', '_keimeno_bbbbbbbbbb: figure 1']);
  });

  it('write the label as the stylesheet does at the start of a sentence, or always with label (ADR 0136)', async () => {
    const body =
      figure('aaaaaaaaaa', 'Pump') +
      '![figure](keimeno:number:aaaaaaaaaa) shows it. As ![figure](keimeno:number:aaaaaaaaaa) shows.\n';
    expect(paragraphs(await documentXml(body)).at(-1)).toBe(
      'Normal: Figure 1 shows it. As figure 1 shows.',
    );
    const kept = parseStylesheet(
      readFileSync(
        new URL('../../../fixtures/example-project/styles/default.yaml', import.meta.url),
        'utf8',
      ) + 'captions:\n  reference-case: label\n',
    );
    expect(kept.diagnostics).toEqual([]);
    expect(paragraphs(await documentXml(body, kept.stylesheet)).at(-1)).toBe(
      'Normal: Figure 1 shows it. As Figure 1 shows.',
    );
  });

  it('show only the number of a numbered heading, after the word the author typed (ADR 0133)', async () => {
    const xml = await documentXml(
      '<!-- keimeno: #cccccccccc -->\n# Plant\n\n<!-- keimeno: #dddddddddd -->\n## Pumps\n\n' +
        figure('aaaaaaaaaa', 'As in section ![number](keimeno:number:dddddddddd).') +
        'See section ![number](keimeno:number:dddddddddd).\n',
    );
    expect(xml).toMatch(
      /<w:hyperlink[^>]*w:anchor="_keimeno_dddddddddd"[^>]*>.*?<w:t[^>]*>1\.1<\/w:t>.*?<\/w:hyperlink>/s,
    );
    expect(paragraphs(xml).at(-1)).toBe('Normal: See section 1.1.');
    // A caption draws the number too.
    expect(paragraphs(xml)).toContain('Caption: Figure 1. As in section 1.1.');
  });
});
