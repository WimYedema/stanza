import type { DataRecord, RawValue, RecordType } from '@stanza/core';
import { describe, expect, it } from 'vitest';
import { completeDataRecords, writeDataFile } from './data-file-write.js';
import { readDataFile, type DataFileFormat } from './data-files.js';

const risk: RecordType = {
  name: 'risk',
  label: 'Risk',
  fields: [
    { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
    { name: 'cost', label: 'Cost', type: { kind: 'number' }, required: false },
    { name: 'insured', label: 'Insured', type: { kind: 'yes-no' }, required: false },
    {
      name: 'owners',
      label: 'Owners',
      type: { kind: 'list', of: { kind: 'text' } },
      required: false,
    },
    { name: 'note', label: 'Note', type: { kind: 'rich-text' }, required: false },
  ],
};

const numbered: RecordType = {
  name: 'item',
  label: 'Item',
  key: 'number',
  fields: [
    {
      name: 'number',
      label: 'Number',
      type: { kind: 'text' },
      required: true,
      sequence: 'I-000',
    },
    { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
  ],
};

const record = (values: Record<string, RawValue>, key?: string): DataRecord => ({
  values: new Map(Object.entries(values)),
  ...(key !== undefined ? { key } : {}),
});

const RECORDS = [
  record(
    { note: 'Two\nlines', owners: ['Ann', 'Bo'], insured: 'yes', cost: '1.50', title: ' Flood ' },
    'k7m2q9x4zb',
  ),
  record({ title: 'true', cost: '0108', extra: 'kept' }),
  record({ title: 'a: b, "c"', insured: false }),
];

const bytes = (text: string) => new TextEncoder().encode(text);

/** The records as they read back, by name: what a file means, whatever its form. */
function readBack(text: string, format: DataFileFormat) {
  const read = readDataFile(bytes(text), { format, type: risk });
  expect(read.diagnostics).toEqual([]);
  return read.records.map((each) => ({
    key: each.key,
    values: Object.fromEntries(each.values),
  }));
}

describe('the normal form of an owned data file (ADR 0112)', () => {
  it('writes YAML in block style, the key first, the fields in the order of the type and quotes single', () => {
    expect(writeDataFile(RECORDS, { format: 'yaml', type: risk })).toBe(
      [
        '- key: k7m2q9x4zb',
        '  title: Flood',
        '  cost: 1.50',
        '  insured: true',
        '  owners:',
        '    - Ann',
        '    - Bo',
        '  note: "Two\\nlines"',
        "- title: 'true'",
        "  cost: '0108'",
        '  extra: kept',
        `- title: 'a: b, "c"'`,
        '  insured: false',
        '',
      ].join('\n'),
    );
  });

  it('writes JSON with two spaces, numbers as numbers where JSON allows', () => {
    expect(writeDataFile(RECORDS.slice(0, 2), { format: 'json', type: risk })).toBe(
      [
        '[',
        '  {',
        '    "key": "k7m2q9x4zb",',
        '    "title": "Flood",',
        '    "cost": 1.50,',
        '    "insured": true,',
        '    "owners": [',
        '      "Ann",',
        '      "Bo"',
        '    ],',
        '    "note": "Two\\nlines"',
        '  },',
        '  {',
        '    "title": "true",',
        '    "cost": "0108",',
        '    "extra": "kept"',
        '  }',
        ']',
        '',
      ].join('\n'),
    );
  });

  it('writes CSV with a header of field names, quoting only where needed', () => {
    expect(writeDataFile(RECORDS, { format: 'csv', type: risk })).toBe(
      [
        'key,title,cost,insured,owners,note,extra',
        'k7m2q9x4zb,Flood,1.50,yes,"Ann, Bo","Two',
        'lines",',
        ',true,0108,,,,kept',
        ',"a: b, ""c""",,no,,,',
        '',
      ].join('\n'),
    );
  });

  it('reads back as the same records, and writes the same text again', () => {
    for (const format of ['yaml', 'json', 'csv'] as const) {
      const text = writeDataFile(RECORDS, { format, type: risk });
      const records = readBack(text, format);
      expect(records.map((each) => each.key)).toEqual(['k7m2q9x4zb', undefined, undefined]);
      expect(records[0]?.values['owners']).toEqual(['Ann', 'Bo']);
      const again = readDataFile(bytes(text), { format, type: risk }).records;
      expect(writeDataFile(again, { format, type: risk })).toBe(text);
    }
  });

  it('writes an empty list of records, and a record with no values', () => {
    expect(writeDataFile([], { format: 'yaml', type: risk })).toBe('[]\n');
    expect(writeDataFile([], { format: 'json', type: risk })).toBe('[]\n');
    expect(writeDataFile([record({})], { format: 'yaml', type: risk })).toBe('- {}\n');
    expect(writeDataFile([], { format: 'csv', type: risk })).toBe(
      'title,cost,insured,owners,note\n',
    );
  });

  it('keeps a value that does not fit its field as it was read, for the checks to report', () => {
    const text = writeDataFile([record({ title: 'Fire', cost: 'a lot', insured: 'maybe' })], {
      format: 'yaml',
      type: risk,
    });
    expect(text).toBe('- title: Fire\n  cost: a lot\n  insured: maybe\n');
  });
});

describe('the keys of an owned data file (ADR 0108)', () => {
  it('gives each record without one a key of its own, never one that is taken', () => {
    let next = 0;
    const generate = (): string => ['k7m2q9x4zb', 'p4c8w2m7ra', 'b2c3d4e5f6'][next++] ?? '';
    const { records, keys } = completeDataRecords(RECORDS, risk, generate);
    expect(keys).toBe(2);
    expect(records.map((each) => each.key)).toEqual(['k7m2q9x4zb', 'p4c8w2m7ra', 'b2c3d4e5f6']);
  });

  it('gives a record the next number of the sequence of its key field', () => {
    const { records, keys } = completeDataRecords(
      [record({ number: 'I-004', title: 'A' }), record({ title: 'B' })],
      numbered,
      () => 'unused',
    );
    expect(keys).toBe(1);
    expect(records[1]?.values.get('number')).toBe('I-005');
  });
});
