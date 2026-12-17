// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stanzaExtensions } from './editor.js';
import type { Notice } from './notice.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';
import { closingMark } from './typing-shortcuts.js';

const stylesheet = COMMANDS_STYLESHEET.stylesheet;

let element: HTMLElement;
let editor: Editor | undefined;
let notices: Notice[];
/** The document each time the editor said that the characters of a shortcut were typed. */
let typed: unknown[];

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
  notices = [];
  typed = [];
});
afterEach(() => {
  editor?.destroy();
  editor = undefined;
  element.remove();
});

function open(...blocks: object[]): Editor {
  const extensions = stanzaExtensions(
    () => stylesheet,
    (notice) => notices.push(notice),
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    () => typed.push(editor?.getJSON()),
  );
  editor = new Editor({ element, extensions, content: { type: 'doc', content: blocks } });
  return editor;
}

/** Types the text at the cursor, a character at a time, as the browser gives it. */
function type(current: Editor, text: string): void {
  for (const character of text) {
    const { view } = current;
    const { from, to } = view.state.selection;
    const handled = view.someProp('handleTextInput', (f) =>
      f(view, from, to, character, () => view.state.tr.insertText(character, from, to)),
    );
    if (handled !== true) view.dispatch(view.state.tr.insertText(character, from, to));
  }
}

function press(key: string): void {
  editor?.view.dom.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );
}

/** Puts the cursor at the end of the text of the first block. */
function atEndOfFirst(current: Editor): void {
  const end = current.state.doc.child(0).nodeSize - 1;
  current.view.dispatch(
    current.state.tr.setSelection(TextSelection.create(current.state.doc, end)),
  );
}

const empty = { type: 'paragraph' };
const paragraph = (value: string) => ({
  type: 'paragraph',
  content: [{ type: 'text', text: value }],
});

interface Block {
  type: string;
  attrs?: Record<string, unknown>;
  content?: Block[];
  text?: string;
  marks?: { type: string }[];
}
const blocks = (current: Editor): Block[] => (current.getJSON() as { content: Block[] }).content;
const textOf = (block: Block | undefined): string =>
  block?.text ?? (block?.content ?? []).map(textOf).join('');

describe('typed list markers (B-332)', () => {
  it.each(['-', '*', '•'])('makes a bulleted list of "%s" and a space', (marker) => {
    const current = open(empty);
    type(current, `${marker} item`);
    const [list] = blocks(current);
    expect(list?.type).toBe('bulletList');
    expect(textOf(list)).toBe('item');
  });

  it.each(['1.', '1)'])('makes a numbered list of "%s" and a space', (marker) => {
    const current = open(empty);
    type(current, `${marker} item`);
    expect(blocks(current)[0]?.type).toBe('orderedList');
    expect(textOf(blocks(current)[0])).toBe('item');
  });

  it('leaves other numbers, and markers after text, as text', () => {
    const current = open(empty);
    type(current, '2. two - three');
    expect(blocks(current)[0]).toMatchObject({ type: 'paragraph' });
    expect(textOf(blocks(current)[0])).toBe('2. two - three');
  });

  it('changes the kind of the list at the start of an empty item', () => {
    const current = open({
      type: 'bulletList',
      content: [{ type: 'listItem', content: [empty] }],
    });
    type(current, '1. one');
    expect(blocks(current)[0]?.type).toBe('orderedList');
    expect(textOf(blocks(current)[0])).toBe('one');
  });

  it('leaves the marker of the same kind in an empty item as text', () => {
    const current = open({ type: 'bulletList', content: [{ type: 'listItem', content: [empty] }] });
    type(current, '- ');
    expect(blocks(current)[0]?.type).toBe('bulletList');
    expect(textOf(blocks(current)[0])).toBe('- ');
  });

  it('does not convert in a heading or a code block', () => {
    const current = open({ type: 'heading', attrs: { level: 1 } });
    type(current, '- a');
    expect(blocks(current)[0]?.type).toBe('heading');
    expect(textOf(blocks(current)[0])).toBe('- a');
    const code = open({ type: 'codeBlock' });
    type(code, '- a');
    expect(textOf(blocks(code)[0])).toBe('- a');
  });

  it('makes a list in a table cell', () => {
    const cell = (type: string) => ({ type, content: [empty] });
    const current = open({
      type: 'table',
      content: [
        { type: 'tableRow', content: [cell('tableHeader')] },
        { type: 'tableRow', content: [cell('tableCell')] },
      ],
    });
    // Into the cell of the second row.
    let inCell = 0;
    current.state.doc.descendants((node, pos) => {
      if (node.type.name === 'tableCell') inCell = pos + 2;
    });
    current.view.dispatch(
      current.state.tr.setSelection(TextSelection.create(current.state.doc, inCell)),
    );
    type(current, '- a');
    let lists = 0;
    current.state.doc.descendants((node) => {
      if (node.type.name === 'bulletList') lists += 1;
    });
    expect(lists).toBe(1);
  });
});

