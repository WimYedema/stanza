import { describe, expect, it } from 'vitest';
import { slotParts, slotSource } from './slot-source.js';
import { parseStylesheet } from './stylesheet.js';

describe('slotSource', () => {
  it('writes the text of a slot as it is read, with tokens and fields as links', () => {
    for (const text of [
      'Page [1](keimeno:page) of [1](keimeno:pages)',
      '[](keimeno:title)',
      'Draft [v?](keimeno:version) by [](keimeno:field:reviewers)',
      'just text',
    ]) {
      const sheet = parseStylesheet(
        `keimeno-format: 1\npage-templates:\n  page:\n    header:\n      left: '${text}'\n`,
      ).stylesheet;
      const parts = sheet.pageTemplates.get('page' as never)?.header?.left ?? [];
      expect(slotSource(parts)).toBe(text);
    }
  });

  it('reads a text into its parts, and leaves a link that is no value as text', () => {
    const unknown: string[] = [];
    const text = 'By [A](keimeno:authors) [x](keimeno:nobody) [](keimeno:field:client)';
    const parts = slotParts(text, (name) => unknown.push(name));
    expect(parts).toEqual([
      { kind: 'text', text: 'By ' },
      { kind: 'token', token: 'authors', label: 'A' },
      { kind: 'text', text: ' [x](keimeno:nobody) ' },
      { kind: 'field', name: 'client', label: '' },
    ]);
    expect(unknown).toEqual(['nobody']);
    expect(slotSource(parts)).toBe(text);
  });

  it('writes nothing for an empty slot', () => {
    expect(slotSource([])).toBe('');
  });
});
