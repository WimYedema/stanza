import { describe, expect, it } from 'vitest';
import { groupByFile } from './diagnostics.js';

describe('groupByFile', () => {
  it('groups by file, makes lines zero-based and adds the path of the problem', () => {
    const grouped = groupByFile([
      { file: 'a.k.md', severity: 'error', code: 'x', message: 'Bad.', line: 8 },
      { file: 'b.k.md', severity: 'warning', code: 'y', message: 'Meh.', path: 'blocks[1]' },
      { file: 'a.k.md', severity: 'warning', code: 'z', message: 'Hm.', line: 1 },
    ]);
    expect([...grouped.keys()]).toEqual(['a.k.md', 'b.k.md']);
    expect(grouped.get('a.k.md')).toEqual([
      { file: 'a.k.md', line: 7, severity: 'error', code: 'x', message: 'Bad.' },
      { file: 'a.k.md', line: 0, severity: 'warning', code: 'z', message: 'Hm.' },
    ]);
    expect(grouped.get('b.k.md')).toEqual([
      {
        file: 'b.k.md',
        line: undefined,
        severity: 'warning',
        code: 'y',
        message: 'Meh. [blocks[1]]',
      },
    ]);
  });

  it('is empty for no diagnostics', () => {
    expect(groupByFile([]).size).toBe(0);
  });
});
