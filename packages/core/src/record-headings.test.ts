import { describe, expect, it } from 'vitest';
import { RECORD_HEADING_STYLE } from './default-styles.js';
import type { Block, Document, Heading, HeadingLevel } from './document.js';
import { withRecordHeadingStyles, type DocumentType } from './document-types.js';
import { withBuiltInStyles } from './figure.js';
import { numberHeadings } from './heading-numbering.js';
import { n, plainStyle, sheet } from './stylesheet.testing.js';
import type { StyleName } from './style-name.js';
import { collectTocEntries } from './toc.js';

/** The look of record headings (ADR 0126, B-357): their style, no number, not in the contents. */

const heading = (level: HeadingLevel, text: string, style?: StyleName): Heading => ({
  type: 'heading',
  level,
  content: [{ type: 'text', text, marks: [] }],
  ...(style !== undefined ? { style } : {}),
});
const documentOf = (...blocks: Block[]): Document => ({ meta: { fields: {} }, blocks });

const TYPE: DocumentType = {
  name: 'register',
  records: { type: 'risk', level: 2, heading: '{number}: {title}' },
  sections: [{ heading: 'Notes', level: 2, required: false }],
};

const register = documentOf(
  heading(1, 'Risks'),
  heading(2, 'R-1: Data loss'),
  heading(2, 'R-2: Late delivery', n('heading-2')),
  heading(2, 'Notes'),
);

describe('record headings', () => {
  it('get the style record-heading, unless they have a style of their own', () => {
    const styled = withRecordHeadingStyles(register, TYPE);
    expect(styled.blocks.map((block) => (block.type === 'heading' ? block.style : null))).toEqual([
      undefined,
      RECORD_HEADING_STYLE,
      'heading-2',
      undefined,
    ]);
  });

  it('are not numbered and do not change the counters, and warn when their style is numbered', () => {
    const numbered = { ...plainStyle, paragraph: { numbered: true } };
    const stylesheet = sheet({
      paragraph: {
        'heading-1': numbered,
        'heading-2': numbered,
        'record-heading': numbered,
      },
    });
    const styled = withRecordHeadingStyles(register, TYPE);
    const result = numberHeadings(styled, stylesheet);
    expect(result.labels).toEqual(['1', undefined, '1.1', '1.2']);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['numbering-not-applicable']);
  });

  it('are left out of the table of contents', () => {
    const styled = withRecordHeadingStyles(register, TYPE);
    expect(collectTocEntries(styled.blocks, [], 3).map((entry) => entry.text)).toEqual([
      'Risks',
      'R-2: Late delivery',
      'Notes',
    ]);
  });

  it('have a built-in style when the stylesheet declares none: bold body text, kept with next', () => {
    const style = withBuiltInStyles(sheet()).paragraphStyles.get(RECORD_HEADING_STYLE);
    expect(style).toMatchObject({
      basedOn: 'body',
      text: { bold: true },
      paragraph: { keepWithNext: true },
    });
  });
});
