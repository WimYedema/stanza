import { expect, it } from 'vitest';
import type { Block, Paragraph } from './document.js';
import { normalizeDocument, tidyBreaks } from './normalize.js';

/** Where the author comments of a document go when its blocks change (ADR 0192). */

const paragraph = (text: string, ...comments: string[]): Paragraph => ({
  type: 'paragraph',
  content: text === '' ? [] : [{ type: 'text', text, marks: [] }],
  ...(comments.length > 0 ? { comments } : {}),
});
const document = (...blocks: Block[]) => ({ meta: { fields: {} }, blocks });

it('gives the comments of the first block to the document', () => {
  const normal = normalizeDocument(document(paragraph('a', 'x'), paragraph('b', 'y')));
  expect(normal.comments).toEqual(['x']);
  expect(normal.blocks).toEqual([paragraph('a'), paragraph('b', 'y')]);
});

it('moves the comments of an empty paragraph to what comes after it', () => {
  const normal = normalizeDocument(
    document(paragraph('a'), paragraph('', 'x'), paragraph('b', 'y'), paragraph('', 'z')),
  );
  expect(normal.blocks).toEqual([paragraph('a'), paragraph('b', 'x', 'y')]);
  expect(normal.endComments).toEqual(['z']);
});

it('moves the comments of what is in a list to the list', () => {
  const list: Block = {
    type: 'list',
    kind: 'bulleted',
    items: [{ blocks: [paragraph('b', 'x')] }],
  };
  const normal = normalizeDocument(document(paragraph('a'), list));
  expect(normal.blocks[1]).toEqual({
    ...list,
    items: [{ blocks: [paragraph('b')] }],
    comments: ['x'],
  });
});

it('keeps the comment of a break that is tidied away', () => {
  const tidy = tidyBreaks(
    document(paragraph('a'), { type: 'break' }, { type: 'break', comments: ['x'] }, paragraph('b')),
  );
  expect(tidy.blocks).toEqual([paragraph('a'), { type: 'break' }, paragraph('b', 'x')]);
});
