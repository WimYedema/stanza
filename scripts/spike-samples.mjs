// The sample files of the Word spikes of the acceptance test of 0.7.0 (tests T-22 and T-23): notes
// in two forms of frame (B-420, ADR 0157), and numbers with units aligned on their decimal mark
// (B-431). Also long tables with group rows and with merged cells (B-205). They are made with the
// `docx` library that the exporter uses, into a folder that is given, outside the repository, and
// are opened in Word desktop, Word online and LibreOffice.
//
//   node scripts/spike-samples.mjs <folder>

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalMergeType,
  WidthType,
} from 'docx';

const folder = process.argv[2];
if (folder === undefined) {
  console.error('Usage: node scripts/spike-samples.mjs <folder>');
  process.exit(2);
}
const out = resolve(folder);
mkdirSync(out, { recursive: true });

const LONG = Array.from(
  { length: 14 },
  (_, i) =>
    `Line ${String(i + 1)} of a note long enough to cross a page, so that the frame can be seen where the page breaks.`,
);
const filler = (count) =>
  Array.from({ length: count }, () => new Paragraph('Body text before the note. '.repeat(6)));

/** A note as a table of one cell: a border, a background, the row kept whole. */
function tableNote(label, lines) {
  const border = { style: BorderStyle.SINGLE, size: 12, color: 'C28A1C' };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: border, bottom: border, left: border, right: border },
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFF4E0' },
            children: [
              new Paragraph({ children: [new TextRun({ text: label, bold: true })] }),
              ...lines.map((line) => new Paragraph(line)),
            ],
          }),
        ],
      }),
    ],
  });
}

/** A note as paragraphs with a border on the left and shading, kept together. */
function paragraphNote(label, lines) {
  const frame = {
    border: { left: { style: BorderStyle.SINGLE, size: 24, color: 'C28A1C', space: 8 } },
    shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFF4E0' },
    indent: { left: 240 },
  };
  const all = [label, ...lines];
  return all.map(
    (line, index) =>
      new Paragraph({
        ...frame,
        keepNext: index < all.length - 1,
        keepLines: true,
        children: [new TextRun({ text: line, bold: index === 0 })],
      }),
  );
}

function notes(form) {
  const note = form === 'table' ? (l, ls) => [tableNote(l, ls)] : paragraphNote;
  return new Document({
    sections: [
      {
        children: [
          new Paragraph({ children: [new TextRun({ text: `Notes as ${form}s`, bold: true })] }),
          ...note('Note', ['A note of one paragraph.']),
          new Paragraph(''),
          ...note('Warning', [
            'A note of two paragraphs.',
            'The second paragraph.',
            '• A list item',
            '• Another',
          ]),
          ...filler(18),
          ...note('Caution', LONG),
          new Paragraph('After the long note.'),
        ],
      },
    ],
  });
}

/** Numbers right-aligned, padded with figure spaces to the longest fraction, then their unit. */
function numbers() {
  const FIGURE = '\u2007';
  const PUNCTUATION = '\u2008';
  const values = ['12.5', '3.25', '1200', '0.125', '45'];
  const fraction = (value) => (value.includes('.') ? value.split('.')[1].length : 0);
  const longest = Math.max(...values.map(fraction));
  const padded = (value, endWith) => {
    const pad = longest - fraction(value);
    const point = value.includes('.') ? '' : PUNCTUATION;
    return `${value}${point}${FIGURE.repeat(pad)}${endWith}`;
  };
  const variants = [
    ['figure spaces, then the unit', (v) => `${padded(v, '')} kg`],
    ['figure spaces at the end', (v) => padded(v, '')],
    ['padding before a zero-width no-break space', (v) => `${padded(v, '\uFEFF')}`],
    // The form that Word online lines up (B-431), with the unit after it.
    ['padding, a zero-width no-break space, then the unit', (v) => `${padded(v, '\uFEFF')} kg`],
    [
      'no-break spaces in place of figure spaces',
      (v) => padded(v, '').replaceAll(FIGURE, '\u00A0'),
    ],
  ];
  const fonts = ['Calibri', 'Aptos', 'Arial', 'Cambria'];
  const children = [];
  for (const font of fonts) {
    children.push(new Paragraph({ children: [new TextRun({ text: font, bold: true, font })] }));
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: variants.map(
              ([name]) =>
                new TableCell({
                  children: [new Paragraph({ children: [new TextRun({ text: name, font })] })],
                }),
            ),
          }),
          ...values.map(
            (value) =>
              new TableRow({
                children: variants.map(
                  ([, write]) =>
                    new TableCell({
                      children: [
                        new Paragraph({
                          alignment: AlignmentType.RIGHT,
                          children: [new TextRun({ text: write(value), font })],
                        }),
                      ],
                    }),
                ),
              }),
          ),
        ],
      }),
    );
  }
  return new Document({ sections: [{ children }] });
}

