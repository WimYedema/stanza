import { describe, expect, it } from 'vitest';
import type { RecordFieldType } from './record-types.js';
import { isEmptyValue, readFieldValue, type RawValue } from './record-values.js';

const ok = (type: RecordFieldType, raw: RawValue) => {
  const read = readFieldValue(type, raw);
  return read.ok ? read.value : undefined;
};
const code = (type: RecordFieldType, raw: RawValue) => {
  const read = readFieldValue(type, raw);
  return read.ok ? undefined : read.problem.code;
};

describe('isEmptyValue', () => {
  it('counts absent, null, blank text and empty lists as empty', () => {
    expect(isEmptyValue(undefined)).toBe(true);
    expect(isEmptyValue(null)).toBe(true);
    expect(isEmptyValue('  ')).toBe(true);
    expect(isEmptyValue([])).toBe(true);
    expect(isEmptyValue(0)).toBe(false);
    expect(isEmptyValue(false)).toBe(false);
  });
});

describe('readFieldValue', () => {
  it('reads text as one trimmed line', () => {
    expect(ok({ kind: 'text' }, ' Pump 1 ')).toBe('Pump 1');
    expect(code({ kind: 'text' }, 'a\nb')).toBe('field-type-mismatch');
    expect(code({ kind: 'text' }, 12)).toBe('field-type-mismatch');
  });

  it('keeps rich text as Markdown over several lines', () => {
    expect(ok({ kind: 'rich-text' }, '**Bold**\n\n- item')).toBe('**Bold**\n\n- item');
  });

  it('reads numbers in digits with a point, from text or JSON', () => {
    expect(ok({ kind: 'number' }, '1234.5')).toBe('1234.5');
    expect(ok({ kind: 'number' }, '-3')).toBe('-3');
    expect(ok({ kind: 'number' }, 42)).toBe('42');
    expect(ok({ kind: 'number' }, 0.25)).toBe('0.25');
    expect(code({ kind: 'number' }, '1,5')).toBe('field-type-mismatch');
    expect(code({ kind: 'number' }, '1 234')).toBe('field-type-mismatch');
    expect(code({ kind: 'number' }, 1e21)).toBe('field-type-mismatch');
    expect(code({ kind: 'number' }, Number.NaN)).toBe('field-type-mismatch');
  });

  it('matches a choice exactly', () => {
    const choice: RecordFieldType = { kind: 'choice', values: ['low', 'medium', 'high'] };
    expect(ok(choice, 'medium')).toBe('medium');
    expect(code(choice, 'Medium')).toBe('value-not-allowed');
    expect(code(choice, 3)).toBe('field-type-mismatch');
  });

  it('reads real dates, and months when the field allows them', () => {
    const date: RecordFieldType = { kind: 'date', month: false };
    const month: RecordFieldType = { kind: 'date', month: true };
    expect(ok(date, '2026-12-04')).toBe('2026-12-04');
    expect(ok(date, '2024-02-29')).toBe('2024-02-29');
    expect(code(date, '2026-02-29')).toBe('field-type-mismatch');
    expect(code(date, '2026-13-01')).toBe('field-type-mismatch');
    expect(code(date, '4-12-2026')).toBe('field-type-mismatch');
    expect(code(date, '2026-12')).toBe('field-type-mismatch');
    expect(ok(month, '2026-12')).toBe('2026-12');
    expect(ok(month, '2026-12-04')).toBe('2026-12-04');
    expect(code(month, '2026-00')).toBe('field-type-mismatch');
  });

  it('reads yes and no from text and booleans', () => {
    expect(ok({ kind: 'yes-no' }, 'yes')).toBe('yes');
    expect(ok({ kind: 'yes-no' }, false)).toBe('no');
    expect(code({ kind: 'yes-no' }, 'Yes')).toBe('field-type-mismatch');
    expect(code({ kind: 'yes-no' }, 'true')).toBe('field-type-mismatch');
  });

  it('reads a reference as the text of a key', () => {
    const reference: RecordFieldType = { kind: 'reference', to: 'risk' };
    expect(ok(reference, ' r7k2 ')).toBe('r7k2');
    expect(ok(reference, 108)).toBe('108');
    expect(code(reference, true)).toBe('field-type-mismatch');
  });

  it('reads a list item by item, leaving out empty items', () => {
    const list: RecordFieldType = { kind: 'list', of: { kind: 'number' } };
    expect(ok(list, ['1', 2, ''])).toEqual(['1', '2']);
    expect(code(list, '1, 2')).toBe('field-type-mismatch');
    expect(code(list, ['1', 'x'])).toBe('field-type-mismatch');
    expect(code({ kind: 'text' }, ['a'])).toBe('field-type-mismatch');
    expect(code({ kind: 'list', of: { kind: 'text' } }, [['a']])).toBe('field-type-mismatch');
  });
});
