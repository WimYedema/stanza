import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { HostMessage } from '../shared/protocol.js';
import { StylesheetSaves } from './declare-variant.js';
import { StanzaEditorProvider } from './provider.js';
import { ProjectDiagnostics } from './project-diagnostics.js';
import { registerZoomCommands } from './zoom-status.js';
import { fakePanel, fromWebview, reset, world } from './vscode-fake.testing.js';
import {
  CANONICAL,
  DOCUMENT,
  OTHER,
  files,
  log,
  memento,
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

describe('the page of the editor', () => {
  it('has a policy with a nonce, and the script of the extension', () => {
    // The fake panel keeps what the extension wrote to it.
    const panel = fakePanel();
    newProvider().resolveCustomTextEditor(
      world.document as unknown as vscode.TextDocument,
      panel as unknown as vscode.WebviewPanel,
    );
    expect(panel.webview.html).toContain("script-src 'nonce-");
    expect(panel.webview.html).toContain('/ext/dist/webview.js');
    expect(panel.webview.options).toMatchObject({ enableScripts: true });
  });
});

describe('revealing a block', () => {
  /** Opens a document in a new provider, as the extension does, and returns the provider. */
  function openIn(projectFiles = files()): StanzaEditorProvider {
    reset({ ...projectFiles, [DOCUMENT]: CANONICAL }, DOCUMENT, CANONICAL);
    const provider = newProvider();
    provider.resolveCustomTextEditor(
      world.document as unknown as vscode.TextDocument,
      fakePanel() as unknown as vscode.WebviewPanel,
    );
    return provider;
  }
  const documentUri = (): vscode.Uri => world.document?.uri as unknown as vscode.Uri;
  const reveals = (): HostMessage[] => posted().filter((message) => message.type === 'reveal');

  it('tells the webview of that document to scroll to the block', async () => {
    const provider = openIn();
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    provider.reveal(documentUri(), 2);
    await settled(() => {
      expect(reveals()).toEqual([{ type: 'reveal', block: 2 }]);
    });
  });

  it('does nothing for a document that has no editor open, or after the editor is closed', async () => {
    const provider = openIn();
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    provider.reveal({ toString: () => 'file:///w/p/documents/other.stanza.md' } as vscode.Uri, 1);
    for (const close of world.disposers) close();
    provider.reveal(documentUri(), 1);
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(reveals()).toEqual([]);
  });

  it('does nothing while the editor shows a refusal', async () => {
    const provider = openIn({ '/w/p/documents/other.stanza.md': OTHER });
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(posted()[0]).toMatchObject({ type: 'refused' });
    provider.reveal(documentUri(), 0);
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
  });
});

describe('asking for a reference', () => {
  function openIn(projectFiles = files()): StanzaEditorProvider {
    reset({ ...projectFiles, [DOCUMENT]: CANONICAL }, DOCUMENT, CANONICAL);
    const provider = newProvider();
    provider.resolveCustomTextEditor(
      world.document as unknown as vscode.TextDocument,
      fakePanel() as unknown as vscode.WebviewPanel,
    );
    return provider;
  }
  const documentUri = (): vscode.Uri => world.document?.uri as unknown as vscode.Uri;
  const asked = (): HostMessage[] =>
    posted().filter((message) => message.type === 'make-reference');

  it('tells the webview of that document to open its list of headings', async () => {
    const provider = openIn();
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    provider.makeReference(documentUri());
    await settled(() => {
      expect(asked()).toEqual([{ type: 'make-reference' }]);
    });
  });

  it('does nothing while the editor shows a refusal', async () => {
    const provider = openIn({ '/w/p/documents/other.stanza.md': OTHER });
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    provider.makeReference(documentUri());
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
  });
});

describe('opening a document at a block', () => {
  const start = (): StanzaEditorProvider => {
    reset({ ...files(), [DOCUMENT]: CANONICAL }, DOCUMENT, CANONICAL);
    return newProvider();
  };
  const documentUri = (): vscode.Uri => world.document?.uri as unknown as vscode.Uri;
  const resolve = (provider: StanzaEditorProvider): void => {
    provider.resolveCustomTextEditor(
      world.document as unknown as vscode.TextDocument,
      fakePanel() as unknown as vscode.WebviewPanel,
    );
  };

  it('keeps the block until the editor is shown, and scrolls to it after the document is sent', async () => {
    const provider = start();
    await provider.open(documentUri(), 2);
    expect(world.commands).toEqual(['vscode.openWith']);
    expect(world.commandArgs[0]?.[1]).toBe('stanza.editor');
    resolve(provider);
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted().map((message) => message.type)).toEqual(['init', 'reveal']);
    });
    expect(posted()[1]).toEqual({ type: 'reveal', block: 2 });
  });

  it('scrolls an editor that is open already, and brings it to the front', async () => {
    const provider = start();
    resolve(provider);
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    await provider.open(documentUri(), 3);
    await settled(() => {
      expect(posted()[1]).toEqual({ type: 'reveal', block: 3 });
    });
    expect(world.commands).toEqual(['vscode.openWith']);
  });

  it('only shows the document when there is no block', async () => {
    const provider = start();
    await provider.open(documentUri());
    resolve(provider);
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted()).toHaveLength(1);
    });
    expect(posted()[0]?.type).toBe('init');
  });

  it('does not keep the block for another editor that opens later', async () => {
    const provider = start();
    await provider.open(documentUri(), 2);
    resolve(provider);
    for (const close of world.disposers) close();
    world.posted = [];
    resolve(provider);
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(posted().map((message) => message.type)).toContain('init');
    });
    expect(posted().map((message) => message.type)).not.toContain('reveal');
  });
});

