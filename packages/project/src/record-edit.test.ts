import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { RecordType } from '@stanza/core';
import { parseProject } from '@stanza/format';
import {
  addRecord,
  recordChangeCount,
  removeRecord,
  setRecordField,
  type OwnedFile,
  type ShownRecord,
} from './index.js';

const example = (path: string): string =>
  readFileSync(
    new URL(`../../../examples/risk-register/${path}`, import.meta.url),
    'utf8',
  ).replaceAll('\r\n', '\n');

const RISKS = example('data/risks.yaml');
const RISK = parseProject(example('stanza.yaml')).settings.recordTypes?.find(
  (type) => type.name === 'risk',
);
if (RISK === undefined) throw new Error('No type risk.');
const FILE: OwnedFile = { path: 'data/risks.yaml', format: 'yaml', type: RISK };

/** A risk of the example as the caller last read it. */
const risk = (place: number): ShownRecord => ({ key: `R-00${String(place)}`, place, of: 4 });

const ok = (result: ReturnType<typeof setRecordField>): string => {
  if (!result.ok) throw new Error(result.message);
  return result.text;
};

describe('setRecordField', () => {
  it('sets a value of one record and writes the file in its normal form', () => {
    const text = ok(
      setRecordField(RISKS, FILE, { record: risk(2), field: 'status', value: 'mitigated' }),
    );
    const before = RISKS.split('\n');
    const after = text.split('\n');
    expect(after).toHaveLength(before.length);
    const changed = after.flatMap((line, index) =>
      line === before[index] ? [] : [`${before[index] ?? ''} -> ${line}`],
    );
    expect(changed).toEqual(['  status: open ->   status: mitigated']);
  });

  it('writes a value in its canonical form, and removes an empty one', () => {
    const number = ok(
      setRecordField(RISKS, FILE, { record: risk(1), field: 'cost', value: ' 30000 ' }),
    );
    expect(number).toContain('  cost: 30000\n');
    const yes = ok(
      setRecordField(RISKS, FILE, { record: risk(2), field: 'insured', value: 'yes' }),
    );
    expect(yes.split('- number: R-003')[0]).toContain('  insured: true\n');
    const removed = ok(
      setRecordField(RISKS, FILE, { record: risk(1), field: 'mitigation', value: '' }),
    );
    expect(removed).not.toContain('Raise the threshold');
  });

  it('keeps a value that does not fit, for the checks to report', () => {
    const text = ok(
      setRecordField(RISKS, FILE, { record: risk(1), field: 'status', value: 'wilted' }),
    );
    expect(text).toContain('  status: wilted\n');
  });

  it('refuses a field the type does not have, a record that is not there, a broken file', () => {
    const refused = (result: ReturnType<typeof setRecordField>): string =>
      result.ok ? '' : result.message;
    expect(
      refused(setRecordField(RISKS, FILE, { record: risk(1), field: 'colour', value: 'red' })),
    ).toBe('risk has no field "colour".');
    expect(
      refused(setRecordField(RISKS, FILE, { record: risk(9), field: 'status', value: 'open' })),
    ).toBe('data/risks.yaml has no record R-009 any more, so nothing was changed.');
    expect(
      refused(
        setRecordField('- number: [a: {b: 1}]\n', FILE, {
          record: risk(1),
          field: 'status',
          value: 'open',
        }),
      ),
    ).toMatch(
      /^data\/risks\.yaml cannot be read whole, so it is not written: .* Fix it as text first\.$/,
    );
  });

  it('writes a list in a CSV file as its items joined', () => {
    const type: RecordType = {
      name: 'person',
      label: 'Person',
      fields: [
        { name: 'name', label: 'Name', type: { kind: 'text' }, required: true },
        {
          name: 'tags',
          label: 'Tags',
          type: { kind: 'list', of: { kind: 'text' } },
          required: false,
        },
      ],
    };
    const file: OwnedFile = { path: 'people.csv', format: 'csv', type };
    const text = ok(
      setRecordField('name,tags\nAnn,\n', file, {
        record: { place: 1, of: 1 },
        field: 'tags',
        value: ['a', ' ', 'b '],
      }),
    );
    expect(text).toBe('name,tags\nAnn,"a, b"\n');
  });
});

describe('removeRecord', () => {
  it('removes one record and keeps the others in their order', () => {
    const result = removeRecord(RISKS, FILE, risk(2));
    if (!result.ok) throw new Error(result.message);
    expect(result.text).not.toContain('R-002');
    expect([...result.text.matchAll(/^- number: (.*)$/gm)].map((match) => match[1])).toEqual([
      'R-001',
      'R-003',
      'R-004',
    ]);
    expect(removeRecord(RISKS, FILE, risk(5))).toEqual({
      ok: false,
      message: 'data/risks.yaml has no record R-005 any more, so nothing was changed.',
    });
  });
});

