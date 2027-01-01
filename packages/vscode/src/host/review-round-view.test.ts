import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostMessage } from '../shared/protocol.js';
import { FakeUri, fromWebview, world } from './vscode-fake.testing.js';
import {
  CANONICAL,
  DOCUMENT,
  files,
  open,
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

describe('the review round (ADR 0088)', () => {
  const FOLDER = '/w/review';
  const PUSHED = `${FOLDER}/one.docx`;
  const rounds = (): Extract<HostMessage, { type: 'review-round' }>[] =>
    (world.posted as HostMessage[]).filter(
      (message): message is Extract<HostMessage, { type: 'review-round' }> =>
        message.type === 'review-round',
    );
  /** The pushed file as Word leaves it after a save: only the modified time changes. */
  const saveInWord = (): void => {
    const unpacked = unzipSync(world.binary.get(PUSHED) ?? new Uint8Array());
    const core = strFromU8(unpacked['docProps/core.xml'] ?? new Uint8Array());
    unpacked['docProps/core.xml'] = strToU8(
      core.replace(
        /(<dcterms:modified\b[^>]*>)[^<]*/,
        (_match, start: string) => `${start}2026-11-24T17:37:00Z`,
      ),
    );
    world.binary.set(PUSHED, zipSync(unpacked));
  };

  it('says that a document without a review folder is not pushed', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(rounds().at(-1)).toEqual({ type: 'review-round', status: { kind: 'not-pushed' } });
    });
  });

  it('pushes to the remembered folder, is current, and sees a save in Word through the watcher', async () => {
    open(CANONICAL, '\n', files({ [`${FOLDER}/notes.txt`]: 'A folder that exists.' }));
    workspaceState.set(`stanza.pushFolder:file://${DOCUMENT}`, `file://${FOLDER}`);
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(rounds().at(-1)?.status).toEqual({ kind: 'not-pushed' });
    });
    expect(rounds().at(-1)?.folder).toBeDefined();

    fromWebview({ type: 'review-push', mode: 'remembered' });
    await settled(() => {
      expect(world.posted).toContainEqual({ type: 'review-done' });
      expect(rounds().at(-1)?.status).toEqual({ kind: 'current' });
    });
    expect(world.binary.has(PUSHED)).toBe(true);

    // A reviewer saves it, OneDrive writes it, and the watcher of the file says so.
    saveInWord();
    const watcher = world.fileWatchers.find(
      (entry) => (entry.pattern as { pattern?: string }).pattern === 'one.docx',
    );
    if (watcher === undefined) throw new Error('The pushed file is not watched.');
    for (const listener of watcher.change) listener(new FakeUri(PUSHED));
    await settled(() => {
      expect(rounds().at(-1)?.status).toEqual({
        kind: 'unpulled',
        comments: 0,
        savedAt: '2026-11-24 17:37',
      });
    });
  });

  it('shows the review folder of the document in the system', async () => {
    workspaceState.set(`stanza.pushFolder:file://${DOCUMENT}`, `file://${FOLDER}`);
    fromWebview({ type: 'ready' });
    fromWebview({ type: 'open-review-folder' });
    await settled(() => {
      expect(world.commands).toContain('revealFileInOS');
    });
  });
});
