// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import { GapCursor as GapCursorSelection } from '@tiptap/pm/gapcursor';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stanzaExtensions } from './editor.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

const stylesheet = COMMANDS_STYLESHEET.stylesheet;

let element: HTMLElement;
let editor: Editor | undefined;

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
});
afterEach(() => {
  editor?.destroy();
  editor = undefined;
  element.remove();
});

const table = {
  type: 'table',
  content: [
    {
      type: 'tableRow',
      content: [
        {
          type: 'tableHeader',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Head' }] }],
        },
      ],
    },
  ],
};

function open(...blocks: object[]): Editor {
  editor = new Editor({
    element,
    extensions: stanzaExtensions(
      () => stylesheet,
      () => undefined,
    ),
    content: { type: 'doc', content: blocks },
  });
  return editor;
}

describe('the gap cursor', () => {
  it('can stand before a table that is the first block', () => {
    const current = open(table);
    current.view.dispatch(
      current.state.tr.setSelection(new GapCursorSelection(current.state.doc.resolve(0))),
    );
    expect(current.state.selection).toBeInstanceOf(GapCursorSelection);
  });

  it('can stand after a table that is the last block', () => {
    const current = open(table);
    const end = current.state.doc.content.size;
    current.view.dispatch(
      current.state.tr.setSelection(new GapCursorSelection(current.state.doc.resolve(end))),
    );
    expect(current.state.selection).toBeInstanceOf(GapCursorSelection);
  });

  it('makes a paragraph of the text typed before the table', () => {
    const current = open(table);
    current.view.dispatch(
      current.state.tr.setSelection(new GapCursorSelection(current.state.doc.resolve(0))),
    );
    current.view.dom.dispatchEvent(
      new InputEvent('beforeinput', {
        data: 'x',
        inputType: 'insertCompositionText',
        bubbles: true,
        cancelable: true,
      }),
    );
    const blocks = current.state.doc.children.map((node) => node.type.name);
    expect(blocks).toEqual(['paragraph', 'table']);
  });

  /** The editor with the gap cursor after its last block, a table. */
  function afterTable(): Editor {
    const current = open(table);
    const end = current.state.doc.content.size;
    current.view.dispatch(
      current.state.tr.setSelection(new GapCursorSelection(current.state.doc.resolve(end))),
    );
    return current;
  }

  it('makes a paragraph of the text typed after a table, not its caption (B-440)', () => {
    const current = afterTable();
    const { view } = current;
    const end = view.state.doc.content.size;
    const typed = view.someProp('handleTextInput', (handle) =>
      handle(view, end, end, 'After', () => view.state.tr.insertText('After')),
    );
    expect(typed).toBe(true);
    expect(view.state.doc.children.map((node) => node.type.name)).toEqual(['table', 'paragraph']);
    expect(view.state.doc.lastChild?.textContent).toBe('After');
    expect(view.state.selection.from).toBe(view.state.doc.content.size - 1);
  });

  it('makes an empty paragraph after a table on Enter (B-440)', () => {
    const current = afterTable();
    current.view.dom.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
    const blocks = current.state.doc.children.map((node) => node.type.name);
    expect(blocks).toEqual(['table', 'paragraph']);
    expect(current.state.selection.$from.parent.type.name).toBe('paragraph');
  });
});

describe('the gap cursor beside a note (B-478)', () => {
  const note = {
    type: 'note',
    attrs: { kind: 'note' },
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Mind the step.' }] }],
  };

  it('can stand before a note, after it, and between it and a table', () => {
    const current = open(note, table);
    const { doc } = current.state;
    for (const pos of [0, doc.child(0).nodeSize, doc.content.size]) {
      current.view.dispatch(
        current.state.tr.setSelection(new GapCursorSelection(current.state.doc.resolve(pos))),
      );
      expect(current.state.selection).toBeInstanceOf(GapCursorSelection);
      expect(current.state.selection.from).toBe(pos);
    }
  });
});
