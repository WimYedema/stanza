// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditorHint, StanzaEditor } from '@stanza/editor';
import { createHintMenu, reachedText, type HintMenu } from './hint-menu.js';

const hint: EditorHint = {
  kind: 'bold-line-heading',
  from: 10,
  to: 24,
  label: 'Make heading 2.1',
  why: 'A short line in bold reads as a title.',
  conversion: { type: 'heading', level: 2 },
  key: 'bold-line-heading:text:Water damage',
};

let root: HTMLElement;
let menu: HintMenu;
let used: boolean;
let block: readonly EditorHint[] = [];
const editor = {
  blockHints: vi.fn((shown: EditorHint) => (block.length > 0 ? block : [shown])),
  useHint: vi.fn(() => used),
  dismissHint: vi.fn(),
  setDismissedHints: vi.fn((keys: readonly string[]) => keys.filter((key) => key !== 'gone')),
  hintBox: vi.fn(() => ({ top: 100, bottom: 120, left: 200 })),
  focus: vi.fn(),
};
const host = { flush: vi.fn(), say: vi.fn(), keep: vi.fn(), openAction: vi.fn() };

beforeEach(() => {
  root = document.createElement('div');
  root.hidden = true;
  document.body.append(root);
  used = true;
  block = [];
  for (const fn of [...Object.values(editor), ...Object.values(host)]) fn.mockClear();
  menu = createHintMenu(root, { ...host, editor: () => editor as unknown as StanzaEditor }, false);
});
afterEach(() => {
  document.body.replaceChildren();
});

const key = (name: string): void => {
  document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
};

describe('the menu of a block with several hints (ADR 0135)', () => {
  const typed = (text: string, from: number): EditorHint => ({
    kind: 'typed-reference',
    from: 10,
    to: 60,
    label: `Make reference: ${text}`,
    why: 'A typed number or key goes stale.',
    conversion: { type: 'reference', kind: 'figure', target: 'aaaaaaaaaa', word: 7 },
    span: { from, to: from + text.length },
    key: `typed-reference@${text}:text:See figure 1 and table 2.`,
  });

  it('lists each hint with its own conversion and Dismiss, the one opened focused', () => {
    const figure = typed('figure 1', 15);
    const table = typed('table 2', 28);
    block = [figure, table];
    menu.open(table);
    expect([...root.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Make reference: figure 1 Enter',
      'Dismiss: figure 1 Delete',
      'Make reference: table 2 Enter',
      'Dismiss: table 2 Delete',
    ]);
    expect(document.activeElement?.textContent).toBe('Make reference: table 2 Enter');
    key('Delete');
    expect(editor.dismissHint).toHaveBeenCalledWith(table);
  });
});

describe('the menu of a hint (ADR 0132)', () => {
  it('opens at the button with why, the conversion and Dismiss, the conversion focused', () => {
    menu.open(hint);
    expect(root.hidden).toBe(false);
    expect(root.textContent).toContain('A short line in bold reads as a title.');
    expect([...root.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Make heading 2.1 Enter',
      'Dismiss for this block Delete',
    ]);
    expect(document.activeElement?.textContent).toBe('Make heading 2.1 Enter');
    expect(root.style.top).toBe('124px');
  });

  it('uses the hint as an edit of its own, and says so', () => {
    menu.open(hint);
    root.querySelector('button')?.click();
    expect(host.flush).toHaveBeenCalledTimes(2);
    expect(editor.useHint).toHaveBeenCalledWith(hint);
    expect(host.say).toHaveBeenCalledWith('Done: Make heading 2.1.');
    expect(root.hidden).toBe(true);
  });

  it('opens the Properties tab for a hint that writes keimeno.yaml, and changes nothing (ADR 0134)', () => {
    const records: EditorHint = {
      ...hint,
      kind: 'create-records',
      label: 'Add properties to these sections…',
      conversion: { type: 'open', action: 'create-data-set' },
      key: 'create-records:text:B-1: First',
    };
    menu.open(records);
    root.querySelector('button')?.click();
    expect(host.openAction).toHaveBeenCalledWith(records);
    expect(editor.useHint).not.toHaveBeenCalled();
    expect(host.flush).not.toHaveBeenCalled();
    expect(host.say).toHaveBeenCalledWith(
      'Add properties to these sections: in the Properties tab.',
    );
    expect(root.hidden).toBe(true);
  });

  it('dismisses with Delete, and gives the host every dismissed key', () => {
    menu.start(['bold-line-heading:id:abcdefghij']);
    menu.open(hint);
    key('Delete');
    expect(editor.dismissHint).toHaveBeenCalledWith(hint);
    expect(host.keep).toHaveBeenCalledWith([
      'bold-line-heading:id:abcdefghij',
      'bold-line-heading:text:Water damage',
    ]);
    expect(root.hidden).toBe(true);
  });

  it('closes with Escape and gives the focus back to the text', () => {
    menu.open(hint);
    key('Escape');
    expect(root.hidden).toBe(true);
    expect(editor.focus).toHaveBeenCalled();
    expect(editor.useHint).not.toHaveBeenCalled();
  });

  it('drops the dismissals whose block is gone when a document opens', () => {
    menu.start(['kept', 'gone']);
    expect(host.keep).toHaveBeenCalledWith(['kept']);
    host.keep.mockClear();
    menu.start(['kept']);
    expect(host.keep).not.toHaveBeenCalled();
  });

  it('names the key of the platform in the live region', () => {
    expect(reachedText(hint, false)).toBe('Hint: Make heading 2.1. Ctrl+. to open.');
    expect(reachedText(hint, true)).toBe('Hint: Make heading 2.1. Cmd+. to open.');
  });
});
