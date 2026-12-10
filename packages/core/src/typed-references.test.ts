import { describe, expect, it } from 'vitest';
import type { Block, Document, Inline } from './document.js';
import { validateDocument } from './document-validation.js';
import { withBuiltInStyles } from './figure.js';
import type { NodeId } from './ids.js';
import { n, plainStyle, sheet } from './stylesheet.testing.js';
import type { ParagraphStyle } from './stylesheet.js';
import {
  NOT_TEXT,
  findTypedReferences,
  typedTarget,
  typedTargets,
  typedText,
} from './typed-references.js';

const numbered: ParagraphStyle = { ...plainStyle, paragraph: { numbered: true } };
const stylesheet = withBuiltInStyles(
  sheet({
    paragraph: {
      'heading-1': numbered,
      'heading-2': { ...plainStyle, basedOn: n('heading-1') },
    },
  }),
);

const text = (value: string, marks: Inline['marks'] = []): Inline => ({
  type: 'text',
  text: value,
  marks,
});
const paragraph = (...content: Inline[]): Block => ({ type: 'paragraph', content });
const heading = (id: string, level: 1 | 2, title: string): Block => ({
  type: 'heading',
  id: id as NodeId,
  level,
  content: [text(title)],
});
const figure = (id: string, caption: string): Block => ({
  type: 'figure',
  id: id as NodeId,
  src: 'p.png',
  alt: 'A pump',
  caption: [text(caption)],
});
const documentOf = (...blocks: Block[]): Document => ({ meta: { fields: {} }, blocks });

const found = (value: string, keys?: ReadonlySet<string>): string[] =>
  findTypedReferences(value, stylesheet, keys).map(
    (typed) =>
      `${typed.kind} ${value.slice(typed.from, typed.to)}${typed.elsewhere ? ' elsewhere' : ''}`,
  );

describe('findTypedReferences (ADR 0135)', () => {
  it('finds a caption label or the word for headings, a space and a number, in any case', () => {
    expect(found('See figure 3 and Table 2, then section 2.3. In Chapter 4 too.')).toEqual([
      'figure figure 3',
      'table Table 2',
      'section section 2.3',
      'chapter Chapter 4',
    ]);
  });

  it('does not take a number that goes on, or a word that is part of another', () => {
    expect(found('figure 3b, figures 3, configure 3, table 2.5')).toEqual([]);
  });

  it('says when "of" follows, which is about another document', () => {
    expect(found('figure 3 of the design notes')).toEqual(['figure figure 3 elsewhere']);
  });

  it('finds the keys it is given, with their case as written, and only of the form of a key', () => {
    const keys = new Set(['TB3', 'R-12', 'low']);
    expect(found('TB3 and R-12, not tb3, TB30, low or TB3-x', keys)).toEqual([
      'key TB3',
      'key R-12',
    ]);
  });

  it('skips code, links and atoms, which stand in as one character each', () => {
    const value = typedText([
      text('figure 3', [{ type: 'code' }]),
      text(' and '),
      text('table 2', [{ type: 'link', href: 'https://example.org' }]),
      { type: 'number', target: 'aaaaaaaaaa' as NodeId, label: 'figure', marks: [] },
    ]);
    expect(value).toContain(NOT_TEXT);
    expect(found(value)).toEqual([]);
  });
});

describe('typedTargets', () => {
  it('names the numbered figures, chapters and sections by their numbers, and keys as given', () => {
    const document = documentOf(
      heading('aaaaaaaaaa', 1, 'Intro'),
      heading('bbbbbbbbbb', 2, 'Scope'),
      figure('cccccccccc', 'A pump'),
    );
    const targets = typedTargets(document, stylesheet, new Map([['TB3', 'dddddddddd/TB3']]));
    const target = (value: string, keys?: ReadonlySet<string>): (string | undefined)[] =>
      findTypedReferences(value, stylesheet, keys).map((typed) => typedTarget(typed, targets));
    expect(target('chapter 1, section 1.1, figure 1, TB3', new Set(['TB3']))).toEqual([
      'aaaaaaaaaa',
      'bbbbbbbbbb',
      'cccccccccc',
      'dddddddddd/TB3',
    ]);
    expect(target('chapter 2, section 1.2, figure 2, table 1')).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});

describe('the check typed-reference-no-target', () => {
  it('says nothing in a document with no numbered targets of the kind', () => {
    const diagnostics = validateDocument(
      documentOf(paragraph(text('Write "Figure 3" or "section 2.3" as a reference.'))),
      stylesheet,
    ).filter((diagnostic) => diagnostic.code === 'typed-reference-no-target');
    expect(diagnostics).toEqual([]);
  });

  it('warns about a typed number that names no target, not about one that does or is elsewhere', () => {
    const diagnostics = validateDocument(
      documentOf(
        figure('cccccccccc', 'A pump'),
        paragraph(text('See figure 1, figure 7, and figure 9 of the standard.')),
      ),
      stylesheet,
    ).filter((diagnostic) => diagnostic.code === 'typed-reference-no-target');
    expect(diagnostics.map((d) => [d.severity, d.path, d.message])).toEqual([
      [
        'warning',
        'blocks[1]',
        '"figure 7" names no figure of this document; correct the number, or make it a reference.',
      ],
    ]);
  });
});
