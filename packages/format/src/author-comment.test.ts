import { describe, expect, it } from 'vitest';
import { adoptMarkdown } from './adopt.js';
import { blockStartLines, parseDocument, parseRichText } from './parse.js';
import { serializeDocument } from './serialize.js';

/** Author comments (ADR 0192): ordinary HTML comments above the blocks of a document. */

const HEADER = '---\nkeimeno-format: 4\n---\n\n';
const read = (body: string) => {
  const { document, diagnostics } = parseDocument(HEADER + body);
  expect(diagnostics).toEqual([]);
  return document;
};
const written = (body: string): string =>
  serializeDocument(read(body)).replace(/^---\n.*?\n---\n\n/s, '');

describe('author comments in the file', () => {
  it('belong to the block after them, the document or its end', () => {
    const document = read(
      '<!-- About all. -->\n\nOne.\n\n<!-- Why two. -->\n<!-- And more. -->\nTwo.\n\n<!-- The end. -->\n',
    );
    expect(document.comments).toEqual(['About all.']);
    expect(document.blocks.map((block) => block.comments)).toEqual([
      undefined,
      ['Why two.', 'And more.'],
    ]);
    expect(document.endComments).toEqual(['The end.']);
  });

  it.each([
    ['above the annotation', 'One.\n\n<!-- Why. -->\n<!-- keimeno: .intro -->\nTwo.\n'],
    ['of the document', '<!-- About all. -->\n\n<!-- keimeno: #k7m2q9x4zb -->\n# One\n'],
    ['at the end', 'One.\n\n<!-- The end. -->\n'],
    ['alone', '<!-- Nothing here yet. -->\n'],
    ['over lines', 'One.\n\n<!--\nFirst:\n\n  - indented\n  - more\n-->\nTwo.\n'],
    ['empty', 'One.\n\n<!-- -->\nTwo.\n'],
  ])('keep their form %s', (_name, body) => {
    expect(written(body)).toBe(body);
  });

  it.each([
    ['a gap', 'One.\n\n<!-- Why. -->\n\nTwo.\n', 'One.\n\n<!-- Why. -->\nTwo.\n'],
    [
      'an annotation before it',
      'One.\n\n<!-- keimeno: .intro -->\n<!-- Why. -->\nTwo.\n',
      'One.\n\n<!-- Why. -->\n<!-- keimeno: .intro -->\nTwo.\n',
    ],
    [
      'lines that start beside the opening',
      'One.\n\n<!--   First\nsecond   -->\nTwo.\n',
      'One.\n\n<!--\nFirst\nsecond\n-->\nTwo.\n',
    ],
    [
      'a caption after it',
      'One.\n\n<!-- keimeno: #k7m2q9x4zb -->\n![a](a.png)\n\n<!-- Why. -->\n<!-- keimeno: .caption -->\nWords.\n',
      'One.\n\n<!-- Why. -->\n<!-- keimeno: #k7m2q9x4zb -->\n![a](a.png)\n\n<!-- keimeno: .caption -->\nWords.\n',
    ],
  ])('get their normal form with %s', (_name, body, normal) => {
    expect(written(body)).toBe(normal);
    expect(written(normal)).toBe(normal);
  });

  it('cannot end early or become an annotation', () => {
    const text = serializeDocument({
      meta: { fields: {} },
      comments: ['a --> b', 'keimeno: #x'],
      blocks: [],
    });
    expect(text).toContain('<!-- a -- > b -->\n<!-- keimeno : #x -->\n');
  });

  it('raise the format number, and nothing else does', () => {
    expect(serializeDocument(read('One.\n\n<!-- Why. -->\nTwo.\n'))).toContain('keimeno-format: 4');
    expect(serializeDocument(read('One.\n'))).toContain('keimeno-format: 1');
  });

  it('start the lines of their block', () => {
    const text = `${HEADER}<!-- All. -->\n\nOne.\n\n<!-- Why. -->\n<!-- keimeno: .intro -->\nTwo.\n`;
    expect(blockStartLines(text)).toEqual([7, 9]);
  });

  it('come along from an ordinary Markdown file', () => {
    const result = adoptMarkdown('One.\n\n<!-- prettier-ignore -->\n| a |\n| - |\n');
    expect(result.ok && result.document.blocks[1]?.comments).toEqual(['prettier-ignore']);
    expect(result.ok && result.report.diagnostics).toEqual([]);
  });

  it('are refused in a value', () => {
    expect(parseRichText('<!-- a -->\n\nText.')).toMatchObject({ ok: false });
  });
});
