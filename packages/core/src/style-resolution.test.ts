import { describe, expect, it } from 'vitest';
import type { StyleName } from './style-name.js';
import { inheritanceChain, propertyState, styleLineage } from './style-resolution.js';

interface Style {
  readonly basedOn?: StyleName;
  readonly size?: number;
  readonly strong?: { readonly bold: boolean } | null;
}

const name = (value: string): StyleName => value as StyleName;

const styles = new Map<StyleName, Style>([
  [name('body'), { size: 11, strong: { bold: true } }],
  [name('heading-1'), { basedOn: name('body'), size: 18, strong: null }],
  [name('heading-2'), { basedOn: name('heading-1') }],
  [name('orphan'), { basedOn: name('missing'), size: 9 }],
  [name('loop-a'), { basedOn: name('loop-b'), size: 1 }],
  [name('loop-b'), { basedOn: name('loop-a') }],
]);

const names = (lineage: readonly { readonly name: StyleName }[]): readonly string[] =>
  lineage.map((entry) => entry.name);

describe('styleLineage', () => {
  it('lists the style and its bases, nearest first', () => {
    expect(names(styleLineage(styles, name('heading-2')))).toEqual([
      'heading-2',
      'heading-1',
      'body',
    ]);
  });

  it('stops before a base that is not a style', () => {
    expect(names(styleLineage(styles, name('orphan')))).toEqual(['orphan']);
  });

  it('stops at a cycle instead of failing', () => {
    expect(names(styleLineage(styles, name('loop-a')))).toEqual(['loop-a', 'loop-b']);
  });

  it('is empty for an unknown style', () => {
    expect(styleLineage(styles, name('missing'))).toEqual([]);
  });

  it('agrees with inheritanceChain, which lists root first, where that succeeds', () => {
    const chain = inheritanceChain(styles, name('heading-2'));
    if (!chain.ok) throw new Error('Expected a chain.');
    expect(styleLineage(styles, name('heading-2')).map((entry) => entry.style)).toEqual(
      [...chain.chain].reverse(),
    );
  });
});

describe('propertyState', () => {
  const size = (style: Style): number | undefined => style.size;
  const strong = (style: Style): Style['strong'] => style.strong;

  it('has what the style sets and what its nearest base sets', () => {
    expect(propertyState(styles, name('heading-1'), size)).toEqual({
      own: 18,
      inherited: { value: 11, from: 'body' },
    });
  });

  it('skips bases that set nothing', () => {
    expect(propertyState(styles, name('heading-2'), size)).toEqual({
      own: undefined,
      inherited: { value: 18, from: 'heading-1' },
    });
  });

  it('counts null as a value, as a variant switched off', () => {
    expect(propertyState(styles, name('heading-2'), strong)).toEqual({
      own: undefined,
      inherited: { value: null, from: 'heading-1' },
    });
  });

  it('has nothing inherited for a root style', () => {
    expect(propertyState(styles, name('body'), size)).toEqual({ own: 11, inherited: undefined });
  });

  it('ends at a missing base or a cycle', () => {
    expect(propertyState(styles, name('orphan'), strong)).toEqual({
      own: undefined,
      inherited: undefined,
    });
    expect(propertyState(styles, name('loop-b'), size)).toEqual({
      own: undefined,
      inherited: { value: 1, from: 'loop-a' },
    });
  });

  it('has nothing for an unknown style', () => {
    expect(propertyState(styles, name('missing'), size)).toEqual({
      own: undefined,
      inherited: undefined,
    });
  });
});
