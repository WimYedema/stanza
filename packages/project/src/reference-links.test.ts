import { describe, expect, it } from 'vitest';
import { parseDocument } from '@stanza/format';
import type { LoadedDocument } from './load.js';
import { docxLink, referenceTargets } from './reference-links.js';

describe('docxLink', () => {
  it.each([
    ['documents/a.k.md', 'documents/b.k.md', 'b.docx'],
    ['documents/a.k.md', 'other/b.k.md', '../other/b.docx'],
    ['a.k.md', 'documents/deep/b.k.md', 'documents/deep/b.docx'],
    ['documents/deep/a.k.md', 'b.k.md', '../../b.docx'],
    ['documents/x/a.k.md', 'documents/y/b.k.md', '../y/b.docx'],
    ['a.k.md', 'b.k.md', 'b.docx'],
    ['documents/a.k.md', 'documents/my notes.k.md', 'my%20notes.docx'],
  ])('goes from %s to %s as %s', (from, to, expected) => {
    expect(docxLink(from, to)).toBe(expected);
  });
});

describe('referenceTargets', () => {
  const doc = (path: string, id: string, listed = true): LoadedDocument => ({
    path,
    document: parseDocument(`---\nkeimeno-format: 1\n---\n\n<!-- keimeno: #${id} -->\n# Title\n`)
      .document,
    listed,
  });
  const documents = [
    doc('documents/a.k.md', 'aaaaaaaaaa'),
    doc('other/b.k.md', 'bbbbbbbbbb'),
    doc('notes.k.md', 'cccccccccc', false),
  ];
  const targetsOf = referenceTargets(documents);

  it('gives the blocks of the other documents with the file of their document', () => {
    expect([...targetsOf('documents/a.k.md')]).toEqual([
      ['bbbbbbbbbb', { href: '../other/b.docx', built: true }],
      ['cccccccccc', { href: '../notes.docx', built: false }],
    ]);
  });

  it('leaves out the blocks of the document itself, which link inside it', () => {
    expect([...targetsOf('other/b.k.md').keys()]).toEqual(['aaaaaaaaaa', 'cccccccccc']);
  });
});
