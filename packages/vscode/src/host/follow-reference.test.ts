import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { StanzaEditorProvider } from './provider.js';
import { ProjectDiagnostics } from './project-diagnostics.js';
import {
  changeDocument,
  FakeUri,
  fakePanel,
  fromWebview,
  reset,
  world,
} from './vscode-fake.testing.js';
import {
  CANONICAL,
  DOCUMENT,
  OTHER_WITH_TARGET_AFTER_FIRST,
  PROJECT,
  files,
  newProvider,
  open,
  posted,
  settled,
  workspaceState,
} from './editor-session.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

beforeEach(() => {
  workspaceState.clear();
  open();
});

describe('following a reference', () => {
  const source = new FakeUri(DOCUMENT) as unknown as vscode.Uri;
  function start(projectFiles = files()): StanzaEditorProvider {
    reset({ ...projectFiles, [DOCUMENT]: CANONICAL }, DOCUMENT, CANONICAL);
    const provider = newProvider();
    provider.resolveCustomTextEditor(
      world.document as unknown as vscode.TextDocument,
      fakePanel() as unknown as vscode.WebviewPanel,
    );
    return provider;
  }

  it('opens configured scheme URLs externally and reports invalid destinations and opening failures', async () => {
    const provider = start(
      files({
        '/w/p/stanza.yaml': `${PROJECT}link-schemes:\n  jira: https://example.org/browse/{id}\n`,
      }),
    );
    await provider.followReference(source, 'jira://PROJ-123');
    expect(world.opened).toEqual(['https://example.org/browse/PROJ-123']);
    expect(world.errors).toEqual([]);
    await provider.followReference(source, 'unknown://x');
    expect(world.errors.at(-1)).toContain('Unknown link scheme');
    await provider.followReference(source, 'jira://');
    expect(world.errors.at(-1)).toContain('non-empty ID');
    expect(world.opened).toHaveLength(1);
    world.failOpen = true;
    await provider.followReference(source, 'jira://PROJ-456');
    expect(world.errors.at(-1)).toContain('could not open');
    expect(world.edits).toEqual([]);
  });

  it.each(['other.stanza.md#f1e2d3c4b5', 'old-name.stanza.md#f1e2d3c4b5'])(
    'follows %s by ID without rewriting the source',
    async (href) => {
      const targetPath = '/w/p/documents/other.stanza.md';
      const provider = start({ ...files(), [targetPath]: OTHER_WITH_TARGET_AFTER_FIRST });
      fromWebview({ type: 'ready' });
      await settled(() => {
        expect(posted()[0]?.type).toBe('init');
      });
      await provider.followReference(source, href);
      expect(world.commandArgs[0]?.[0]).toMatchObject({ path: targetPath });
      expect(world.text).toBe(CANONICAL);
      expect(world.edits).toEqual([]);
      expect(world.errors).toEqual([]);
    },
  );

  it('opens a file-only destination without inventing a block target', async () => {
    const provider = start();
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()[0]?.type).toBe('init');
    });
    await provider.followReference(source, 'other.stanza.md');
    expect(world.commandArgs[0]?.[0]).toMatchObject({ path: '/w/p/documents/other.stanza.md' });
    expect(posted().some((message) => message.type === 'reveal')).toBe(false);
  });

  it.each([
    ['other.stanza.md#zzzzzzzzzz', 'not found'],
    ['other.stanza.md#heading-title', 'immutable block ID'],
    ['../../outside.stanza.md', 'inside this project'],
    ['missing.stanza.md', 'not found'],
  ])('reports %s without falling back to a file or title', async (href, reason) => {
    const provider = start();
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()[0]?.type).toBe('init');
    });
    await provider.followReference(source, href);
    expect(world.errors).toHaveLength(1);
    expect(world.errors[0]).toContain(reason);
    expect(world.commands).toEqual([]);
  });

  it('refuses ambiguous IDs, even with a correct-looking filename', async () => {
    const provider = start(files({ '/w/p/documents/duplicate.stanza.md': CANONICAL }));
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()[0]?.type).toBe('init');
    });
    await provider.followReference(source, 'one.stanza.md#k7m2q9x4zb');
    expect(world.errors[0]).toContain('ambiguous');
    expect(world.commands).toEqual([]);
  });

  it('reuses the validated snapshot until an unsaved project edit invalidates it', async () => {
    const configuration = vi.spyOn(ProjectDiagnostics.prototype, 'configuration');
    try {
      const provider = start();
      fromWebview({ type: 'ready' });
      await settled(() => {
        expect(posted()[0]?.type).toBe('init');
      });
      const initial = configuration.mock.calls.length;
      await provider.followReference(source, '#k7m2q9x4zb');
      await provider.followReference(source, '#k7m2q9x4zb');
      expect(configuration).toHaveBeenCalledTimes(initial);
      changeDocument(CANONICAL.replace('k7m2q9x4zb', 'bbbbbbbbbb'));
      await provider.followReference(source, '#bbbbbbbbbb');
      expect(configuration.mock.calls.length).toBeGreaterThan(initial);
      expect(world.errors).toEqual([]);
    } finally {
      configuration.mockRestore();
    }
  });

  it('reveals a target in the current document', async () => {
    start();
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });

    fromWebview({ type: 'follow-reference', target: '#k7m2q9x4zb' });
    await settled(() => {
      expect(posted()).toContainEqual({ type: 'reveal', block: 0 });
      expect(posted()).toContainEqual({ type: 'navigation-finished' });
    });
    expect(world.commands).toEqual(['vscode.openWith']);
  });

  it('opens the target document at the referenced block', async () => {
    const targetPath = '/w/p/documents/other.stanza.md';
    const provider = start({ ...files(), [targetPath]: OTHER_WITH_TARGET_AFTER_FIRST });
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });

    fromWebview({ type: 'follow-reference', target: '#f1e2d3c4b5' });
    await settled(() => {
      expect(world.commands).toEqual(['vscode.openWith']);
    });
    expect(world.commandArgs[0]?.[0]).toMatchObject({ path: targetPath });
    expect(world.commandArgs[0]?.[1]).toBe(StanzaEditorProvider.viewType);

    world.posted = [];
    const targetUri = new FakeUri(targetPath);
    const targetDocument = {
      uri: targetUri,
      fileName: targetPath,
      getText: () => OTHER_WITH_TARGET_AFTER_FIRST,
    } as unknown as vscode.TextDocument;
    provider.resolveCustomTextEditor(targetDocument, fakePanel() as unknown as vscode.WebviewPanel);
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toContainEqual({ type: 'reveal', block: 1 });
    });
  });

  it('reports a reference target that is missing from the project', async () => {
    start();
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });

    fromWebview({ type: 'follow-reference', target: '#zzzzzzzzzz' });
    await settled(() => {
      expect(world.errors).toEqual([
        'Stanza: reference target #zzzzzzzzzz was not found in this project.',
      ]);
    });
    expect(world.commands).toEqual([]);
  });
});
