import { describe, expect, it } from 'vitest';
import { inlineText, type Table, type TableCell } from './document.js';
import {
  afterNumbers,
  columnPadding,
  guessUnit,
  isUnit,
  splitUnit,
  withDrawnNumbers,
  withoutUnit,
  zerosAfter,
} from './number-columns.js';
import type { RecordType } from './record-types.js';
import { plainCell } from './table-cell.js';
import { readFieldValue } from './record-values.js';

const F = '\u2007';
const P = '\u2008';
const Z = '\uFEFF';
const N = '\u00A0';

const cell = (text: string): TableCell =>
  plainCell(text === '' ? [] : [{ type: 'text', text, marks: [] }]);
const textOf = (each: TableCell | undefined): string =>
  (each?.blocks ?? [])
    .map((block) => (block.type === 'paragraph' ? block.content.map(inlineText).join('') : ''))
    .join('');

const PART: RecordType = {
  name: 'part',
  label: 'Part',
  fields: [
    { name: 'name', label: 'Name', type: { kind: 'text' }, required: false },
    { name: 'mass', label: 'Mass', type: { kind: 'number', unit: 'kg' }, required: false },
    {
      name: 'share',
      label: 'Share',
      type: { kind: 'number', unit: '%', decimals: 1 },
      required: false,
    },
  ],
};

const table = (rows: readonly (readonly string[])[], more: Partial<Table> = {}): Table => ({
  type: 'table',
  recordType: 'part',
  header: ['Name', 'Mass', 'Share'].map(cell),
  rows: rows.map((row) => row.map(cell)),
  ...more,
});

describe('columnPadding', () => {
  it('pads up to the longest fraction, with a space for the mark of a whole number', () => {
    expect(columnPadding(['12.5', '1200', '0.125'])).toEqual([F + F + Z, P + F + F + F + Z, Z]);
  });

  it('adds nothing when all have the same number of decimals', () => {
    expect(columnPadding(['1', '20', '-3'])).toEqual(['', '', '']);
    expect(columnPadding(['1.50', '20.25'])).toEqual(['', '']);
  });

  it('passes over what is no number', () => {
    expect(columnPadding(['', '1.5', 'about 2', '3'])).toEqual(['', Z, '', P + F + Z]);
  });
});

describe('zerosAfter', () => {
  it('fills up to the decimals and never rounds', () => {
    const type = { kind: 'number', decimals: 2 } as const;
    expect(['12.5', '12', '12.25', '12.125', 'x'].map((v) => zerosAfter(v, type))).toEqual([
      '0',
      '.00',
      '',
      '',
      '',
    ]);
  });

  it('adds none without decimals', () => {
    expect(zerosAfter('12.5', { kind: 'number' })).toBe('');
  });
});

describe('afterNumbers', () => {
  it('pads after the zeros, so a longer value moves the others', () => {
    const type = { kind: 'number', unit: 'EUR', decimals: 2 } as const;
    expect(afterNumbers(['3', '1.125', ''], type, { padded: true, unit: true })).toEqual([
      { zeros: '.00', padding: F + Z, unit: `${N}EUR` },
      { zeros: '', padding: Z, unit: `${N}EUR` },
      undefined,
    ]);
  });
});

