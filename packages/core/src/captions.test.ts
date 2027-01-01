import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_CAPTION_STYLE,
  CAPTION_STYLE,
  collectCaptionEntries,
  numberCaptions,
  shownNumberText,
  startsSentence,
} from './captions.js';
import type { Block, Document, Figure, Inline, Table } from './document.js';
import { validateDocument } from './document-validation.js';
import { figureLayout, withBuiltInStyles } from './figure.js';
import type { NodeId } from './ids.js';
import { normalizeDocument } from './normalize.js';
import { sheet } from './stylesheet.testing.js';
import { BUILT_IN_PAGE_TEMPLATE } from './stylesheet.js';
import { plainCell } from './table-cell.js';

const text = (value: string): Inline[] => [{ type: 'text', text: value, marks: [] }];

const figure = (id: string, caption?: string): Figure => ({
  type: 'figure',
  id: id as NodeId,
  src: 'p.png',
  alt: 'A pump',
  ...(caption !== undefined ? { caption: text(caption) } : {}),
});

const table = (id: string, caption?: string): Table => ({
  type: 'table',
  id: id as NodeId,
  header: [plainCell(text('A'))],
  rows: [],
  ...(caption !== undefined ? { caption: text(caption) } : {}),
});

const documentOf = (...blocks: Block[]): Document => ({ meta: { fields: {} }, blocks });

const codes = (document: Document): string[] =>
  validateDocument(document, withBuiltInStyles(sheet())).map((d) => `${d.code} ${d.path ?? ''}`);

describe('the numbers of captions (ADR 0102)', () => {
  it('count captioned figures and tables in order, each kind on its own', () => {
    const numbers = numberCaptions(
      documentOf(
        figure('aaaaaaaaaa', 'One'),
        table('bbbbbbbbbb', 'First table'),
        figure('cccccccccc'),
        figure('dddddddddd', 'Two'),
      ),
      sheet(),
    );
    expect(numbers.byIndex.map((n) => n?.text)).toEqual([
      'Figure 1',
      'Table 1',
      undefined,
      'Figure 2',
    ]);
    expect(numbers.byIndex[0]?.prefix).toBe('Figure 1. ');
    expect(numbers.byId.get('dddddddddd' as NodeId)?.number).toBe(2);
    expect(numbers.byId.has('cccccccccc' as NodeId)).toBe(false);
  });

  it('count a captioned view as a table, since it draws one (ADR 0111)', () => {
    const view = (id: string, caption: string): Block => ({
      type: 'stanza',
      id: id as NodeId,
      kind: 'view',
      text: 'data: risks\n',
      caption: text(caption),
    });
    const numbers = numberCaptions(
      documentOf(table('aaaaaaaaaa', 'One'), view('bbbbbbbbbb', 'Risks')),
      sheet(),
    );
    expect(numbers.byIndex.map((n) => n?.text)).toEqual(['Table 1', 'Table 2']);
    expect(codes(documentOf(view('bbbbbbbbbb', 'Risks')))).toEqual([]);
  });

  it('take the label and the separator from the stylesheet', () => {
    const numbers = numberCaptions(documentOf(figure('aaaaaaaaaa', 'One')), {
      ...sheet(),
      captions: {
        figure: { label: 'Afbeelding', separator: ': ', position: 'below' },
        table: { label: 'Tabel', separator: ': ', position: 'above' },
      },
    });
    expect(numbers.byIndex[0]?.prefix).toBe('Afbeelding 1: ');
  });
});

describe('the case of the label in a reference (ADR 0136)', () => {
  const figure = { text: 'Figure 3', label: 'Figure', lowerInSentence: true };

  it("is the stylesheet's at the start of a block or a sentence, and lower case inside one", () => {
    expect(startsSentence('')).toBe(true);
    expect(startsSentence('It rained. ')).toBe(true);
    expect(startsSentence('Really? ')).toBe(true);
    expect(startsSentence('As ')).toBe(false);
    expect(startsSentence('e.g.')).toBe(false);
    expect(shownNumberText(figure, '')).toBe('Figure 3');
    expect(shownNumberText(figure, 'Done. ')).toBe('Figure 3');
    expect(shownNumberText(figure, 'As ')).toBe('figure 3');
  });

  it("keeps the label as written with the stylesheet's label, and leaves a heading number alone", () => {
    expect(shownNumberText({ ...figure, lowerInSentence: false }, 'As ')).toBe('Figure 3');
    expect(shownNumberText({ text: '2.3' }, 'In section ')).toBe('2.3');
  });
});

describe('the checks of captions', () => {
  it('accept a caption of a top-level figure or table', () => {
    expect(codes(documentOf(figure('aaaaaaaaaa', 'One'), table('bbbbbbbbbb', 'T')))).toEqual([]);
  });

  it('refuse a caption paragraph that follows no figure or table', () => {
    const stray: Block = { type: 'paragraph', style: CAPTION_STYLE, content: text('Lost') };
    expect(codes(documentOf(stray))).toEqual(['caption-without-block blocks[0]']);
  });

  it('refuse a caption of a table in a list', () => {
    const list: Block = {
      type: 'list',
      kind: 'bulleted',
      items: [{ blocks: [table('bbbbbbbbbb', 'T')] }],
    };
    expect(codes(documentOf(list))).toEqual(['caption-not-top-level blocks[0].items[0].blocks[0]']);
  });

  it('check the marks of a caption against the caption style', () => {
    const marked = figure('aaaaaaaaaa');
    const caption: Inline[] = [{ type: 'text', text: 'x', marks: [{ type: 'strong' }] }];
    expect(codes(documentOf({ ...marked, caption }))).toEqual([
      'mark-not-allowed blocks[0].caption',
    ]);
  });

  it('drop a caption without text when the document is normalized', () => {
    expect(
      normalizeDocument(documentOf({ ...figure('aaaaaaaaaa'), caption: [] })).blocks[0],
    ).toEqual(figure('aaaaaaaaaa'));
  });
});

describe('the caption style and the room of a caption', () => {
  it('is built in when the stylesheet has none', () => {
    expect(withBuiltInStyles(sheet()).paragraphStyles.get(CAPTION_STYLE)).toBe(
      BUILT_IN_CAPTION_STYLE,
    );
  });

  it('makes a picture smaller, so that it and its caption fit on a page', () => {
    const image = { format: 'png', widthPx: 1000, heightPx: 3000 } as const;
    const without = figureLayout({}, image, BUILT_IN_PAGE_TEMPLATE, undefined);
    const with40 = figureLayout({}, image, BUILT_IN_PAGE_TEMPLATE, undefined, 40);
    expect(without.heightPt - with40.heightPt).toBeCloseTo(40);
  });
});

describe('the entries of a list of figures', () => {
  it('show a reference in a caption by the number of its target', () => {
    const detail: Figure = {
      ...figure('bbbbbbbbbb'),
      caption: [
        { type: 'text', text: 'Detail of ', marks: [] },
        { type: 'number', target: 'aaaaaaaaaa' as NodeId, label: 'figure', marks: [] },
      ],
    };
    const entries = collectCaptionEntries(
      documentOf(figure('aaaaaaaaaa', 'Whole'), detail),
      sheet(),
      'figure',
    );
    expect(entries.map((entry) => entry.text)).toEqual([
      'Figure 1. Whole',
      'Figure 2. Detail of figure 1',
    ]);
  });
});
