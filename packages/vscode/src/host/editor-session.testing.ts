/**
 * The setup that the tests of the document editor's host share: a project in the fake VS Code, an
 * editor opened on one of its documents, and what the host posted. A test file that uses it mocks
 * `vscode` with `createFakeVscode` itself, as `vi.mock` applies to the file that calls it.
 */
import { vi } from 'vitest';
import * as vscode from 'vscode';
import type { HostMessage } from '../shared/protocol.js';
import { StylesheetSaves } from './declare-variant.js';
import { StanzaEditorProvider } from './provider.js';
import { ProjectDiagnostics } from './project-diagnostics.js';
import { fakePanel, reset, world } from './vscode-fake.testing.js';

export const PROJECT = `stanza-format: 1
title: 'Project'
stylesheet: 'styles/default.yaml'
`;
export const STYLESHEET = `stanza-format: 1
tokens:
  fonts:
    mono: ['Consolas']
paragraph-styles:
  body: { space-after: 6 }
  heading-1: { size: 16, bold: true, space-before: 12, keep-with-next: true }
  heading-2: { based-on: heading-1, size: 15 }
  heading-3: { based-on: heading-1, size: 14 }
  heading-4: { based-on: heading-1, size: 13 }
  heading-5: { based-on: heading-1, size: 12 }
  heading-6: { based-on: heading-1, size: 11 }
  code: { font: mono }
  list-bulleted: { indent-left: 18 }
  list-numbered: { indent-left: 18 }
table-styles:
  table: { header-row: { bold: true } }
`;
export const FRONT = '---\nstanza-format: 1\ntitle: "T"\n---\n\n';
export const CANONICAL = `${FRONT}<!-- stanza: #k7m2q9x4zb -->\n# One\n\nSome text.\n`;
export const OTHER = `${FRONT}<!-- stanza: #a1b2c3d4e5 -->\n# Other\n`;
export const OTHER_WITH_TARGET_AFTER_FIRST = `${FRONT}<!-- stanza: #a1b2c3d4e5 -->\n# First\n\n<!-- stanza: #f1e2d3c4b5 -->\n# Target\n`;

export const files = (extra: Record<string, string> = {}): Record<string, string> => ({
  '/w/p/stanza.yaml': PROJECT,
  '/w/p/styles/default.yaml': STYLESHEET,
  '/w/p/documents/other.stanza.md': OTHER,
  ...extra,
});

export const DOCUMENT = '/w/p/documents/one.stanza.md';

export const log = { appendLine: () => undefined } as unknown as vscode.OutputChannel;

/** The workspace state of the extension, in memory, where review folders are remembered. */
export const workspaceState = new Map<string, unknown>();
export const memento = {
  keys: () => [...workspaceState.keys()],
  get: (key: string, fallback?: unknown) =>
    workspaceState.has(key) ? workspaceState.get(key) : fallback,
  update: (key: string, value: unknown) => {
    workspaceState.set(key, value);
    return Promise.resolve();
  },
};

export function newProvider(diagnostics = new ProjectDiagnostics()): StanzaEditorProvider {
  return new StanzaEditorProvider(
    {
      extensionUri: { path: '/ext' },
      workspaceState: memento,
    } as unknown as vscode.ExtensionContext,
    diagnostics,
    log,
    new StylesheetSaves(log),
  );
}

export function open(text = CANONICAL, eol = '\n', projectFiles = files()): void {
  reset({ ...projectFiles, [DOCUMENT]: text }, DOCUMENT, text, eol);
  newProvider().resolveCustomTextEditor(
    world.document as unknown as vscode.TextDocument,
    fakePanel() as unknown as vscode.WebviewPanel,
  );
}

/** What the host posted, without the messages that have their own tests. */
export const posted = (): HostMessage[] =>
  (world.posted as HostMessage[]).filter(
    (message) =>
      message.type !== 'diagnostics' &&
      message.type !== 'project-ready' &&
      message.type !== 'review-round' &&
      message.type !== 'images',
  );
export const diagnosticsPosted = (): Extract<HostMessage, { type: 'diagnostics' }>[] =>
  (world.posted as HostMessage[]).filter(
    (message): message is Extract<HostMessage, { type: 'diagnostics' }> =>
      message.type === 'diagnostics',
  );
export const settled = async (check: () => void): Promise<void> => {
  await vi.waitFor(check);
};