describe('units', () => {
  it('knows what a unit can be', () => {
    expect(['kg', '%', '°', '°C', 'm³', 'kWh per year', 'm2'].every(isUnit)).toBe(true);
    expect(['', ' ', '2nd', '-x', '.5', ' kg', 'kg ', 'a\nb'].some(isUnit)).toBe(false);
  });

  it('splits a number from the unit after it', () => {
    expect(splitUnit('12.5 kg')).toEqual({ number: '12.5', unit: 'kg' });
    expect(splitUnit(`12.5${N}kg`)).toEqual({ number: '12.5', unit: 'kg' });
    expect(splitUnit('40%')).toEqual({ number: '40', unit: '%' });
    expect(splitUnit('12.5')).toBeUndefined();
    expect(splitUnit('12,5 kg')).toBeUndefined();
  });

  it('takes only the unit of the field off a value', () => {
    const type = { kind: 'number', unit: 'kg' } as const;
    expect(withoutUnit('12.5 kg', type)).toBe('12.5');
    expect(withoutUnit('12.5kg', type)).toBe('12.5');
    expect(withoutUnit('12.5 g', type)).toBeUndefined();
    expect(withoutUnit('12.5 kg', { kind: 'number' })).toBeUndefined();
  });

  it('guesses the unit that every value has', () => {
    expect(guessUnit(['12.5 kg', '3 kg'])).toBe('kg');
    expect(guessUnit(['40%', '5%'])).toBe('%');
    expect(guessUnit(['12.5 kg', '3 g'])).toBeUndefined();
    expect(guessUnit(['12.5 kg', '3'])).toBeUndefined();
    // Ordinals and codes are no numbers with a unit.
    expect(guessUnit(['1e', '2e'])).toBeUndefined();
    expect(guessUnit(['12 Main Street', '14 Main Street'])).toBeUndefined();
    expect(guessUnit(['12.5 kg'])).toBeUndefined();
    expect(guessUnit([])).toBeUndefined();
  });

  it('says what to write for a value with a unit', () => {
    const type = { kind: 'number', unit: 'kg' } as const;
    const message = (raw: string): string => {
      const read = readFieldValue(type, raw);
      return read.ok ? '' : read.problem.message;
    };
    expect(message('12.5 kg')).toBe('is written without its unit: 12.5, not "12.5 kg".');
    expect(message('12.5 g')).toBe('is a number in kg, not in g: "12.5 g" is not converted.');
  });
});

describe('withDrawnNumbers', () => {
  it('has the unit in the header and the decimal marks in line', () => {
    const drawn = withDrawnNumbers(
      table([
        ['A', '12.5', '40'],
        ['B', '3', ''],
      ]),
      PART,
    );
    expect(drawn.header.map(textOf)).toEqual(['Name', 'Mass (kg)', 'Share (%)']);
    expect(drawn.rows.map((row) => row.map(textOf))).toEqual([
      ['A', `12.5${Z}`, '40.0'],
      ['B', `3${P}${F}${Z}`, ''],
    ]);
  });

  it('has the unit after each value when the stylesheet says so', () => {
    const drawn = withDrawnNumbers(
      table([
        ['A', '12.5', '40'],
        ['B', '3', '5.5'],
      ]),
      PART,
      'value',
    );
    expect(drawn.header.map(textOf)).toEqual(['Name', 'Mass', 'Share']);
    expect(drawn.rows.map((row) => row.map(textOf))).toEqual([
      ['A', `12.5${Z}${N}kg`, '40.0%'],
      ['B', `3${P}${F}${Z}${N}kg`, '5.5%'],
    ]);
  });

  it('does not pad a column with an alignment of its own', () => {
    const drawn = withDrawnNumbers(
      table(
        [
          ['A', '12.5', ''],
          ['B', '3', ''],
        ],
        { align: ['default', 'left', 'default'] },
      ),
      PART,
    );
    expect(drawn.rows.map((row) => textOf(row[1]))).toEqual(['12.5', '3']);
  });

  it('keeps the marks of the number and leaves what is no number', () => {
    const bold = plainCell([{ type: 'text', text: '12.5', marks: [{ type: 'strong' }] }]);
    const drawn = withDrawnNumbers(
      { ...table([]), rows: [[cell('A'), bold, cell('n/a')]] },
      PART,
      'value',
    );
    expect(drawn.rows[0]?.[1]?.blocks).toEqual([
      {
        type: 'paragraph',
        content: [{ type: 'text', text: `12.5${N}kg`, marks: [{ type: 'strong' }] }],
      },
    ]);
    expect(textOf(drawn.rows[0]?.[2])).toBe('n/a');
  });

  it('has the unit after the value in a form, whatever the stylesheet says', () => {
    const form: Table = {
      type: 'table',
      form: 'part',
      header: [cell('Name'), cell('A')],
      rows: [
        [cell('Mass'), cell('12.5')],
        [cell('Share'), cell('')],
      ],
    };
    expect(withDrawnNumbers(form, PART).rows.map((row) => textOf(row[1]))).toEqual([
      `12.5${N}kg`,
      '',
    ]);
  });
});
