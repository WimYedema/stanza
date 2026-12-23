import { describe, expect, it } from 'vitest';
import {
  gitVersionTags,
  changedPaths,
  decorationTags,
  gitBuildState,
  gitRevisions,
  type RunGit,
} from './git-revisions.js';

/** A Git that answers each command from a table, and fails for anything else. */
function fakeGit(answers: Readonly<Record<string, string | undefined>>): RunGit {
  return (_cwd, args) => Promise.resolve(answers[args.join(' ')]);
}

const COMMIT = '5f7f366e19d69c26fd4fda1e2fc08e0747b883b1';
const answers: Readonly<Record<string, string | undefined>> = {
  'rev-parse --show-prefix': 'docs/\n',
  'rev-parse --verify HEAD': `${COMMIT}\n`,
  'ls-files -z --full-name -- .':
    'docs/stanza.yaml\0docs/documents/a.stanza.md\0docs/documents/b.stanza.md\0',
  'status --porcelain=v1 -z --untracked-files=all -- .':
    ' M docs/documents/b.stanza.md\0?? docs/documents/c.stanza.md\0',
};

describe('gitRevisions', () => {
  it('gives the commit of HEAD, and marks changed and untracked documents dirty', async () => {
    const revisions = await gitRevisions(
      '/repo/docs',
      fakeGit(answers),
    )(['documents/a.stanza.md', 'documents/b.stanza.md', 'documents/c.stanza.md']);
    expect(Object.fromEntries(revisions)).toEqual({
      'documents/a.stanza.md': { commit: COMMIT, dirty: false },
      'documents/b.stanza.md': { commit: COMMIT, dirty: true },
      'documents/c.stanza.md': { commit: COMMIT, dirty: true },
    });
  });

  it('gives nothing outside a repository or without a commit', async () => {
    const outside = { ...answers, 'rev-parse --show-prefix': undefined };
    expect((await gitRevisions('/x', fakeGit(outside))(['a.stanza.md'])).size).toBe(0);
    const empty = { ...answers, 'rev-parse --verify HEAD': undefined };
    expect((await gitRevisions('/x', fakeGit(empty))(['a.stanza.md'])).size).toBe(0);
  });
});

describe('changedPaths', () => {
  it('takes both paths of a rename', () => {
    expect([...changedPaths('R  new.stanza.md\0old.stanza.md\0 M other.md\0')]).toEqual([
      'new.stanza.md',
      'old.stanza.md',
      'other.md',
    ]);
  });
});

describe('gitBuildState (ADR 0153)', () => {
  const state: Readonly<Record<string, string | undefined>> = {
    'rev-parse --verify HEAD': `${COMMIT}\n`,
    'tag --points-at HEAD': '',
    'log --simplify-by-decoration --decorate=full --format=%D HEAD':
      'HEAD -> refs/heads/main, refs/remotes/origin/main\ntag: refs/tags/nightly\ntag: refs/tags/v1.1, tag: refs/tags/v1.1-rc\n\ntag: refs/tags/v1.0\n',
    'status --porcelain=v1 -z --untracked-files=all -- . :(exclude)build': '',
    // 2026-12-15T09:20:30Z
    'log -1 --format=%ct HEAD': '1797326430\n',
  };

  it('gives the tags of the commit, those before it, the nearest first, and its date', async () => {
    expect(await gitBuildState('/x', fakeGit(state))()).toEqual({
      tags: [],
      earlierTags: ['nightly', 'v1.1', 'v1.1-rc', 'v1.0'],
      changed: false,
      date: '2026-12-15',
    });
    const tagged = { ...state, 'tag --points-at HEAD': 'v1.2\nrelease\n' };
    expect((await gitBuildState('/x', fakeGit(tagged))())?.tags).toEqual(['v1.2', 'release']);
  });

  it('says the project has changes when Git says so, or cannot say', async () => {
    const status = 'status --porcelain=v1 -z --untracked-files=all -- . :(exclude)build';
    const changed = { ...state, [status]: ' M a\0' };
    expect((await gitBuildState('/x', fakeGit(changed))())?.changed).toBe(true);
    const unknown = { ...state, [status]: undefined };
    expect((await gitBuildState('/x', fakeGit(unknown))())?.changed).toBe(true);
  });

  it('leaves the output folder out of the changes (B-436)', async () => {
    const out = {
      ...state,
      'status --porcelain=v1 -z --untracked-files=all -- . :(exclude)out': '',
    };
    expect((await gitBuildState('/x', fakeGit(out), 'out')())?.changed).toBe(false);
  });

  it('leaves the output folder out of the changes (B-436)', async () => {
    const out = {
      ...state,
      'status --porcelain=v1 -z --untracked-files=all -- . :(exclude)out': '',
    };
    expect((await gitBuildState('/x', fakeGit(out), 'out')())?.changed).toBe(false);
  });

  it('gives nothing outside a repository or without a commit', async () => {
    const empty = { ...state, 'rev-parse --verify HEAD': undefined };
    expect(await gitBuildState('/x', fakeGit(empty))()).toBeUndefined();
  });

  it('reads the tags of the decorations only', () => {
    expect(decorationTags('HEAD -> refs/heads/main, tag: refs/tags/v2\n')).toEqual(['v2']);
  });
});

describe('gitVersionTags (ADR 0173)', () => {
  it('asks Git for the tags in the history of HEAD, and reads them', async () => {
    const asked: string[][] = [];
    const tags = gitVersionTags('/p', (_cwd, args) => {
      asked.push([...args]);
      return Promise.resolve('v1.0\u00001768003200\u0000First release\n');
    });
    expect(await tags()).toEqual([{ name: 'v1.0', date: '2026-01-10', change: 'First release' }]);
    expect(asked[0]?.slice(0, 2)).toEqual(['for-each-ref', '--merged=HEAD']);
  });

  it('gives none without Git', async () => {
    expect(await gitVersionTags('/p', () => Promise.resolve(undefined))()).toBeUndefined();
  });
});