describe('typed headings (B-350)', () => {
  const heading = (level: number) => ({
    type: 'heading',
    attrs: { level },
    content: [{ type: 'text', text: 'Above' }],
  });

  it.each([1, 2, 3, 6])('makes a heading of level %i', (level) => {
    const above = Array.from({ length: level - 1 }, (_, index) => heading(index + 1));
    const current = open(...above, empty);
    current.commands.focus('end');
    type(current, `${'#'.repeat(level)} Title`);
    expect(blocks(current)[level - 1]).toMatchObject({ type: 'heading', attrs: { level } });
    expect(textOf(blocks(current)[level - 1])).toBe('Title');
  });

  it('refuses a heading two levels below the one before, and leaves the characters', () => {
    const current = open(empty);
    type(current, '### x');
    expect(blocks(current)[0]?.type).toBe('paragraph');
    expect(textOf(blocks(current)[0])).toBe('### x');
    expect(notices.map((n) => n.code)).toEqual(['heading-level']);
  });

  it('leaves seven hashes, and a hash in a list, as text', () => {
    const current = open(empty);
    type(current, '####### x');
    expect(blocks(current)[0]?.type).toBe('paragraph');
    const list = open({ type: 'bulletList', content: [{ type: 'listItem', content: [empty] }] });
    type(list, '# x');
    expect(blocks(list)[0]?.type).toBe('bulletList');
    expect(textOf(blocks(list)[0])).toBe('# x');
  });
});

describe('typed code blocks and breaks on Enter (B-350)', () => {
  it('makes a code block of three backticks, with a language', () => {
    const current = open(paragraph('```ts'));
    atEndOfFirst(current);
    press('Enter');
    expect(blocks(current)[0]).toMatchObject({ type: 'codeBlock', attrs: { language: 'ts' } });
    expect(textOf(blocks(current)[0])).toBe('');
  });

  it.each(['***', '---'])('makes a break of "%s"', (marker) => {
    const current = open(paragraph('before'), paragraph(marker));
    current.view.dispatch(
      current.state.tr.setSelection(
        TextSelection.create(current.state.doc, current.state.doc.content.size - 1),
      ),
    );
    press('Enter');
    expect(blocks(current).map((b) => b.type)).toEqual(['paragraph', 'break', 'paragraph']);
  });

  it('leaves Enter as it is after other text', () => {
    const current = open(paragraph('** not'));
    atEndOfFirst(current);
    press('Enter');
    expect(blocks(current).map((b) => b.type)).toEqual(['paragraph', 'paragraph']);
  });
});

