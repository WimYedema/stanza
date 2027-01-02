import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  OPEN_TUTORIAL_COMMAND,
  registerOpenTutorial,
  tutorialAction,
} from './open-tutorial-command.js';
import { FIRST_PART, followWordFile, wordFileOpened } from './tutorial.js';
import { projectFolder } from './review-folder.js';
import { fakeMemento, reset, saveDocument, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const HOME = vscode.Uri.file(homedir()).path;
const PLACE = `${HOME}/Documents/Stanza tutorial`;
const LEARN = `${PLACE}/${FIRST_PART}`;
const STYLES = `${PLACE}/styles/tutorial.yaml`;
const COMMENTS = 'documents/get-comments-from-word.k.md';
const SHIPPED = Object.fromEntries(
  ['keimeno.yaml', 'styles/tutorial.yaml', 'assets/mark-header.png', FIRST_PART, COMMENTS].map(
    (path) => [
      `/ext/media/tutorial/${path}`,
      readFileSync(new URL(`../../media/tutorial/${path}`, import.meta.url), 'utf8'),
    ],
  ),
);
const text = (path: string): string => SHIPPED[`/ext/media/tutorial/${path}`] ?? '';

const context = () =>
  ({
    extensionUri: vscode.Uri.file('/ext'),
    extension: { packageJSON: { version: '0.9.0' } },
    globalState: fakeMemento(),
    workspaceState: fakeMemento(),
  }) as unknown as vscode.ExtensionContext;

async function run(using = context()): Promise<vscode.ExtensionContext> {
  registerOpenTutorial(using);
  const handler = world.commandHandlers.get(OPEN_TUTORIAL_COMMAND);
  await (handler as unknown as () => Promise<void>)();
  return using;
}

function start(files: Record<string, string> = {}): void {
  reset({ ...SHIPPED, [`${HOME}/Documents/note.txt`]: 'mine', ...files }, LEARN, '');
  world.document = undefined;
  world.workspaceFolders = [];
  world.outsideWorkspace = true;
}
/** The tutorial as it was written before, with a change in it. */
const written = (): Record<string, string> =>
  Object.fromEntries(
    Object.entries(SHIPPED).map(([path, content]) => [
      path.replace('/ext/media/tutorial', PLACE),
      content.replace('We wirte', 'We write'),
    ]),
  );

beforeEach(() => {
  start();
});

describe('Stanza: Open Tutorial', () => {
  it('asks, writes the tutorial in a folder of its own in Documents, and opens it', async () => {
    world.infoChoice = 'Open the tutorial';
    await run();
    expect(world.infos[0]).toContain(
      'in Documents/Stanza tutorial. Your own files are not touched.',
    );
    expect(world.files.get(LEARN)).toContain('We wirte this plan');
    expect(world.files.has(`${PLACE}/assets/mark-header.png`)).toBe(true);
    expect(world.commands).toEqual(['vscode.openFolder']);
    expect((world.commandArgs[0]?.[0] as vscode.Uri).path).toBe(PLACE);
    expect(world.errors).toEqual([]);
  });

  it('writes nothing when the question is cancelled', async () => {
    await run();
    expect(world.files.has(LEARN)).toBe(false);
    expect(world.commands).toEqual([]);
  });

  it('takes another folder, and finds the tutorial there the next time', async () => {
    world.infoChoice = ['Choose another folder…', 'Open the tutorial', 'Go on'];
    world.dialogFolder = '/other';
    const used = await run();
    expect(world.files.has(`/other/Stanza tutorial/${FIRST_PART}`)).toBe(true);
    await run(used);
    expect(world.infos.at(-1)).toBe('You have the tutorial already.');
    expect(world.files.has(LEARN)).toBe(false);
  });

  it('leaves a folder of that name with something else in it alone', async () => {
    start({ [`${PLACE}/mine.txt`]: 'mine' });
    world.infoChoice = 'Open the tutorial';
    await run();
    expect(world.files.has(`${PLACE} 2/${FIRST_PART}`)).toBe(true);
    expect(world.files.has(LEARN)).toBe(false);
  });

  it('goes on with the tutorial that is there, and adds only the files it misses', async () => {
    start(written());
    world.files.delete(`${PLACE}/${COMMENTS}`);
    world.infoChoice = 'Go on';
    await run();
    expect(world.files.get(LEARN)).toContain('We write this plan');
    expect(world.files.has(`${PLACE}/${COMMENTS}`)).toBe(true);
  });

  it('starts again, with what was there in the recycle bin', async () => {
    start({ ...written(), [`${PLACE}/documents/own.k.md`]: 'mine' });
    world.infoChoice = 'Start again';
    world.warningChoice = 'Start again';
    await run();
    expect(world.files.get(LEARN)).toBe(text(FIRST_PART));
    expect(world.files.get(`${PLACE}/documents/own.k.md`)).toBe('mine');
    expect(world.trashed).toEqual([`${PLACE} (before starting again)`]);
    expect(world.commands).toEqual(['vscode.openFolder']);
  });

  it('opens nothing when starting again is cancelled', async () => {
    start(written());
    world.infoChoice = 'Start again';
    await run();
    expect(world.files.get(LEARN)).toContain('We write this plan');
    expect(world.commands).toEqual([]);
  });

  it('says so when the files cannot be written', async () => {
    world.infoChoice = 'Open the tutorial';
    world.failWrites = true;
    await run();
    expect(world.errors[0]).toContain('the tutorial could not be written');
  });
});

describe('the buttons of its bar', () => {
  const root = (): vscode.Uri => vscode.Uri.file(PLACE);

  it('start the part in front again, and leave the other alone', async () => {
    start({ ...written(), [STYLES]: text('styles/tutorial.yaml').replace('#1E2B50', '#004400') });
    world.files.set(`${PLACE}/${COMMENTS}`, 'changed');
    world.warningChoice = 'Start again';
    await tutorialAction(context(), 'start-again', root(), FIRST_PART);
    expect(world.files.get(LEARN)).toBe(text(FIRST_PART));
    expect(world.files.get(STYLES)).toBe(text('styles/tutorial.yaml'));
    expect(world.files.get(`${PLACE}/${COMMENTS}`)).toBe('changed');
  });

  it('take the comments out with the part about them, and forget the review folder', async () => {
    start({ ...written(), [`${PLACE}/reviews/one.k.md`]: 'a comment' });
    const used = context();
    await used.workspaceState.update(`stanza.reviewFolder:${root().toString()}`, 'file:///review');
    world.warningChoice = 'Start again';
    world.noTrash = true;
    await tutorialAction(used, 'start-again', root(), COMMENTS);
    expect(world.files.has(`${PLACE}/reviews/one.k.md`)).toBe(false);
    expect(projectFolder(used.workspaceState, root())).toBeUndefined();
    expect(world.files.get(LEARN)).toContain('We write this plan');
    // Without a recycle bin the old files stay beside the tutorial, and the person is told.
    expect(world.files.get(`${PLACE} (before starting again)/reviews/one.k.md`)).toBe('a comment');
    expect(world.infos[0]).toContain('Stanza tutorial (before starting again)');
  });

  it('replace nothing in a project that only has a copy of the text', async () => {
    start({ '/mine/keimeno.yaml': "stylesheet: 'styles/default.yaml'\n" });
    await tutorialAction(context(), 'start-again', vscode.Uri.file('/mine'), FIRST_PART);
    expect(world.commands).toEqual([OPEN_TUTORIAL_COMMAND]);
    expect(world.warnings).toEqual([]);
  });

  it('open the form for feedback, with the version and nothing else', async () => {
    await tutorialAction(context(), 'feedback', root(), FIRST_PART);
    expect(world.opened).toEqual([
      'https://github.com/WimYedema/stanza/issues/new?template=tutorial.yml&version=0.9.0',
    ]);
  });
});

describe('the Word file of the tutorial', () => {
  const learn = (): vscode.Uri => vscode.Uri.file(LEARN);

  it('is remembered once it is opened, for the tutorial only', async () => {
    const state = fakeMemento() as unknown as vscode.Memento;
    const changed = vi.fn();
    const follow = followWordFile(state, changed);
    follow.opened(vscode.Uri.file('/w/p/documents/one.k.md'));
    saveDocument(LEARN);
    await vi.waitFor(() => undefined);
    expect(changed).not.toHaveBeenCalled();
    follow.opened(learn());
    await vi.waitFor(() => {
      expect(changed).toHaveBeenCalledOnce();
    });
    expect(wordFileOpened(state, learn())).toBe(true);
  });

  it('counts as opened by a save in a remote window, which has no Word to start', async () => {
    world.remoteName = 'ssh-remote';
    const state = fakeMemento() as unknown as vscode.Memento;
    followWordFile(state, vi.fn());
    // Saved by VS Code itself after a change.
    saveDocument(LEARN, 2);
    await Promise.resolve();
    expect(wordFileOpened(state, learn())).toBe(false);
    saveDocument(LEARN);
    await vi.waitFor(() => {
      expect(wordFileOpened(state, learn())).toBe(true);
    });
  });
});
