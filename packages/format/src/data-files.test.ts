import type { RecordType } from '@stanza/core';
import { describe, expect, it } from 'vitest';
import {
  MAX_DATA_FILE_BYTES,
  dataFileFormat,
  parseCsv,
  readDataFile,
  type DataFileOptions,
} from './data-files.js';

const sale: RecordType = {
  name: 'sale',
  label: 'Sale',
  fields: [
    { name: 'number', label: 'Number', type: { kind: 'text' }, required: true },
    { name: 'region', label: 'Region', type: { kind: 'text' }, required: false },
    { name: 'amount', label: 'Amount', type: { kind: 'number' }, required: false },
    { name: 'paid', label: 'Paid', type: { kind: 'yes-no' }, required: false },
    {
      name: 'weights',
      label: 'Weights',
      type: { kind: 'list', of: { kind: 'number' } },
      required: false,
    },
  ],
};

const bytes = (text: string) => new TextEncoder().encode(text);

const read = (text: string, options: Partial<DataFileOptions> & Pick<DataFileOptions, 'format'>) =>
  readDataFile(bytes(text), { type: sale, ...options });

const rows = (result: ReturnType<typeof read>) =>
  result.records.map((r) => ({
    ...Object.fromEntries(r.values),
    ...(r.key !== undefined ? { key: r.key } : {}),
    line: r.line,
  }));

const codes = (result: ReturnType<typeof read>) => result.diagnostics.map((d) => [d.code, d.line]);

describe('dataFileFormat', () => {
  it('takes the format from the extension', () => {
    expect(dataFileFormat('data/a.csv')).toBe('csv');
    expect(dataFileFormat('a.JSON')).toBe('json');
    expect(dataFileFormat('a.yml')).toBe('yaml');
    expect(dataFileFormat('a.yaml')).toBe('yaml');
    expect(dataFileFormat('a.xlsx')).toBeUndefined();
  });
});

describe('parseCsv', () => {
  it('reads quotes, doubled quotes, delimiters and line breaks in quotes', () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\n"two\nlines",z\n\n', ',')).toEqual({
      rows: [
        { cells: ['a', 'b'], line: 1 },
        { cells: ['x, y', 'say "hi"'], line: 2 },
        { cells: ['two\nlines', 'z'], line: 3 },
      ],
    });
  });

  it('gives the line of a quote that is not closed', () => {
    expect(parseCsv('a\n"open\n', ',')).toEqual({ unclosed: 2 });
  });
});

describe('readDataFile, CSV', () => {
  it('matches the header by name or label, in any order, with a byte order mark', () => {
    const result = read('﻿Amount,number,key,Weights,Colour\n12.5,S-1,k1,"1, 2",red\n,S-2,,,\n', {
      format: 'csv',
    });
    expect(result.diagnostics).toEqual([]);
    expect(rows(result)).toEqual([
      { amount: '12.5', number: 'S-1', key: 'k1', weights: ['1', '2'], Colour: 'red', line: 2 },
      { number: 'S-2', line: 3 },
    ]);
  });

  it('reads the delimiter and decimal mark of another tool', () => {
    const result = read('number;amount;region\nS-1;1234,5;Noord\n', {
      format: 'csv',
      read: { delimiter: ';', decimal: ',' },
    });
    expect(rows(result)).toEqual([{ number: 'S-1', amount: '1234.5', region: 'Noord', line: 2 }]);
  });

  it('reports an unclosed quote, and a row with more values than columns', () => {
    expect(codes(read('number\n"S-1\n', { format: 'csv' }))).toEqual([['data-file-unreadable', 2]]);
    expect(codes(read('number\nS-1,extra\n', { format: 'csv' }))).toEqual([['data-file-shape', 2]]);
  });

  it('reads an empty file as no records', () => {
    expect(read('', { format: 'csv' })).toEqual({ records: [], diagnostics: [] });
  });
});

describe('readDataFile, JSON', () => {
  it('reads an array of objects, keeping the text of numbers', () => {
    const result = read(
      '[\n  {"number": "S-1", "amount": 1.50, "paid": true, "weights": [1, 2]},\n  {"number": "S-2", "paid": null, "key": "k2"}\n]',
      { format: 'json' },
    );
    expect(result.diagnostics).toEqual([]);
    expect(rows(result)).toEqual([
      { number: 'S-1', amount: '1.50', paid: true, weights: ['1', '2'], line: 2 },
      { number: 'S-2', paid: null, key: 'k2', line: 3 },
    ]);
  });

  it('reports invalid JSON and a file that is not a list', () => {
    expect(codes(read('[{"number": }]', { format: 'json' }))).toEqual([
      ['data-file-unreadable', undefined],
    ]);
    expect(codes(read('{"sales": []}', { format: 'json' }))).toEqual([
      ['data-file-shape', undefined],
    ]);
  });

  it('reads the list that records names', () => {
    const text = '{"version": 2, "sales": [{"number": "S-1"}]}';
    expect(rows(read(text, { format: 'json', records: 'sales' }))).toEqual([
      { number: 'S-1', line: 1 },
    ]);
    expect(codes(read(text, { format: 'json', records: 'version' }))).toEqual([
      ['data-file-shape', undefined],
    ]);
    expect(codes(read('[]', { format: 'json', records: 'sales' }))).toEqual([
      ['data-file-shape', undefined],
    ]);
  });

  it('leaves out a nested object, and skips an item that is no record', () => {
    const result = read('[{"number": "S-1", "region": {"name": "North"}}, 5]', {
      format: 'json',
    });
    expect(codes(result)).toEqual([
      ['nested-value', 1],
      ['data-file-shape', 1],
    ]);
    expect(rows(result)).toEqual([{ number: 'S-1', line: 1 }]);
  });
});

describe('readDataFile, YAML', () => {
  it('reads YAML 1.2: no is text, numbers keep their text', () => {
    const result = read(
      "- number: 0108\n  region: no\n  paid: false\n  amount: 1.50\n- number: '0109'\n  paid: yes\n",
      { format: 'yaml' },
    );
    expect(result.diagnostics).toEqual([]);
    expect(rows(result)).toEqual([
      { number: '0108', region: 'no', paid: false, amount: '1.50', line: 1 },
      { number: '0109', paid: 'yes', line: 5 },
    ]);
  });

  it('reports invalid YAML with its line', () => {
    expect(codes(read('- number: S-1\n  - wrong\n', { format: 'yaml' }))).toEqual([
      ['data-file-unreadable', 2],
    ]);
  });
});

describe('readDataFile, limits and encoding', () => {
  it('refuses a file larger than 10 MB', () => {
    const big = new Uint8Array(MAX_DATA_FILE_BYTES + 1);
    expect(readDataFile(big, { format: 'csv', type: sale }).diagnostics[0]?.code).toBe(
      'data-file-too-large',
    );
  });

  it('refuses a file that is not UTF-8', () => {
    expect(
      readDataFile(new Uint8Array([0x6e, 0xff, 0x0a]), { format: 'csv', type: sale }).diagnostics[0]
        ?.code,
    ).toBe('data-file-unreadable');
  });
});
