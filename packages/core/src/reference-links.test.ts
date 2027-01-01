import { describe, expect, it } from 'vitest';
import type { Document } from './document.js';
import { isNodeId } from './ids.js';
import {
  checkReferencePaths,
  fixReferencePaths,
  indexProjectReferences,
  resolveProjectReference,
} from './project-references.js';
import { parseReferenceLink, referenceFile, relativeReferenceFile } from './reference-links.js';

const ID = 'aaaaaaaaaa';
if (!isNodeId(ID)) throw new Error('Invalid test ID.');
const target: Document = {
  meta: { fields: {} },
  blocks: [{ type: 'heading', id: ID, level: 1, content: [] }],
};
const source = (href: string): Document => ({
  meta: { fields: {} },
  blocks: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'See target', marks: [{ type: 'link', href }] }],
    },
  ],
});
const index = indexProjectReferences([{ file: 'new/target file.k.md', document: target }]);

describe('reference location hints', () => {
  it('resolves encoded relative paths, including parent directories, but never escapes the project', () => {
    expect(parseReferenceLink('../new/target%20file.k.md#aaaaaaaaaa')).toEqual({
      file: '../new/target%20file.k.md',
      target: ID,
    });
    expect(referenceFile('old/source.k.md', '../new/target%20file.k.md')).toBe(
      'new/target file.k.md',
    );
    expect(relativeReferenceFile('old/source.k.md', 'new/target file.k.md')).toBe(
      '../new/target%20file.k.md',
    );
    for (const hint of [
      '../../outside.k.md',
      '/outside.k.md',
      '%2foutside.k.md',
      '%ZZ.k.md',
      '..%5coutside.k.md',
    ]) {
      expect(referenceFile('old/source.k.md', hint)).toBeUndefined();
    }
    expect(parseReferenceLink('https://example.org/a.k.md#aaaaaaaaaa')).toBeUndefined();
  });

  it('warns about a stale filename and explicitly fixes only that hint, preserving identity and label', () => {
    const document = source('missing.k.md#aaaaaaaaaa');
    const diagnostics = checkReferencePaths(
      document,
      'old/source.k.md',
      new Set(['new/target file.k.md']),
      index,
    );
    expect(diagnostics).toMatchObject([
      {
        severity: 'warning',
        code: 'stale-reference-path',
        fix: {
          kind: 'reference-path',
          href: 'missing.k.md#aaaaaaaaaa',
          replacement: '../new/target%20file.k.md#aaaaaaaaaa',
        },
      },
    ]);
    const fixed = fixReferencePaths(document, 'old/source.k.md', index);
    expect(fixed).toEqual(source('../new/target%20file.k.md#aaaaaaaaaa'));
    expect(fixReferencePaths(fixed, 'old/source.k.md', index)).toEqual(fixed);
    expect(document).toEqual(source('missing.k.md#aaaaaaaaaa'));
  });

  it('keeps ID-only links unchanged and reports missing file-only destinations', () => {
    expect(fixReferencePaths(source('#aaaaaaaaaa'), 'source.k.md', index)).toEqual(
      source('#aaaaaaaaaa'),
    );
    expect(checkReferencePaths(source('gone.k.md'), 'source.k.md', new Set(), index)).toMatchObject(
      [{ code: 'missing-linked-document', severity: 'error' }],
    );
  });

  it('fixes a path in a note and in a caption too', () => {
    const [paragraph] = source('missing.k.md#aaaaaaaaaa').blocks;
    const [right] = source('new/target%20file.k.md#aaaaaaaaaa').blocks;
    if (paragraph?.type !== 'paragraph' || right?.type !== 'paragraph') throw new Error('text');
    const holding = (text: typeof paragraph): Document => ({
      meta: { fields: {} },
      blocks: [
        { type: 'note', kind: 'note', blocks: [text] },
        { type: 'table', header: [], rows: [], caption: text.content },
      ],
    });
    expect(fixReferencePaths(holding(paragraph), 'source.k.md', index)).toEqual(holding(right));
  });

  it('does not resolve or fix an ambiguous ID', () => {
    const ambiguous = indexProjectReferences([
      { file: 'one.k.md', document: target },
      { file: 'two.k.md', document: target },
    ]);
    expect(resolveProjectReference(ambiguous, ID)).toBeUndefined();
    const document = source('old.k.md#aaaaaaaaaa');
    expect(fixReferencePaths(document, 'source.k.md', ambiguous)).toEqual(document);
  });
});
