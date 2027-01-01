// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BREAK_REPEATED_MESSAGE, BREAK_REPEATED_NOTICE } from './breaks.js';
import { runCommand } from './commands.js';
import { fromEditorContent, toEditorContent } from './convert.js';
import { stanzaExtensions } from './editor.js';
import type { Notice } from './notice.js';
import { isStyleName, type StyleName } from '@stanza/core';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

/** Breaks between parts in the editor (ADR 0117): Enter, the Break command, and what is dropped. */

const stylesheet = COMMANDS_STYLESHEET.stylesheet;

let element: HTMLElement;
let editor: Editor | undefined;
let notices: Notice[];

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
  notices = [];
});
afterEach(() => {
  editor?.destroy();
  editor = undefined;
  element.remove();
});

function open(...blocks: object[]): Editor {
  editor = new Editor({
    element,
    extensions: stanzaExtensions(
      () => stylesheet,
      (notice) => notices.push(notice),
    ),
    content: { type: 'doc', content: blocks },
  });
  return editor;
}

function press(key: string): void {
  editor?.view.dom.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );
}

const paragraph = (value: string) => ({
  type: 'paragraph',
  content: value === '' ? [] : [{ type: 'text', text: value }],
});

/** The top-level blocks, as their kind and their text. */
const blocks = (current: Editor): string[] => {
  const found: string[] = [];
  current.state.doc.forEach((node) => {
    found.push(node.type.name === 'paragraph' ? `p:${node.textContent}` : node.type.name);
  });
  return found;
};

const n = (value: string): StyleName => {
  if (!isStyleName(value)) throw new Error(`invalid style name ${value}`);
  return value;
};

/** The index of the top-level block that holds the cursor. */
const cursorBlock = (current: Editor): number => current.state.selection.$from.index(0);

describe('Enter and breaks', () => {
  it('makes a break of a second Enter at the end of a paragraph, with the cursor after it', () => {
    const current = open(paragraph('A'));
    current.commands.setTextSelection(2);
    press('Enter');
    expect(blocks(current)).toEqual(['p:A', 'p:']);
    press('Enter');
    expect(blocks(current)).toEqual(['p:A', 'break', 'p:']);
    expect(cursorBlock(current)).toBe(2);
  });

  it('does nothing on a third Enter, and says why', () => {
    const current = open(paragraph('A'));
    current.commands.setTextSelection(2);
    press('Enter');
    press('Enter');
    press('Enter');
    expect(blocks(current)).toEqual(['p:A', 'break', 'p:']);
    expect(notices).toEqual([{ code: BREAK_REPEATED_NOTICE, message: BREAK_REPEATED_MESSAGE }]);
  });

  it('makes a break of a second Enter at the start of a paragraph', () => {
    const current = open(paragraph('A'), paragraph('B'));
    current.commands.setTextSelection(4);
    press('Enter');
    expect(blocks(current)).toEqual(['p:A', 'p:', 'p:B']);
    press('Enter');
    expect(blocks(current)).toEqual(['p:A', 'break', 'p:B']);
    expect(cursorBlock(current)).toBe(2);
    press('Enter');
    expect(blocks(current)).toEqual(['p:A', 'break', 'p:', 'p:B']);
  });

  it('does nothing in an empty paragraph of a table cell', () => {
    const current = open({
      type: 'table',
      content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [paragraph('')] }] }],
    });
    const before = current.state.doc;
    current.commands.setTextSelection(4);
    press('Enter');
    expect(current.state.doc.eq(before)).toBe(true);
  });

  it('drops an empty paragraph that the cursor leaves, as the file would', () => {
    const current = open(paragraph('A'), paragraph('B'));
    current.commands.setTextSelection(2);
    press('Enter');
    expect(blocks(current)).toEqual(['p:A', 'p:', 'p:B']);
    current.commands.setTextSelection(2);
    expect(blocks(current)).toEqual(['p:A', 'p:B']);
  });

  it('keeps the only block of a document, empty as it is', () => {
    const current = open(paragraph(''));
    current.commands.setTextSelection(1);
    current.commands.selectAll();
    expect(blocks(current)).toEqual(['p:']);
  });
});

describe('the Break command', () => {
  const run = (current: Editor) =>
    runCommand(
      current.state,
      (tr) => {
        current.view.dispatch(tr);
      },
      { type: 'insert-break' },
      stylesheet,
    );

  it('puts a break after the block at the cursor, and the cursor in a paragraph after it', () => {
    const current = open(paragraph('A'), paragraph('B'));
    current.commands.setTextSelection(1);
    expect(run(current).ok).toBe(true);
    expect(blocks(current)).toEqual(['p:A', 'break', 'p:', 'p:B']);
    expect(cursorBlock(current)).toBe(2);
  });

  it('refuses a break next to a break', () => {
    const current = open(paragraph('A'), { type: 'break' }, paragraph('B'));
    current.commands.setTextSelection(1);
    expect(run(current)).toMatchObject({ ok: false, reason: 'break-repeated' });
  });
});

describe('a break in the conversion', () => {
  it('goes to the editor and back with its style', () => {
    const document = {
      meta: { fields: {} },
      blocks: [
        { type: 'paragraph' as const, content: [{ type: 'text' as const, text: 'A', marks: [] }] },
        { type: 'break' as const, style: n('scene') },
        { type: 'paragraph' as const, content: [{ type: 'text' as const, text: 'B', marks: [] }] },
      ],
    };
    const current = open(...(toEditorContent(document).content ?? []));
    const back = fromEditorContent(current.state.doc, document.meta);
    expect(back.diagnostics).toEqual([]);
    expect(back.document?.blocks[1]).toEqual({ type: 'break', style: 'scene' });
  });
});
