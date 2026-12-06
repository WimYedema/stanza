import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { RecordType } from '@stanza/core';
import { parseProject } from '@stanza/format';
import {
  addRecord,
  editRecordValue,
  recordChangeCount,
  removeRecord,
  type OwnedFile,
} from './record-edit.js';

const example = (path: string): string =>
  readFileSync(
    new URL(`../../../../examples/risk-register/${path}`, import.meta.url),
    'utf8',
  ).replaceAll('\r\n', '\n');

const RISKS = example('data/risks.yaml');
const RISK = parseProject(example('stanza.yaml')).settings.recordTypes?.find(
  (type) => type.name === 'risk',
);
if (RISK === undefined) throw new Error('No type risk.');
const FILE: OwnedFile = { path: 'data/risks.yaml', format: 'yaml', type: RISK };

const ok = (result: ReturnType<typeof editRecordValue>): string => {
  if (!result.ok) throw new Error(result.message);
  return result.text;
};

describe('editRecordValue', () => {
  it('sets a value of one record and writes the file in its normal form', () => {
    const text = ok(editRecordValue(RISKS, FILE, 2, 'status', 'mitigated'));
    const before = RISKS.split('\n');
    const after = text.split('\n');
    expect(after).toHaveLength(before.length);
    const changed = after.flatMap((line, index) =>
      line === before[index] ? [] : [`${before[index] ?? ''} -> ${line}`],
    );
    expect(changed).toEqual(['  status: open ->   status: mitigated']);
  });

  it('writes a value in its canonical form, and removes an empty one', () => {
    const number = ok(editRecordValue(RISKS, FILE, 1, 'cost', ' 30000 '));
    expect(number).toContain('  cost: 30000\n');
    const yes = ok(editRecordValue(RISKS, FILE, 2, 'insured', 'yes'));
    expect(yes.split('- number: R-003')[0]).toContain('  insured: true\n');
    const removed = ok(editRecordValue(RISKS, FILE, 1, 'mitigation', ''));
    expect(removed).not.toContain('Raise the threshold');
  });

  it('keeps a value that does not fit, for the checks to report', () => {
    const text = ok(editRecordValue(RISKS, FILE, 1, 'status', 'wilted'));
    expect(text).toContain('  status: wilted\n');
  });

  it('refuses a field the type does not have, a record that is not there, a broken file', () => {
    const refused = (result: ReturnType<typeof editRecordValue>): string =>
      result.ok ? '' : result.message;
    expect(refused(editRecordValue(RISKS, FILE, 1, 'colour', 'red'))).toBe(
      'risk has no field "colour".',
    );
    expect(refused(editRecordValue(RISKS, FILE, 9, 'status', 'open'))).toBe(
      'data/risks.yaml has no record 9.',
    );
    expect(refused(editRecordValue('- number: [a: {b: 1}]\n', FILE, 1, 'status', 'open'))).toMatch(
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
    const text = ok(editRecordValue('name,tags\nAnn,\n', file, 1, 'tags', ['a', ' ', 'b ']));
    expect(text).toBe('name,tags\nAnn,"a, b"\n');
  });
});

describe('removeRecord', () => {
  it('removes one record and keeps the others in their order', () => {
    const result = removeRecord(RISKS, FILE, 2);
    if (!result.ok) throw new Error(result.message);
    expect(result.text).not.toContain('R-002');
    expect([...result.text.matchAll(/^- number: (.*)$/gm)].map((match) => match[1])).toEqual([
      'R-001',
      'R-003',
      'R-004',
    ]);
    expect(removeRecord(RISKS, FILE, 5)).toEqual({
      ok: false,
      message: 'data/risks.yaml has no record 5.',
    });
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
  const text = (result: ReturnType<typeof editRecordValue>): string => {
    if (!result.ok) throw new Error(result.message);
    return result.text;
  };

  it('counts each record changed, added or removed once', () => {
    expect(recordChangeCount(RISKS, RISKS, FILE)).toBe(0);
    const one = text(editRecordValue(RISKS, FILE, 2, 'status', 'closed'));
    expect(recordChangeCount(RISKS, one, FILE)).toBe(1);
    const same = text(editRecordValue(one, FILE, 2, 'cost', '1'));
    expect(recordChangeCount(RISKS, same, FILE)).toBe(1);
    const two = text(editRecordValue(same, FILE, 1, 'status', 'closed'));
    expect(recordChangeCount(RISKS, two, FILE)).toBe(2);
    const added = text(addRecord(RISKS, FILE, () => 'unused0000'));
    expect(recordChangeCount(RISKS, added, FILE)).toBe(1);
    // Records are compared by place: removing the last counts once.
    expect(recordChangeCount(RISKS, text(removeRecord(RISKS, FILE, 4)), FILE)).toBe(1);
  });

  it('counts a change of the layout alone, or a text that cannot be read, as one', () => {
    expect(recordChangeCount(RISKS, `${RISKS}\n`, FILE)).toBe(1);
    expect(recordChangeCount(RISKS, '- [a: {b: 1}]\n', FILE)).toBe(1);
  });
});
