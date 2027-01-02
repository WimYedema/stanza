import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as vscode from 'vscode';
import {
  ADD_AUTHOR_COMMENT_COMMAND,
  TOGGLE_AUTHOR_COMMENTS_COMMAND,
  authorCommentsHidden,
  keepAuthorCommentsShown,
  registerAuthorComments,
} from './author-comments.js';
import { reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

beforeEach(() => {
  reset({}, '/w/p/documents/one.k.md', '');
});

describe('the commands of author comments (ADR 0192)', () => {
  it('ask the editor in front, and say what to do when there is none', async () => {
    const asked: string[] = [];
    let front = true;
    const ask = (what: string) => () => {
      asked.push(what);
      return front;
    };
    registerAuthorComments({
      addAuthorCommentInActive: ask('add'),
      toggleAuthorCommentsInActive: ask('toggle'),
    });
    const run = async (command: string): Promise<void> => {
      await (world.commandHandlers.get(command) as () => Promise<void>)();
    };
    await run(ADD_AUTHOR_COMMENT_COMMAND);
    await run(TOGGLE_AUTHOR_COMMENTS_COMMAND);
    expect(asked).toEqual(['add', 'toggle']);
    expect(world.infos).toEqual([]);
    front = false;
    await run(ADD_AUTHOR_COMMENT_COMMAND);
    expect(world.infos).toEqual([expect.stringContaining('open a document')]);
  });
});

describe('whether the author comments are shown', () => {
  it('is kept for this person, shown when nothing is kept', async () => {
    const held = new Map<string, unknown>();
    const state = {
      get: (key: string) => held.get(key),
      update: (key: string, value: unknown) => {
        held.set(key, value);
        return Promise.resolve();
      },
    } as unknown as vscode.Memento;
    expect(authorCommentsHidden(state)).toBe(false);
    await keepAuthorCommentsShown(state, false);
    expect(authorCommentsHidden(state)).toBe(true);
    await keepAuthorCommentsShown(state, true);
    expect(authorCommentsHidden(state)).toBe(false);
  });
});
