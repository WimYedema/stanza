import { describe, expect, it } from 'vitest';
import { isLaterVersion, newHintKinds } from './hint-versions.js';

describe('the kinds of hint new since a version (ADR 0152)', () => {
  it('compares versions by their numbers', () => {
    expect(isLaterVersion('0.7.0', '0.6.0')).toBe(true);
    expect(isLaterVersion('0.10.0', '0.9.1')).toBe(true);
    expect(isLaterVersion('0.7.0', '0.7.0')).toBe(false);
    expect(isLaterVersion('0.7.0-beta.1', '0.7.0')).toBe(false);
  });

  it('gives the kinds that came after the version that last opened the document', () => {
    expect(newHintKinds('0.6.0', '0.7.0')).toEqual([
      'typed-title',
      'typed-properties',
      'no-title-matter',
      'table-data',
    ]);
    expect(newHintKinds('0.7.0', '0.7.1')).toEqual([]);
    expect(newHintKinds('0.6.0', '0.6.5')).toEqual([]);
  });
});
