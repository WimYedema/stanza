import { describe, expect, it } from 'vitest';
import type { DocumentMeta, GitBuildState } from '@stanza/core';
import { readBuildInformation, withBuildValues } from './build-values.js';

const git =
  (over: Partial<GitBuildState> = {}) =>
  (): Promise<GitBuildState | undefined> =>
    Promise.resolve({
      tags: [],
      earlierTags: ['v1.1'],
      changed: false,
      date: '2026-12-15',
      ...over,
    });
const meta = (fields: DocumentMeta['fields'] = {}): DocumentMeta => ({ fields });
const formats = { date: 'D-M-YYYY' };

describe('the version and date of a build (ADR 0153)', () => {
  it('takes the version from Git, and the date of the commit in the stylesheet pattern', async () => {
    const read = await readBuildInformation({ git: git() });
    expect(withBuildValues(meta(), read, formats).build).toEqual({
      version: '1.1 draft',
      date: '15-12-2026',
    });
  });

  it('puts the front matter before Git, and --doc-version and --date before both', async () => {
    const fromGit = await readBuildInformation({ git: git({ tags: ['v2.0'] }) });
    expect(withBuildValues(meta({ version: '3.0' }), fromGit, formats).build?.version).toBe('3.0');
    const told = await readBuildInformation({ version: '4.0', date: '2027-01-02', git: git() });
    expect(withBuildValues(meta({ version: '3.0' }), told, formats).build).toEqual({
      version: '4.0',
      date: '2-1-2027',
    });
  });

  it('sets nothing outside Git, and does not read Git when it is not asked to', async () => {
    const outside = await readBuildInformation({ git: () => Promise.resolve(undefined) });
    expect(withBuildValues(meta(), outside, formats)).toEqual(meta());
    expect(await readBuildInformation(undefined)).toEqual({});
  });
});