/** Groups of records: small ones, and one that is longer than a page. */
const GROUPS = [
  ['Safety', 9],
  ['Planning', 14],
  ['Installation', 16],
  ['Operation', 60],
  ['Maintenance', 7],
];

/**
 * A long table of grouped records, with a header row that repeats, rows kept whole and a footer row.
 * `rows`: a row across the table above each group. `merged`: the group in one merged cell per group.
 * With `keep`, a group row stays with its first record, or the rows of a merged group stay together.
 */
function grouped(form, keep) {
  const cell = (text, options = {}) => {
    const { bold = false, keepNext = false, ...rest } = options;
    return new TableCell({
      ...rest,
      children: [new Paragraph({ keepNext, children: [new TextRun({ text, bold })] })],
    });
  };
  const fill = (color) => ({ type: ShadingType.CLEAR, color: 'auto', fill: color });
  const merged = form === 'merged';
  const names = [...(merged ? ['Group'] : []), 'Number', 'Requirement', 'Owner'];
  const rows = [
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: names.map((name) => cell(name, { bold: true, shading: fill('D9E2F3') })),
    }),
  ];
  let number = 0;
  for (const [group, count] of GROUPS) {
    if (!merged) {
      const options = { bold: true, keepNext: keep, columnSpan: 3, shading: fill('EDEDED') };
      rows.push(new TableRow({ cantSplit: true, children: [cell(group, options)] }));
    }
    for (let i = 0; i < count; i++) {
      number++;
      const keepNext = merged && keep && i < count - 1;
      const text = `Requirement ${String(i + 1)} of ${String(count)} in ${group}. `;
      const first = cell(i === 0 ? group : '', {
        keepNext,
        verticalMerge: i === 0 ? VerticalMergeType.RESTART : VerticalMergeType.CONTINUE,
      });
      rows.push(
        new TableRow({
          cantSplit: true,
          children: [
            ...(merged ? [first] : []),
            cell(String(number), { keepNext }),
            cell(text.repeat(i % 4 === 3 ? 4 : 1), { keepNext }),
            cell('Owner', { keepNext }),
          ],
        }),
      );
    }
  }
  const total = { bold: true, columnSpan: names.length - 1, shading: fill('D9E2F3') };
  rows.push(
    new TableRow({
      cantSplit: true,
      children: [cell('Total', total), cell(String(number), { shading: fill('D9E2F3') })],
    }),
  );
  return new Document({
    sections: [
      {
        children: [
          new Paragraph(`Grouped by ${form}, ${keep ? 'kept together' : 'not kept together'}`),
          new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }),
          new Paragraph('After the table.'),
        ],
      },
    ],
  });
}

/**
 * Groups of one record, so that a group row falls on the last line of a page in one of each two
 * tables, which start one row apart. The first two are not kept together, the last two are.
 */
function pageEnds() {
  const table = (keep, shift) => {
    const row = (text, options = {}, keepNext = false) =>
      new TableRow({
        cantSplit: true,
        tableHeader: options.header === true,
        children: [
          new TableCell({ ...options.cell, children: [new Paragraph({ text, keepNext })] }),
          ...(options.cell === undefined
            ? [new TableCell({ children: [new Paragraph('x')] })]
            : []),
        ],
      });
    const rows = [row('Header', { header: true })];
    for (let i = 0; i < shift; i++) rows.push(row('Shift'));
    for (let i = 1; i <= 60; i++) {
      const shading = { type: ShadingType.CLEAR, color: 'auto', fill: 'EDEDED' };
      rows.push(row(`Group ${String(i)}`, { cell: { columnSpan: 2, shading } }, keep));
      rows.push(row(`Record of group ${String(i)}`));
    }
    return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows });
  };
  const section = (keep, shift) => ({
    children: [
      new Paragraph(`${keep ? 'Kept' : 'Not kept'} together, ${String(shift)} rows before`),
      table(keep, shift),
      new Paragraph('After the table.'),
    ],
  });
  return new Document({
    sections: [section(false, 0), section(false, 1), section(true, 0), section(true, 1)],
  });
}

const files = {
  'group-rows-at-page-end.docx': pageEnds(),
  'group-rows.docx': grouped('rows', false),
  'group-rows-kept.docx': grouped('rows', true),
  'merged-cells.docx': grouped('merged', false),
  'merged-cells-kept.docx': grouped('merged', true),
  'notes-as-tables.docx': notes('table'),
  'notes-as-paragraphs.docx': notes('paragraph'),
  'numbers-with-units.docx': numbers(),
};
for (const [name, document] of Object.entries(files)) {
  writeFileSync(join(out, name), await Packer.toBuffer(document));
  console.log(`Wrote ${join(out, name)}`);
}
