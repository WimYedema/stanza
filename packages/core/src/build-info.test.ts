import { describe, expect, it } from 'vitest';
import { gitVersion, type GitBuildState } from './build-info.js';
import type { DocumentMeta } from './document.js';
import { slotValue } from './slot-values.js';

const state = (over: Partial<GitBuildState> = {}): GitBuildState => ({
  tags: [],
  earlierTags: [],
  changed: false,
  ...over,
});

describe('gitVersion (ADR 0153)', () => {
  it('is the tag on the commit, without its v, when nothing is changed', () => {
    expect(gitVersion(state({ tags: ['v1.2.0'] }))).toBe('1.2.0');
    expect(gitVersion(state({ tags: ['release', '2.0', '1.9'] }))).toBe('2.0');
    expect(gitVersion(state({ tags: ['v1.10', 'v1.9'] }))).toBe('1.10');
  });

  it('is the last tag and draft after it, or with changes', () => {
    expect(gitVersion(state({ earlierTags: ['nightly', 'v1.1', 'v1.0'] }))).toBe('1.1 draft');
    expect(gitVersion(state({ tags: ['v1.2'], changed: true }))).toBe('1.2 draft');
  });

  it('is draft with no tag that is a version', () => {
    expect(gitVersion(state({ tags: ['release'], earlierTags: ['latest'] }))).toBe('draft');
  });
});

describe('the tokens of the build (ADR 0153)', () => {
  const token = (name: 'version' | 'date') => ({
    kind: 'token' as const,
    token: name,
    label: name,
  });
  const meta = (over: Partial<DocumentMeta>): DocumentMeta => ({ fields: {}, ...over });

  it('show what the build set, the version of the front matter until then', () => {
    expect(slotValue(token('version'), meta({ fields: { version: '3' } }))).toBe('3');
    expect(
      slotValue(token('version'), meta({ fields: { version: '3' }, build: { version: '4' } })),
    ).toBe('4');
    expect(slotValue(token('date'), meta({ build: { date: '17 December 2026' } }))).toBe(
      '17 December 2026',
    );
    expect(slotValue(token('date'), meta({}))).toBeUndefined();
  });
});
