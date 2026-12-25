import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VALUE_FORMATS,
  formatDate,
  formatNumber,
  formatValue,
  parseDatePattern,
  type ValueFormats,
} from './value-formats.js';

const DUTCH: ValueFormats = {
  number: { decimal: ',', group: '.' },
  date: 'D-M-YYYY',
  yesNo: ['ja', 'nee'],
  none: 'Geen',
  unit: 'header',
};

describe('the formats of values (ADR 0111)', () => {
  it('write a number with the marks given, and plain by default', () => {
    expect(formatNumber('1234567.25', DUTCH.number)).toBe('1.234.567,25');
    expect(formatNumber('-1234', DUTCH.number)).toBe('-1.234');
    expect(formatNumber('123', DUTCH.number)).toBe('123');
    expect(formatNumber('1234567.25', DEFAULT_VALUE_FORMATS.number)).toBe('1234567.25');
  });

  it('read a date pattern of D, DD, M, MM and YYYY with text between', () => {
    expect(parseDatePattern('D-M-YYYY')).toEqual([
      { kind: 'D' },
      { kind: 'text', text: '-' },
      { kind: 'M' },
      { kind: 'text', text: '-' },
      { kind: 'YYYY' },
    ]);
    expect(parseDatePattern('YY-MM')).toBeUndefined();
    expect(parseDatePattern('DDD')).toBeUndefined();
  });

  it('write a date in its pattern, and a month without the day', () => {
    expect(formatDate('2026-03-07', 'D-M-YYYY')).toBe('7-3-2026');
    expect(formatDate('2026-03-07', 'DD.MM.YYYY')).toBe('07.03.2026');
    expect(formatDate('2026-03-07', DEFAULT_VALUE_FORMATS.date)).toBe('2026-03-07');
    expect(formatDate('2026-03', 'D-M-YYYY')).toBe('3-2026');
    expect(formatDate('2026-03', 'YYYY-MM-DD')).toBe('2026-03');
    expect(formatDate('2026-03', 'MM/DD/YYYY')).toBe('03/2026');
  });

  it('write each type as a view shows it', () => {
    expect(formatValue({ kind: 'yes-no' }, 'yes', DUTCH)).toBe('ja');
    expect(formatValue({ kind: 'yes-no' }, 'no')).toBe('no');
    expect(formatValue({ kind: 'list', of: { kind: 'number' } }, ['1000', '2.5'], DUTCH)).toBe(
      '1.000, 2,5',
    );
    expect(formatValue({ kind: 'date', month: true }, '2026-12', DUTCH)).toBe('12-2026');
    const titles = (type: string, key: string) =>
      type === 'adr' && key === '0108' ? 'Record types' : undefined;
    expect(formatValue({ kind: 'reference', to: 'adr' }, '0108', DUTCH, titles)).toBe(
      'Record types',
    );
    expect(formatValue({ kind: 'reference', to: 'adr' }, '0001', DUTCH, titles)).toBe('0001');
    expect(formatValue({ kind: 'rich-text' }, 'Some **bold**')).toBe('Some **bold**');
  });
});
