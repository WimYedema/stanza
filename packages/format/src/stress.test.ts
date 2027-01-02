/** What the stress test of 0.8.0 found in the text of a document (B-515, B-516, B-517). */
import {
  normalizeDocument,
  plainCell,
  type CellBlock,
  type Document,
  type Inline,
  type List,
  type ListItemBlock,
  type Mark,
  type Paragraph,
} from '@stanza/core';
import { describe, expect, it } from 'vitest';
import { parseDocument } from './parse.js';
import { serializeDocument } from './serialize.js';

const run = (text: string, ...marks: Mark[]): Inline => ({ type: 'text', text, marks });
const paragraph = (...content: Inline[]): Paragraph => ({ type: 'paragraph', content });
const list = (kind: List['kind'], ...items: ListItemBlock[][]): List => ({
  type: 'list',
  kind,
  items: items.map((blocks) => ({ blocks })),
});
const documentOf = (...blocks: Document['blocks']): Document => ({ meta: { fields: {} }, blocks });
const tableOf = (...blocks: CellBlock[]): Document =>
  documentOf({ type: 'table', header: [plainCell([run('h')])], rows: [[{ blocks }]] });

/** The text of the blocks, which reads back as the same document and is in normal form. */
function roundTrip(document: Document): string {
  const text = serializeDocument(document);
  const parsed = parseDocument(text);
  expect(parsed.diagnostics, text).toEqual([]);
  expect(parsed.document, text).toEqual(normalizeDocument(document));
  expect(serializeDocument(parsed.document), text).toBe(text);
  return text.split('---\n\n')[1] ?? '';
}

describe('an empty list item (B-515)', () => {
  it('is no break at the start of the first cell of a row', () => {
    expect(roundTrip(tableOf(list('bulleted', [])))).toBe('```keimeno-table\n- - h\n- - *\n```\n');
    roundTrip(tableOf(list('bulleted', [], [paragraph(run('x'))])));
    roundTrip(tableOf(list('bulleted', []), list('bulleted', []), list('bulleted', [])));
    roundTrip(tableOf(list('bulleted', [list('bulleted', [list('bulleted', [])])])));
    roundTrip(tableOf(list('numbered', [])));
  });

  it('is no break in a list in a list in a list', () => {
    expect(
      roundTrip(documentOf(list('bulleted', [list('bulleted', [list('bulleted', [])])]))),
    ).toBe('- - *\n');
    const second = [list('bulleted', [list('bulleted', [])])];
    roundTrip(documentOf(list('bulleted', [paragraph(run('x'))], second)));
  });

  it.each(['bulleted', 'numbered'] as const)('stays a %s list under text', (kind) => {
    const blocks = [paragraph(run('text')), list(kind, [], [paragraph(run('x'))])];
    roundTrip(tableOf(...blocks));
    roundTrip(documentOf(list('bulleted', blocks)));
    roundTrip(documentOf({ type: 'note', kind: 'note', blocks }));
  });

  it.each(['bulleted', 'numbered'] as const)('starts a note with a %s list', (kind) => {
    roundTrip(documentOf({ type: 'note', kind: 'tip', blocks: [list(kind, [])] }));
  });
});

describe('a note', () => {
  it('can start with a line of equals signs, which makes no heading of its kind', () => {
    const blocks = [paragraph(run('==='))];
    expect(roundTrip(documentOf({ type: 'note', kind: 'note', blocks }))).toBe(
      '> [!NOTE]\n> \\===\n',
    );
  });
});

describe('a link after an exclamation mark (B-516)', () => {
  const link: Mark = { type: 'link', href: 'https://a.b' };

  it('is no image', () => {
    expect(roundTrip(documentOf(paragraph(run('Stop!'), run('see', link))))).toBe(
      'Stop\\![see](https://a.b)\n',
    );
    expect(roundTrip(documentOf(paragraph(run('!'), run('see', link))))).toBe(
      '\\![see](https://a.b)\n',
    );
    roundTrip(documentOf(paragraph(run('a\\!'), run('see', link, { type: 'strong' }))));
    roundTrip(documentOf({ type: 'heading', level: 1, content: [run('No!'), run('see', link)] }));
    roundTrip(tableOf(paragraph(run('Stop!'), run('see', link))));
  });

  it('leaves another exclamation mark alone', () => {
    expect(roundTrip(documentOf(paragraph(run('Stop! '), run('see!', link))))).toBe(
      'Stop! [see!](https://a.b)\n',
    );
  });
});

describe('a web address (B-517)', () => {
  const written = (href: string, ...marks: Mark[]): string => {
    const text = serializeDocument(
      documentOf(paragraph(run('a '), run('see', { type: 'link', href }, ...marks))),
    );
    const parsed = parseDocument(text);
    expect(parsed.diagnostics, text).toEqual([]);
    expect(serializeDocument(parsed.document)).toBe(text);
    return text.split('---\n\n')[1] ?? '';
  };

  it.each([
    ['https://a.b/"q"', 'https://a.b/%22q%22'],
    ['https://a.b/x|y', 'https://a.b/x%7Cy'],
    ['https://a.b/<x>', 'https://a.b/%3Cx%3E'],
    ['https://a.b/`x`', 'https://a.b/%60x%60'],
    ['https://a.b/x\\', 'https://a.b/x%5C'],
    ['https://a.b/x y', 'https://a.b/x%20y'],
    ['https://a.b/%22', 'https://a.b/%22'],
    ['https://a.b/?a=1&b=2', 'https://a.b/?a=1&b=2'],
    ['https://a.b/?a=1&amp;b', 'https://a.b/?a=1\\&amp;b'],
    ['https://a.b/(x)', '<https://a.b/(x)>'],
  ])('%s is written as the next format writes it', (href, expected) => {
    expect(written(href)).toBe(`a [see](${expected})\n`);
  });

  it('keeps the short form of strong text with such an address', () => {
    expect(written('https://a.b/|', { type: 'strong' })).toBe('a [**see**](https://a.b/%7C)\n');
  });

  it('of an image is written so too', () => {
    const text = roundTripFigure('../assets/a "b"|c.png');
    expect(text).toBe('![x](../assets/a%20%22b%22%7Cc.png)\n');
  });
});

function roundTripFigure(src: string): string {
  const text = serializeDocument(documentOf({ type: 'figure', src, alt: 'x' }));
  expect(serializeDocument(parseDocument(text).document)).toBe(text);
  return text.split('---\n\n')[1] ?? '';
}
