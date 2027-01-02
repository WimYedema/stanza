import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { parseDocument, parseStylesheet } from '@stanza/format';
import { exportDocx } from './export.js';

/** Breaks between parts in DOCX (ADR 0117): an empty paragraph in a style of its own. */

const source = readFileSync(
  new URL('../../../fixtures/example-project/styles/default.yaml', import.meta.url),
  'utf8',
);
const stylesheet = parseStylesheet(source).stylesheet;

async function partsOf(
  body: string,
  sheet = stylesheet,
): Promise<{ document: string; styles: string }> {
  const parsed = parseDocument(`---\nkeimeno-format: 1\n---\n\n${body}\n`);
  expect(parsed.diagnostics).toEqual([]);
  const result = await exportDocx(parsed.document, sheet, {
    timestamp: new Date('2026-03-04T05:06:07Z'),
  });
  expect(result.diagnostics).toEqual([]);
  const files = unzipSync(result.bytes ?? new Uint8Array());
  return {
    document: strFromU8(files['word/document.xml'] ?? new Uint8Array()),
    styles: strFromU8(files['word/styles.xml'] ?? new Uint8Array()),
  };
}

/** The paragraphs of the body, each as its style and its text. */
const paragraphs = (xml: string): string[] =>
  [...xml.matchAll(/<w:p>(.*?)<\/w:p>/gs)].map(([, inner = '']) => {
    const style = /<w:pStyle w:val="([^"]+)"/.exec(inner)?.[1] ?? '';
    const text = [...inner.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('');
    return `${style}: ${text}`;
  });

/** The XML of one style of styles.xml, by its ID. */
const styleXml = (styles: string, id: string): string =>
  new RegExp(`<w:style [^>]*w:styleId="${id}"[^>]*>.*?</w:style>`, 's').exec(styles)?.[0] ?? '';

describe('breaks in DOCX (ADR 0117)', () => {
  it('are an empty paragraph of the built-in style, which draws * * * and keeps with the next', async () => {
    const { document, styles } = await partsOf('A\n\n***\n\nB');
    expect(paragraphs(document)).toEqual(['Normal: A', 'Break: * * *', 'Normal: B']);
    const style = styleXml(styles, 'Break');
    expect(style).toContain('<w:basedOn w:val="Normal"/>');
    expect(style).toContain('<w:keepNext/>');
    expect(style).toContain('<w:jc w:val="center"/>');
  });

  it('leave the built-in style out of a document without breaks', async () => {
    const { styles } = await partsOf('A');
    expect(styleXml(styles, 'Break')).toBe('');
  });

  it('take a declared style: its line, and a rule as a bottom border', async () => {
    const sheet = parseStylesheet(
      `${source}\nbreak-styles:\n  scene:\n    label: Scene break\n    paragraph-style: code\n    rule: { width: 1, color: ${firstColorToken(source)} }\n`,
    ).stylesheet;
    const { document, styles } = await partsOf('A\n\n<!-- keimeno: .scene -->\n***\n\nB', sheet);
    expect(paragraphs(document)).toEqual(['Normal: A', 'Scene: ', 'Normal: B']);
    const style = styleXml(styles, 'Scene');
    expect(style).toContain('<w:name w:val="Scene break"/>');
    expect(style).toContain('<w:basedOn w:val="Code"/>');
    expect(style).toMatch(/<w:bottom w:val="single"[^>]*w:sz="8"/);
  });
});

/** The name of the first colour token of a stylesheet's source. */
function firstColorToken(text: string): string {
  const name = /colors:\n\s+([a-z][a-z0-9-]*):/.exec(text)?.[1];
  if (name === undefined) throw new Error('The stylesheet has no colour token.');
  return name;
}