describe('startup timings (ADR 0101)', () => {
  const measured = (record?: () => void): string[] => {
    const lines: string[] = [];
    reset({ ...files(), [DOCUMENT]: CANONICAL }, DOCUMENT, CANONICAL, '\n');
    new StanzaEditorProvider(
      {
        extensionUri: { path: '/ext' },
        workspaceState: memento,
      } as unknown as vscode.ExtensionContext,
      new ProjectDiagnostics(),
      {
        appendLine: (line: string) => {
          lines.push(line);
        },
      } as unknown as vscode.OutputChannel,
      new StylesheetSaves(log),
      record,
    ).resolveCustomTextEditor(
      world.document as unknown as vscode.TextDocument,
      fakePanel() as unknown as vscode.WebviewPanel,
    );
    return lines;
  };

  it('says each painted stage once, from the open request, and never quits on its own', async () => {
    const lines = measured();
    fromWebview({ type: 'ready' });
    fromWebview({ type: 'painted', stage: 'visible', at: Date.now() });
    fromWebview({ type: 'painted', stage: 'editable', at: Date.now() });
    fromWebview({ type: 'painted', stage: 'editable', at: Date.now() });
    await settled(() => {
      expect(lines.filter((line) => line.startsWith('Stanza startup:'))).toHaveLength(2);
    });
    const [visible, editable] = lines.filter((line) => line.startsWith('Stanza startup:'));
    expect(visible).toMatch(
      /^Stanza startup: visible after \d+ ms \(webview ready after \d+ ms, document sent after \d+ ms\)/,
    );
    expect(editable).toMatch(/^Stanza startup: editable after \d+ ms/);
    expect(world.commands).not.toContain('workbench.action.quit');
  });

  it('quits VS Code once the document is editable when a measurement script asked for it', async () => {
    const marks: string[] = [];
    measured(((mark: string) => {
      marks.push(mark);
    }) as () => void);
    fromWebview({ type: 'ready' });
    fromWebview({ type: 'painted', stage: 'visible', at: Date.now() });
    expect(world.commands).not.toContain('workbench.action.quit');
    fromWebview({ type: 'painted', stage: 'editable', at: Date.now() });
    await settled(() => {
      expect(world.commands).toContain('workbench.action.quit');
    });
    expect(marks).toEqual([
      'open',
      'webview-ready',
      'init-sent',
      'visible',
      'visible-received',
      'editable',
      'editable-received',
    ]);
  });
});

describe('the zoom in the status bar (ADR 0106)', () => {
  const zoomPosted = (): unknown[] =>
    (world.posted as HostMessage[]).filter((message) => message.type === 'zoom');

  const withCommands = (): StanzaEditorProvider => {
    reset({ ...files(), [DOCUMENT]: CANONICAL }, DOCUMENT, CANONICAL, '\n');
    const provider = newProvider();
    registerZoomCommands(provider);
    provider.resolveCustomTextEditor(
      world.document as unknown as vscode.TextDocument,
      fakePanel() as unknown as vscode.WebviewPanel,
    );
    return provider;
  };

  it('shows what the active editor shows, and hides when it closes', async () => {
    withCommands();
    expect(world.zoomItem.shown).toBe(false);
    fromWebview({ type: 'zoom-shown', zoom: 125, percent: 125 });
    await settled(() => {
      expect(world.zoomItem).toEqual({ text: '125%', shown: true });
    });
    fromWebview({ type: 'zoom-shown', zoom: 'fit', percent: 83 });
    await settled(() => {
      expect(world.zoomItem.text).toBe('Fit 83%');
    });
    for (const dispose of world.disposers) dispose();
    expect(world.zoomItem.shown).toBe(false);
  });

  it('asks the active editor for a step, a reset or a choice', async () => {
    withCommands();
    fromWebview({ type: 'zoom-shown', zoom: 100, percent: 100 });
    await settled(() => {
      expect(world.zoomItem.shown).toBe(true);
    });
    await world.commandHandlers.get('stanza.zoomIn')?.();
    await world.commandHandlers.get('stanza.zoomReset')?.();
    world.quickPickIndex = 0;
    await world.commandHandlers.get('stanza.zoom')?.();
    expect(
      (world.quickPicks.at(-1) as { label: string; description?: string }[]).map(
        (item) => `${item.label}${item.description === undefined ? '' : ` (${item.description})`}`,
      ),
    ).toEqual(['Fit width', '50%', '75%', '100% (current)', '125%', '150%', '200%']);
    await settled(() => {
      expect(zoomPosted()).toEqual([
        { type: 'zoom', request: 'in' },
        { type: 'zoom', request: 100 },
        { type: 'zoom', request: 'fit' },
      ]);
    });
  });

  it('does nothing while no Stanza editor is active', async () => {
    reset({ ...files(), [DOCUMENT]: CANONICAL }, DOCUMENT, CANONICAL, '\n');
    world.panelActive = false;
    const provider = newProvider();
    registerZoomCommands(provider);
    provider.resolveCustomTextEditor(
      world.document as unknown as vscode.TextDocument,
      fakePanel() as unknown as vscode.WebviewPanel,
    );
    fromWebview({ type: 'zoom-shown', zoom: 100, percent: 100 });
    await world.commandHandlers.get('stanza.zoomIn')?.();
    await world.commandHandlers.get('stanza.zoom')?.();
    expect(world.zoomItem.shown).toBe(false);
    expect(world.quickPicks).toEqual([]);
    expect(zoomPosted()).toEqual([]);
  });
});
