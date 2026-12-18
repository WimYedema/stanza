// The sample files of the Word spikes of the acceptance test of 0.7.0 (tests T-22 and T-23): notes
// in two forms of frame (B-420, ADR 0157), and numbers with units aligned on their decimal mark
// (B-431). They are made with the `docx` library that the exporter uses, into a folder that is
// given, outside the repository, and are opened in Word desktop, Word online and LibreOffice.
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

const files = {
  'notes-as-tables.docx': notes('table'),
  'notes-as-paragraphs.docx': notes('paragraph'),
  'numbers-with-units.docx': numbers(),
};
for (const [name, document] of Object.entries(files)) {
  writeFileSync(join(out, name), await Packer.toBuffer(document));
  console.log(`Wrote ${join(out, name)}`);
}
