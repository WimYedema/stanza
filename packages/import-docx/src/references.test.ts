import { describe, expect, it } from 'vitest';
import type { Block, Inline, NodeId, StyleName, Stylesheet } from '@stanza/core';
import {
  HEADING_STYLES,
  buildDocx,
  item,
  numbering,
  para,
  run,
  text,
  type DocxParts,
} from './docx.testing.js';
import { importDocx } from './import-docx.js';

/** A stylesheet with body and the headings, which number themselves or not. */
function stylesheet(numbered: boolean): Stylesheet {
  const styles = new Map(
    ['body', ...[1, 2, 3, 4, 5, 6].map((level) => `heading-${String(level)}`)].map((name) => [
      name as StyleName,
      { text: {}, paragraph: name === 'body' ? {} : { numbered }, variants: {} },
    ]),
  );
  return { paragraphStyles: styles } as unknown as Stylesheet;
}

/** Imports with the IDs `target0001`, `target0002` and so on for what references lead to. */
function imported(parts: DocxParts, numbered = true) {
  let count = 0;
  const result = importDocx(buildDocx({ styles: HEADING_STYLES, ...parts }), {
    newId: () => `target${String((count += 1)).padStart(4, '0')}` as NodeId,
    stylesheet: stylesheet(numbered),
  });
  if (!result.ok) throw new Error(result.message);
  const codes = result.report.diagnostics.map((d) => d.code);
  return { blocks: result.document.blocks, codes, report: result.report };
}

const T1 = 'target0001' as NodeId;
const plain = (value: string): Inline => ({ type: 'text', text: value, marks: [] });
const link = (value: string, id = T1): Inline => ({
  type: 'text',
  text: value,
  marks: [{ type: 'link', href: `#${id}` }],
});
const number = (label: string, target = T1): Inline => ({
  type: 'number',
  target,
  label,
  marks: [],
});

const field = (instruction: string, shown: string): string =>
  `<w:r><w:fldChar w:fldCharType="begin"/></w:r>` +
  `<w:r><w:instrText xml:space="preserve"> ${instruction} </w:instrText></w:r>` +
  `<w:r><w:fldChar w:fldCharType="separate"/></w:r>${shown}` +
  `<w:r><w:fldChar w:fldCharType="end"/></w:r>`;

const mark = (name: string, content: string): string =>
  `<w:bookmarkStart w:id="1" w:name="${name}"/>${content}<w:bookmarkEnd w:id="1"/>`;

const heading = (name: string, value: string): string =>
  para(mark(name, run(value)), '<w:pStyle w:val="Heading1"/>');

const caption = (name: string, label: string, value: string): string =>
  para(mark(name, run(`${label} `) + field(`SEQ ${label} \\* ARABIC`, run('1'))) + run(value));

const TABLE =
  '<w:tbl><w:tblPr><w:tblLook w:firstRow="1"/></w:tblPr>' +
  `<w:tr><w:tc>${text('A')}</w:tc></w:tr><w:tr><w:tc>${text('1')}</w:tc></w:tr></w:tbl>`;

const contentOf = (block: Block | undefined): readonly Inline[] =>
  block?.type === 'paragraph' || block?.type === 'heading' ? block.content : [];

describe('cross-references to a heading', () => {
  it('make the text of the heading a link to it, also when the heading comes later', () => {
    const { blocks, codes } = imported({
      body:
        para(run('See ') + field('REF _Ref1 \\h', run('The ') + run('method')) + run('.')) +
        heading('_Ref1', 'The method'),
    });
    expect(contentOf(blocks[0])).toEqual([plain('See '), link('The method'), plain('.')]);
    expect(blocks[1]).toMatchObject({ type: 'heading', id: T1 });
    expect(codes).toEqual([]);
  });

  it.each(['REF _Ref1 \\r \\h', 'REF _Ref1 \\n', 'REF _ref1 \\w \\h', '_Ref1 \\r'])(
    'make the number a number reference: %s',
    (instruction) => {
      const { blocks, codes } = imported({
        body: heading('_Ref1', 'Method') + para(run('In section ') + field(instruction, run('1'))),
      });
      expect(contentOf(blocks[1])).toEqual([plain('In section '), number('number')]);
      expect(codes).toEqual([]);
    },
  );

  it('keep the word that the numbering of Word puts before the number', () => {
    const { blocks } = imported({
      body:
        heading('_Ref1', 'Method') + para(run('In ') + field('REF _Ref1 \\r', run('Chapter 1'))),
    });
    expect(contentOf(blocks[1])).toEqual([plain('In Chapter '), number('number')]);
  });

  it('keep the number as the text of a link where the project does not number the heading', () => {
    const { blocks, codes } = imported(
      { body: heading('_Ref1', 'Method') + para(field('REF _Ref1 \\r \\h', run('1'))) },
      false,
    );
    expect(contentOf(blocks[1])).toEqual([link('1')]);
    expect(codes).toEqual(['reference-number']);
  });

  it('keep "above" as the text of a link', () => {
    const { blocks, codes } = imported({
      body: heading('_Ref1', 'Method') + para(field('REF _Ref1 \\p \\h', run('above'))),
    });
    expect(contentOf(blocks[1])).toEqual([link('above')]);
    expect(codes).toEqual([]);
  });

  it('work as a simple field, in a list and in a cell, and give the heading one ID', () => {
    const simple = `<w:fldSimple w:instr=" REF _Ref1 \\h ">${run('Method')}</w:fldSimple>`;
    const { blocks } = imported({
      numbering: numbering('1', 'bullet'),
      body:
        heading('_Ref1', 'Method') +
        item('x', '1').replace(run('x'), simple) +
        TABLE.replace(run('1'), simple),
    });
    expect(blocks).toMatchObject([
      { id: T1 },
      { items: [{ blocks: [{ content: [link('Method')] }] }] },
      { rows: [[{ blocks: [{ content: [link('Method')] }] }]] },
    ]);
  });

  it('are made of links inside the document too', () => {
    const { blocks, codes } = imported({
      body:
        heading('intro', 'Intro') +
        para(`<w:hyperlink w:anchor="intro">${run('back')}</w:hyperlink>`) +
        para(field('HYPERLINK \\l "intro"', run('up'))),
    });
    expect(contentOf(blocks[1])).toEqual([link('back')]);
    expect(contentOf(blocks[2])).toEqual([link('up')]);
    expect(codes).toEqual([]);
  });
});

