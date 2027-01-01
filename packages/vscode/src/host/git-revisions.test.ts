import { describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { vscodeGitBuildState, vscodeGitRevisions } from './git-revisions.js';

/** The Git extension that the fake VS Code offers, set by each test. */
const git: { extension: unknown } = { extension: undefined };

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return {
    ...fake.createFakeVscode(),
    extensions: { getExtension: (id: string) => (id === 'vscode.git' ? git.extension : undefined) },
  };
});

const ROOT = vscode.Uri.file('/w/p');
const inProject = (path: string): vscode.Uri => vscode.Uri.joinPath(ROOT, ...path.split('/'));
const change = (path: string) => ({ uri: inProject(path), originalUri: inProject(path) });

function withRepository(state: object, refreshed: string[] = [], more: object = {}): void {
  const repository = {
    ...more,
    state,
    status: () => {
      refreshed.push('status');
      return Promise.resolve();
    },
  };
  git.extension = {
    isActive: true,
    exports: { getAPI: () => ({ getRepository: () => repository }) },
  };
}

describe('vscodeGitRevisions', () => {
  it('refreshes the status, then gives the commit and marks changed and untracked documents dirty', async () => {
    const refreshed: string[] = [];
    withRepository(
      {
        HEAD: { commit: 'abc123' },
        workingTreeChanges: [change('documents/b.stanza.md')],
        indexChanges: [],
        untrackedChanges: [change('documents/c.stanza.md')],
      },
      refreshed,
    );
    const revisions = await vscodeGitRevisions(ROOT)([
      'documents/a.stanza.md',
      'documents/b.stanza.md',
      'documents/c.stanza.md',
    ]);
    expect(refreshed).toEqual(['status']);
    expect(Object.fromEntries(revisions)).toEqual({
      'documents/a.stanza.md': { commit: 'abc123', dirty: false },
      'documents/b.stanza.md': { commit: 'abc123', dirty: true },
      'documents/c.stanza.md': { commit: 'abc123', dirty: true },
    });
  });

  it('gives nothing without the Git extension, a repository or a commit', async () => {
    git.extension = undefined;
    expect((await vscodeGitRevisions(ROOT)(['a.stanza.md'])).size).toBe(0);
    git.extension = {
      isActive: true,
      exports: { getAPI: () => ({ getRepository: () => null }) },
    };
    expect((await vscodeGitRevisions(ROOT)(['a.stanza.md'])).size).toBe(0);
    withRepository({ workingTreeChanges: [], indexChanges: [] });
    expect((await vscodeGitRevisions(ROOT)(['a.stanza.md'])).size).toBe(0);
  });
});

describe('vscodeGitBuildState (ADR 0153)', () => {
  const tagged = {
    getRefs: () => Promise.resolve([{ type: 2, name: 'v1.0', commit: 'abc123' }]),
    log: () => Promise.resolve([{ hash: 'abc123', commitDate: new Date('2026-12-15T09:00:00Z') }]),
  };

  it('leaves the output folder out of the changes (B-436)', async () => {
    withRepository(
      {
        HEAD: { commit: 'abc123' },
        workingTreeChanges: [],
        indexChanges: [],
        untrackedChanges: [change('build/documents/a.docx')],
      },
      [],
      tagged,
    );
    expect(await vscodeGitBuildState(ROOT)()).toEqual({
      tags: ['v1.0'],
      earlierTags: ['v1.0'],
      changed: false,
      date: '2026-12-15',
    });
  });

  it('counts a change in the project', async () => {
    withRepository(
      {
        HEAD: { commit: 'abc123' },
        workingTreeChanges: [change('documents/a.stanza.md')],
        indexChanges: [],
      },
      [],
      tagged,
    );
    expect((await vscodeGitBuildState(ROOT)())?.changed).toBe(true);
  });
});
