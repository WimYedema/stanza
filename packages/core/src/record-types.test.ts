import { describe, expect, it } from 'vitest';
import {
  defaultLabel,
  metadataRecordType,
  nextInSequence,
  parseSequence,
  recordKeyFromRandomBytes,
  sequenceNumber,
  validateRecordTypes,
  type RecordField,
  type RecordType,
} from './record-types.js';

const text = (name: string, extra: Partial<RecordField> = {}): RecordField => ({
  name,
  label: defaultLabel(name),
  type: { kind: 'text' },
  required: false,
  ...extra,
});

const problems = (types: readonly RecordType[]) =>
  validateRecordTypes(types).map((d) => [d.code, d.path]);

describe('defaultLabel', () => {
  it('gives the name a capital', () => {
    expect(defaultLabel('owner')).toBe('Owner');
  });
});

describe('metadataRecordType', () => {
  it('reads string as text and list as a list of text', () => {
    const type = metadataRecordType(
      new Map([
        ['project', { type: 'string', required: true, label: 'Project' }],
        ['tags', { type: 'list', required: false }],
      ]),
    );
    expect(type.name).toBe('metadata-fields');
    expect(type.fields).toEqual([
      { name: 'project', label: 'Project', type: { kind: 'text' }, required: true },
      {
        name: 'tags',
        label: 'Tags',
        type: { kind: 'list', of: { kind: 'text' } },
        required: false,
      },
    ]);
  });
});

describe('sequences', () => {
  it('reads a prefix and the least number of digits', () => {
    expect(parseSequence('0000')).toEqual({ prefix: '', digits: 4 });
    expect(parseSequence('S-0')).toEqual({ prefix: 'S-', digits: 1 });
    expect(parseSequence('D-000')).toEqual({ prefix: 'D-', digits: 3 });
    expect(parseSequence('A0-00')).toEqual({ prefix: 'A0-', digits: 2 });
    expect(parseSequence('S-1')).toBeUndefined();
    expect(parseSequence('')).toBeUndefined();
  });

  it('reads the number of a key that follows the sequence', () => {
    const adr = { prefix: '', digits: 4 };
    expect(sequenceNumber(adr, '0108')).toBe(108);
    expect(sequenceNumber(adr, '12345')).toBe(12345);
    expect(sequenceNumber(adr, '108')).toBeUndefined();
    expect(sequenceNumber({ prefix: 'S-', digits: 1 }, 'S-42')).toBe(42);
    expect(sequenceNumber({ prefix: 'S-', digits: 1 }, 'T-42')).toBeUndefined();
  });

  it('gives the highest number plus one, padded, keeping gaps', () => {
    expect(nextInSequence({ prefix: '', digits: 4 }, ['0001', '0108', '0050'])).toBe('0109');
    expect(nextInSequence({ prefix: 'D-', digits: 3 }, ['D-018', 'x', 'D-3'])).toBe('D-019');
    expect(nextInSequence({ prefix: 'S-', digits: 1 }, [])).toBe('S-1');
    expect(nextInSequence({ prefix: '', digits: 2 }, ['99'])).toBe('100');
  });
});

describe('recordKeyFromRandomBytes', () => {
  it('makes a key as an ID is made', () => {
    expect(recordKeyFromRandomBytes(new Uint8Array(10))).toBe('0000000000');
    expect(recordKeyFromRandomBytes(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 31]))).toBe(
      '123456789z',
    );
  });
});

describe('validateRecordTypes', () => {
  const risk: RecordType = {
    name: 'risk',
    label: 'Risk',
    fields: [
      text('title', { required: true }),
      {
        name: 'likelihood',
        label: 'Likelihood',
        type: { kind: 'choice', values: ['low', 'high'] },
        required: false,
      },
    ],
  };

  it('accepts a sound type', () => {
    expect(problems([risk])).toEqual([]);
  });

  it('refuses bad names and the reserved name key', () => {
    expect(
      problems([{ name: 'Risk', label: 'R', fields: [text('key'), text('Owner'), text('a')] }]),
    ).toEqual([
      ['invalid-record-type', 'record-types.Risk'],
      ['invalid-record-type', 'record-types.Risk.fields.key'],
      ['invalid-record-type', 'record-types.Risk.fields.Owner'],
    ]);
  });

  it('refuses a type without fields and a field twice', () => {
    expect(problems([{ name: 'a', label: 'A', fields: [] }])).toEqual([
      ['invalid-record-type', 'record-types.a.fields'],
    ]);
    expect(problems([{ name: 'a', label: 'A', fields: [text('x'), text('x')] }])).toEqual([
      ['invalid-record-type', 'record-types.a.fields.x'],
    ]);
  });

  it('refuses a choice without values or with a value twice', () => {
    const choice = (values: string[]): RecordType => ({
      name: 'a',
      label: 'A',
      fields: [{ name: 'c', label: 'C', type: { kind: 'choice', values }, required: false }],
    });
    expect(problems([choice([])])).toEqual([['invalid-record-type', 'record-types.a.fields.c']]);
    expect(problems([choice(['x', 'x'])])).toEqual([
      ['invalid-record-type', 'record-types.a.fields.c'],
    ]);
  });

  it('refuses a reference, or a list of them, to no record type', () => {
    const action: RecordType = {
      name: 'action',
      label: 'Action',
      fields: [
        { name: 'risk', label: 'Risk', type: { kind: 'reference', to: 'risk' }, required: false },
        {
          name: 'others',
          label: 'Others',
          type: { kind: 'list', of: { kind: 'reference', to: 'nothing' } },
          required: false,
        },
      ],
    };
    expect(problems([risk, action])).toEqual([
      ['invalid-record-type', 'record-types.action.fields.others'],
    ]);
  });

  it('checks the key and its sequence', () => {
    expect(problems([{ ...risk, key: 'number' }])).toEqual([
      ['invalid-record-type', 'record-types.risk.key'],
    ]);
    expect(
      problems([
        {
          name: 'a',
          label: 'A',
          key: 'body',
          fields: [{ name: 'body', label: 'B', type: { kind: 'rich-text' }, required: true }],
        },
      ]),
    ).toEqual([['invalid-record-type', 'record-types.a.key']]);
    expect(
      problems([{ name: 'a', label: 'A', key: 'n', fields: [text('n', { sequence: '0000' })] }]),
    ).toEqual([]);
    expect(
      problems([{ name: 'a', label: 'A', key: 'n', fields: [text('n', { sequence: 'N-1' })] }]),
    ).toEqual([['invalid-record-type', 'record-types.a.fields.n']]);
    expect(
      problems([{ name: 'a', label: 'A', fields: [text('n', { sequence: '0000' })] }]),
    ).toEqual([['invalid-record-type', 'record-types.a.fields.n']]);
  });
});
