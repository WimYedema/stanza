import { describe, expect, it } from 'vitest';
import { mergedText } from './merged-text.js';

describe('typing joined with a text from outside (B-509)', () => {
  const BASE = 'a\n\nb\n\nc\n';

  it('keeps both when they changed other lines, in either order', () => {
    expect(mergedText(BASE, 'a1\n\nb\n\nc\n', 'a\n\nb\n\nnew\n\nc\n')).toBe(
      'a1\n\nb\n\nnew\n\nc\n',
    );
    expect(mergedText(BASE, 'a\n\nb\n\nc1\n', 'b\n\nc\n')).toBe('b\n\nc1\n');
  });

  it('gives nothing when they changed the same lines, or lines beside each other', () => {
    expect(mergedText(BASE, 'a1\n\nb\n\nc\n', 'a2\n\nb\n\nc\n')).toBeUndefined();
    expect(mergedText('a\nb\n', 'a1\nb\n', 'a\nb1\n')).toBeUndefined();
  });
});
