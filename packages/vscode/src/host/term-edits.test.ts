import { describe, expect, it, vi } from 'vitest';
import { withoutLinks } from './term-edits.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const text = (body: string) => `---\nkeimeno-format: 1\ntitle: "Report"\n---\n\n${body}\n`;

describe('the Undo of Define term (ADR 0159)', () => {
  it('takes the reference to the term off and keeps its text', () => {
    const href = 'terms.k.md#tm1a2b3c4d/weir';
    expect(withoutLinks(text(`A [weir](${href}) and a [pump](other.k.md).`), href)).toBe(
      text('A weir and a [pump](other.k.md).'),
    );
  });

  it('changes nothing without such a reference, or in a document not in canonical form', () => {
    expect(withoutLinks(text('No term.'), '#x')).toBeUndefined();
    expect(withoutLinks(`${text('A [weir](#x).')}\n\n`, '#x')).toBeUndefined();
  });
});