describe('a record that moved since the caller read it (B-467)', () => {
  const numbers = (text: string): string[] =>
    [...text.matchAll(/^- number: (.*)$/gm)].map((match) => match[1] ?? '');

  it('is found by its key: the record edited or removed is the one that was meant', () => {
    const without = ok(removeRecord(RISKS, FILE, risk(1)));
    // The caller still has R-002 at place 2, where R-003 is by now.
    const edited = ok(
      setRecordField(without, FILE, { record: risk(2), field: 'status', value: 'closed' }),
    );
    expect(edited.split('- number: R-003')[0]).toContain('  status: closed\n');
    expect(edited.split('- number: R-003')[1]).not.toContain('closed');
    expect(numbers(ok(removeRecord(without, FILE, risk(2))))).toEqual(['R-003', 'R-004']);
  });

  it('is refused when it is gone', () => {
    const without = ok(removeRecord(RISKS, FILE, risk(2)));
    expect(removeRecord(without, FILE, risk(2))).toEqual({
      ok: false,
      message: 'data/risks.yaml has no record R-002 any more, so nothing was changed.',
    });
  });

  it('is found by its place when its key names no one record, unless records came or went', () => {
    const file: OwnedFile = { ...FILE, path: 'risks.yaml' };
    const changed =
      'The records of risks.yaml changed in the meantime, so nothing was changed. Try again.';
    const twice = '- number: R-001\n  title: A\n- number: R-001\n  title: B\n';
    const second = { key: 'R-001', place: 2, of: 2 };
    expect(ok(removeRecord(twice, file, second))).toBe('- number: R-001\n  title: A\n');
    const thrice = `${twice}- number: R-001\n  title: C\n`;
    expect(removeRecord(thrice, file, second)).toEqual({ ok: false, message: changed });
    const none = '- title: A\n- title: B\n';
    expect(ok(removeRecord(none, file, { place: 2, of: 2 }))).toBe('- title: A\n');
    expect(removeRecord(none, file, { place: 2, of: 3 })).toEqual({ ok: false, message: changed });
  });
});

describe('addRecord', () => {
  it('adds a record at the end with the next number of the sequence', () => {
    const result = addRecord(RISKS, FILE, () => 'unused0000');
    if (!result.ok) throw new Error(result.message);
    expect(result.place).toBe(5);
    expect(result.text.startsWith(RISKS)).toBe(true);
    expect(result.text.slice(RISKS.length)).toBe('- number: R-005\n');
  });

  it("gives a record a key of Stanza's own when the type has no key field", () => {
    const type: RecordType = {
      name: 'note',
      label: 'Note',
      fields: [{ name: 'text', label: 'Text', type: { kind: 'text' }, required: false }],
    };
    const file: OwnedFile = { path: 'notes.json', format: 'json', type };
    const result = addRecord('[]\n', file, () => 'k000000001');
    expect(result.ok && result.text).toBe('[\n  {\n    "key": "k000000001"\n  }\n]\n');
  });
});

describe('recordChangeCount', () => {
  const text = (result: ReturnType<typeof setRecordField>): string => {
    if (!result.ok) throw new Error(result.message);
    return result.text;
  };

  it('counts each record changed, added or removed once', () => {
    expect(recordChangeCount(RISKS, RISKS, FILE)).toBe(0);
    const one = text(
      setRecordField(RISKS, FILE, { record: risk(2), field: 'status', value: 'closed' }),
    );
    expect(recordChangeCount(RISKS, one, FILE)).toBe(1);
    const same = text(setRecordField(one, FILE, { record: risk(2), field: 'cost', value: '1' }));
    expect(recordChangeCount(RISKS, same, FILE)).toBe(1);
    const two = text(
      setRecordField(same, FILE, { record: risk(1), field: 'status', value: 'closed' }),
    );
    expect(recordChangeCount(RISKS, two, FILE)).toBe(2);
    const added = text(addRecord(RISKS, FILE, () => 'unused0000'));
    expect(recordChangeCount(RISKS, added, FILE)).toBe(1);
    // Records are compared by place: removing the last counts once.
    expect(recordChangeCount(RISKS, text(removeRecord(RISKS, FILE, risk(4))), FILE)).toBe(1);
  });

  it('counts a change of the layout alone, or a text that cannot be read, as one', () => {
    expect(recordChangeCount(RISKS, `${RISKS}\n`, FILE)).toBe(1);
    expect(recordChangeCount(RISKS, '- [a: {b: 1}]\n', FILE)).toBe(1);
  });
});
