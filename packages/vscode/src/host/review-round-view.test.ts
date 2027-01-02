import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostMessage } from '../shared/protocol.js';
import { FakeUri, fromWebview, world } from './vscode-fake.testing.js';
import {
  CANONICAL,
  DOCUMENT,
  PROJECT,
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

  it('says that a document without a review folder is not sent', async () => {
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(rounds().at(-1)).toEqual({ type: 'review-round', status: { kind: 'not-pushed' } });
    });
  });

  it('sends to the folder of the document, is current, and sees a save in Word through the watcher', async () => {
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

  const lists = (): Extract<HostMessage, { type: 'review-documents' }>[] =>
    (world.posted as HostMessage[]).filter(
      (message): message is Extract<HostMessage, { type: 'review-documents' }> =>
        message.type === 'review-documents',
    );

  it('says that the review folder is not there any more', async () => {
    workspaceState.set(`stanza.pushFolder:file://${DOCUMENT}`, 'file:///w/moved');
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(rounds().at(-1)?.missing).toBe(true);
    });
  });

  it('lists the documents in review, gets the comments of all, and misses a file', async () => {
    open(CANONICAL, '\n', files({ [`${FOLDER}/notes.txt`]: 'A folder that exists.' }));
    world.dialogFolder = FOLDER;
    fromWebview({ type: 'ready' });
    fromWebview({ type: 'review-push', mode: 'remembered' });
    await settled(() => {
      expect(world.binary.has(PUSHED)).toBe(true);
    });
    fromWebview({ type: 'review-action', action: 'list' });
    await settled(() => {
      expect(
        lists()
          .at(-1)
          ?.documents.map((entry) => entry.state),
      ).toEqual([{ kind: 'current' }]);
    });
    fromWebview({ type: 'review-action', action: 'get-all' });
    await settled(() => {
      expect(lists().at(-1)?.summary).toBe('No new comments.');
      expect(lists().at(-1)?.documents[0]?.state).toEqual({ kind: 'nothing-new' });
    });

    world.binary.delete(PUSHED);
    world.files.delete(PUSHED);
    fromWebview({ type: 'review-action', action: 'list' });
    await settled(() => {
      expect(lists().at(-1)?.documents[0]?.state).toEqual({ kind: 'gone' });
    });
    const path = lists().at(-1)?.documents[0]?.path ?? '';
    fromWebview({ type: 'review-document', path, action: 'forget' });
    await settled(() => {
      expect(lists().at(-1)?.documents).toEqual([]);
    });
  });

  it('takes the protection away when the author allows comments in the browser', async () => {
    const project = `${PROJECT}review-protection: comments # desktop\n`;
    open(CANONICAL, '\n', files({ '/w/p/keimeno.yaml': project }));
    fromWebview({ type: 'ready' });
    await settled(() => {
      expect(rounds().at(-1)?.protected).toBe(true);
    });
    const text = (): string | undefined => world.files.get('/w/p/keimeno.yaml');
    world.warningChoice = undefined;
    fromWebview({ type: 'review-action', action: 'allow-browser' });
    await settled(() => {
      expect(world.warnings).toEqual(['Allow comments in the browser?']);
    });
    expect(text()).toBe(project);
    world.warningChoice = 'Allow';
    fromWebview({ type: 'review-action', action: 'allow-browser' });
    await settled(() => {
      expect(text()).toBe(project.replace('comments #', 'none #'));
    });
    expect(world.errors).toEqual([]);
  });
});