describe('the caption of a table', () => {
  const see = (shown: string): string =>
    para(run('See ') + field('REF _Ref1 \\h', run(shown)) + run('.'));

  it('goes into the table without its label, and a reference shows its number', () => {
    const { blocks, codes } = imported({
      body: see('Table 1') + caption('_Ref1', 'Table', ': Results') + TABLE,
    });
    expect(blocks).toHaveLength(2);
    expect(contentOf(blocks[0])).toEqual([plain('See '), number('table'), plain('.')]);
    expect(blocks[1]).toMatchObject({ type: 'table', id: T1, caption: [plain('Results')] });
    expect(codes).toEqual([]);
  });

  it('is taken from below the table, in another language', () => {
    const { blocks } = imported({
      body: TABLE + caption('_Ref1', 'Tabel', '. Resultaten') + see('tabel 1'),
    });
    expect(blocks[0]).toMatchObject({ type: 'table', caption: [plain('Resultaten')] });
    expect(contentOf(blocks[1])).toEqual([plain('See '), number('table'), plain('.')]);
  });

  it('keeps the rest of a reference to the whole caption', () => {
    const { blocks } = imported({
      body: caption('_Ref1', 'Table', ': Results') + TABLE + see('Table 1: Results'),
    });
    expect(contentOf(blocks[1])).toEqual([plain('See '), number('table'), plain(': Results.')]);
  });

  it('gives a link where the reference shows only its text or only its number', () => {
    const { blocks, codes } = imported({
      body: caption('_Ref1', 'Table', ': Results') + TABLE + see('Results') + see('1'),
    });
    expect(contentOf(blocks[1])[1]).toEqual(link('Results'));
    expect(contentOf(blocks[2])[1]).toEqual(link('1'));
    expect(codes).toEqual(['reference-number']);
  });

  it('goes with the side of the other captions between two tables', () => {
    const one = caption('a', 'Table', ' One');
    const two = caption('b', 'Table', ' Two');
    const captions = (body: string) =>
      imported({ body }).blocks.map((b) => (b.type === 'table' ? b.caption : b.type));
    expect(captions(TABLE + one + TABLE + two)).toEqual([[plain('One')], [plain('Two')]]);
    expect(captions(one + TABLE + two + TABLE)).toEqual([[plain('One')], [plain('Two')]]);
  });

  it('stays a paragraph for a figure, and a reference to it stays text', () => {
    const { blocks, codes } = imported({
      body: caption('_Ref1', 'Figure', ': Pump') + TABLE + see('Figure 1'),
    });
    expect(contentOf(blocks[0])).toEqual([plain('Figure 1: Pump')]);
    expect(contentOf(blocks[2])).toEqual([plain('See Figure 1.')]);
    expect(codes).toEqual(['cross-reference', 'field', 'bookmark']);
  });
});

describe('references that stay text', () => {
  it('are reported with their place', () => {
    const { blocks, report } = imported({
      body:
        para(mark('p', run('Text')) + field('REF p \\h', run('Text'))) +
        para(field('REF gone', run('Error!'))) +
        para(run('page ') + field('PAGEREF p \\h', run('3'))) +
        para(field('DATE', run('today'))),
    });
    expect(blocks.map((b) => contentOf(b))).toEqual([
      [plain('TextText')],
      [plain('Error!')],
      [plain('page 3')],
      [plain('today')],
    ]);
    expect(report.diagnostics).toMatchObject([
      { code: 'cross-reference', count: 2, places: ['paragraph 1', 'paragraph 2'] },
      { code: 'page-reference', count: 1, places: ['paragraph 3'] },
      { code: 'field', count: 1, places: ['paragraph 4'] },
      { code: 'bookmark', count: 1 },
    ]);
  });

  it('do not take the heading that a text box with their bookmark hangs on', () => {
    const box = `<w:r><w:drawing><wps:txbx><w:txbxContent>${para(mark('b', run('Box')))}</w:txbxContent></wps:txbx></w:drawing></w:r>`;
    const { blocks, codes } = imported({
      body:
        para(run('Head') + box, '<w:pStyle w:val="Heading1"/>') + para(field('REF b', run('Box'))),
    });
    expect(blocks.map((b) => contentOf(b))).toEqual([
      [plain('Head')],
      [plain('Box')],
      [plain('Box')],
    ]);
    expect(codes).toContain('cross-reference');
  });

  it('leave a field in the text of a link that link', () => {
    const { blocks } = imported({
      body: para(
        field('HYPERLINK "https://example.com/"', run('on ') + field('DATE', run('today'))),
      ),
    });
    expect(contentOf(blocks[0])).toEqual([
      { type: 'text', text: 'on today', marks: [{ type: 'link', href: 'https://example.com/' }] },
    ]);
  });
});