describe('typed marks (B-350)', () => {
  it.each([
    ['**bold**', 'strong'],
    ['*it*', 'emphasis'],
    ['_it_', 'emphasis'],
    ['`code`', 'code'],
  ])('makes a mark of %s', (typedText, mark) => {
    const current = open(empty);
    type(current, `a ${typedText} b`);
    const runs = blocks(current)[0]?.content ?? [];
    expect(runs.map((run) => run.text)).toEqual(['a ', typedText.replace(/[*_`]/gu, ''), ' b']);
    expect(runs[1]?.marks).toEqual([{ type: mark }]);
    // What is typed after the mark is without it.
    expect(runs[2]?.marks).toBeUndefined();
  });

  it('leaves snake_case, products and spaced stars as text', () => {
    const current = open(empty);
    type(current, 'snake_case_name 2 * 3 * 4 a * b*');
    expect(blocks(current)[0]?.content).toEqual([
      { type: 'text', text: 'snake_case_name 2 * 3 * 4 a * b*' },
    ]);
  });

  it('refuses a mark that the style does not allow, and leaves the characters', () => {
    const current = open({ type: 'heading', attrs: { level: 6 } });
    type(current, '**x**');
    expect(textOf(blocks(current)[0])).toBe('**x**');
    expect(notices.map((n) => n.code)).toEqual(['mark-not-allowed']);
  });

  it('makes marks in a heading', () => {
    const current = open({ type: 'heading', attrs: { level: 1 } });
    type(current, '*x*');
    expect(blocks(current)[0]?.content?.[0]?.marks).toEqual([{ type: 'emphasis' }]);
  });

  it('finds the opening of a mark', () => {
    expect(closingMark('**bold*', '*')).toEqual({ open: 0, length: 2, mark: 'strong' });
    expect(closingMark('x *it', '*')).toEqual({ open: 2, length: 1, mark: 'emphasis' });
    expect(closingMark('**bold', '*')).toBeUndefined();
    expect(closingMark('a *', '*')).toBeUndefined();
    expect(closingMark('* a ', '*')).toBeUndefined();
    expect(closingMark('x`', '`')).toBeUndefined();
  });
});

describe('taking a shortcut back (ADR 0128)', () => {
  it('puts back the characters on Backspace straight after', () => {
    const current = open(empty);
    type(current, '- ');
    expect(blocks(current)[0]?.type).toBe('bulletList');
    press('Backspace');
    expect(blocks(current)[0]).toMatchObject({ type: 'paragraph' });
    expect(textOf(blocks(current)[0])).toBe('- ');
    expect(current.state.selection.from).toBe(3);
  });

  it('puts back a heading and a mark', () => {
    const current = open(empty);
    type(current, '# ');
    expect(blocks(current)[0]?.type).toBe('heading');
    press('Backspace');
    expect(blocks(current)[0]?.type).toBe('paragraph');
    expect(textOf(blocks(current)[0])).toBe('# ');
    const marked = open(empty);
    type(marked, '**b**');
    press('Backspace');
    expect(blocks(marked)[0]?.content).toEqual([{ type: 'text', text: '**b**' }]);
  });

  it('puts back the text of a break', () => {
    const current = open(paragraph('***'));
    atEndOfFirst(current);
    press('Enter');
    press('Backspace');
    expect(blocks(current).map((b) => b.type)).toEqual(['paragraph']);
    expect(textOf(blocks(current)[0])).toBe('***');
  });

  it('does not take it back after another change', () => {
    const current = open(empty);
    type(current, '- a');
    press('Backspace');
    // The shortcut is not taken back: the list and its text stay.
    expect(blocks(current)[0]?.type).toBe('bulletList');
  });

  it('tells the host of the typed characters before it converts', () => {
    const current = open(empty);
    type(current, '- ');
    expect(typed).toHaveLength(1);
    expect(textOf((typed[0] as { content: Block[] }).content[0])).toBe('- ');
    const fenced = open(paragraph('```'));
    atEndOfFirst(fenced);
    typed = [];
    press('Enter');
    expect(typed).toHaveLength(1);
  });
});

describe('typed web addresses (B-391)', () => {
  /** The text of the first block, with the address of each link after it in brackets. */
  const linked = (current: Editor): string => {
    const first = blocks(current)[0] as
      | { content?: { text?: string; marks?: { type: string; attrs?: { href?: string } }[] }[] }
      | undefined;
    return (first?.content ?? [])
      .map((run) => {
        const href = run.marks?.find((mark) => mark.type === 'link')?.attrs?.href;
        return href === undefined ? (run.text ?? '') : `[${run.text ?? ''}](${href})`;
      })
      .join('');
  };

  it('makes a link of an address that a space ends, and what follows is no link', () => {
    const current = open(empty);
    type(current, 'See https://example.com/a?b=1 now');
    expect(linked(current)).toBe('See [https://example.com/a?b=1](https://example.com/a?b=1) now');
  });

  it('leaves the punctuation after it out, and makes https of www', () => {
    const current = open(empty);
    type(current, 'At www.example.com. Or (https://example.com/x) ');
    expect(linked(current)).toBe(
      'At [www.example.com](https://www.example.com). Or ([https://example.com/x](https://example.com/x)) ',
    );
  });

  it('makes a link of an address that Enter ends, and Enter splits the block', () => {
    const current = open(paragraph('Go to https://example.com'));
    atEndOfFirst(current);
    press('Enter');
    expect(linked(current)).toBe('Go to [https://example.com](https://example.com)');
    expect(blocks(current)).toHaveLength(2);
  });

  it('takes the link back with Backspace straight after, and keeps the space', () => {
    const current = open(empty);
    type(current, 'https://example.com ');
    press('Backspace');
    expect(linked(current)).toBe('https://example.com ');
  });

  it('keeps as text what is no address, and an address in code', () => {
    const current = open(empty);
    type(current, 'http://nohost and https:// and file.txt ');
    expect(linked(current)).toBe('http://nohost and https:// and file.txt ');
    const code = open({ type: 'codeBlock' });
    type(code, 'https://example.com ');
    expect(JSON.stringify(blocks(code))).not.toContain('link');
  });

  it('says the editor typed the address before it made the link, for one step of Undo', () => {
    const current = open(empty);
    type(current, 'https://example.com ');
    expect(typed).toHaveLength(1);
    expect(JSON.stringify(typed[0])).not.toContain('"link"');
  });
});
