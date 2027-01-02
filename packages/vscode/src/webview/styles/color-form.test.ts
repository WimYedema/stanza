import { describe, expect, it } from 'vitest';
import { freeName, hexFrom, nameFrom } from './color-form.js';

describe('the name and the code of a new color (ADR 0205)', () => {
  it.each([
    ['Warning background', 'warning-background'],
    ['  Crème brûlée! ', 'creme-brulee'],
    ['2nd blue', 'color-2nd-blue'],
    ['***', undefined],
  ])('makes a name of %j', (typed, name) => {
    expect(nameFrom(typed)).toBe(name);
  });

  it('numbers a name that is taken', () => {
    expect(freeName('sand', new Set())).toBe('sand');
    expect(freeName('sand', new Set(['sand', 'sand-2']))).toBe('sand-3');
  });

  it('takes a hex code with or without #, and nothing else', () => {
    expect(hexFrom(' 2e75b6 ')).toBe('#2E75B6');
    expect(hexFrom('#2E75B6')).toBe('#2E75B6');
    for (const wrong of ['', '#fff', 'blue', '#2E75B6FF']) expect(hexFrom(wrong)).toBeUndefined();
  });
});
