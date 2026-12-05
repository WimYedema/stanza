import { describe, expect, it } from 'vitest';
import { readViewBlock } from './view-block.js';

describe('the body of a stanza-view block (ADR 0111)', () => {
  it('is read from YAML, in flow or block style', () => {
    const read = readViewBlock(
      'data: risks\nfields: [title, likelihood]\nfilter: { status: open }\nsort:\n  - -likelihood\n  - title\n',
    );
    expect(read.diagnostics).toEqual([]);
    expect(read.view).toEqual({
      data: 'risks',
      layout: 'grid',
      fields: ['title', 'likelihood'],
      filter: [{ field: 'status', values: ['open'] }],
      sort: [
        { field: 'likelihood', descending: true },
        { field: 'title', descending: false },
      ],
    });
  });

  it('keeps a key written as digits as it is written', () => {
    expect(readViewBlock('data: adrs\nlayout: key-value\nkey: 0108\n').view?.key).toBe('0108');
    expect(readViewBlock("data: adrs\nlayout: key-value\nkey: '0108'\n").view?.key).toBe('0108');
  });

  it('reports a body that is not YAML, or empty, as invalid-view', () => {
    const broken = readViewBlock('data: [risks\n');
    expect(broken.view).toBeUndefined();
    expect(broken.diagnostics.map((d) => d.code)).toEqual(['invalid-view']);
    expect(readViewBlock('').diagnostics.map((d) => d.code)).toEqual(['invalid-view']);
  });
});
