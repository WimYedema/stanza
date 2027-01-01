import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  DEFINE_TERM_COMMAND,
  MAKE_REFERENCE_COMMAND,
  PASTE_TEXT_COMMAND,
  registerDefineTerm,
  registerMakeReference,
  registerPasteText,
} from './make-reference-command.js';
import { reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const DOCUMENT = '/w/p/documents/one.stanza.md';
const request = vi.fn<(document: vscode.Uri) => void>();
const defined = vi.fn<(document: vscode.Uri) => void>();

function open(path = DOCUMENT): void {
  reset({ [path]: '# One\n' }, path, '# One\n');
  world.activeTab = { input: new vscode.TabInputCustom(vscode.Uri.file(path), 'stanza.editor') };
  registerMakeReference(request);
  registerDefineTerm(defined);
}

function run(command = MAKE_REFERENCE_COMMAND): void {
  const handler = world.commandHandlers.get(command);
  if (handler === undefined) throw new Error('The command is not registered.');
  handler();
}

beforeEach(() => {
  request.mockReset();
  defined.mockReset();
});

describe('Stanza: Link and Stanza: Define Term', () => {
  it('asks the editor in front to open its list of headings', () => {
    open();
    run();
    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.calls[0]?.[0].path).toBe(DOCUMENT);
  });

  it('asks the editor in front to make its selected text a term', () => {
    open();
    run(DEFINE_TERM_COMMAND);
    expect(request).not.toHaveBeenCalled();
    expect(defined.mock.calls[0]?.[0].path).toBe(DOCUMENT);
  });

  it('gives the editor in front the text of the clipboard (B-543)', async () => {
    open();
    const pasted = vi.fn<(document: vscode.Uri, text: string) => void>();
    registerPasteText(pasted);
    Object.assign(vscode.env, { clipboard: { readText: () => Promise.resolve('| A |') } });
    run(PASTE_TEXT_COMMAND);
    await vi.waitFor(() => {
      expect(pasted).toHaveBeenCalledOnce();
    });
    expect(pasted.mock.calls[0]?.[0].path).toBe(DOCUMENT);
    expect(pasted.mock.calls[0]?.[1]).toBe('| A |');
  });

  it('does nothing for a file that is not a Stanza document', () => {
    open('/w/p/notes.md');
    run();
    expect(request).not.toHaveBeenCalled();
  });
});
