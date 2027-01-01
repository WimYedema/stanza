// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { parseDocument, serializeDocument } from '@stanza/format';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

/** Group rows and the footer row of a table in the editor (ADR 0184). */

let element: HTMLElement;
let editor: StanzaEditor | undefined;

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
});
afterEach(() => {
  editor?.destroy();
  editor = undefined;
  document.body.replaceChildren();
});

const table = (words: string): string => `---
keimeno-format: 1
---

Before.

<!-- keimeno: #tb00000001${words} -->
| Item | Cost |
| --- | --- |
| Design |  |
| Drawings | 10 |
| Building |  |
| Walls | 20 |
| Total | 30 |
`;

function open(text: string): StanzaEditor {
  editor = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parseDocument(text).document,
  });
  return editor;
}

/** Puts the cursor in the cell with this text. */
function cursorIn(text: string): void {
  const { view } = (element.querySelector('.ProseMirror') as unknown as { editor: Editor }).editor;
  let at: number | undefined;
  view.state.doc.descendants((node, pos) => {
    if (node.isText && node.text === text) at = pos + 1;
  });
  if (at === undefined) throw new Error(`No text "${text}".`);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at)));
}

const annotation = (api: StanzaEditor): string => {
  const { document: back } = api.getDocument();
  const text = serializeDocument(back ?? { meta: { fields: {} }, blocks: [] });
  return /<!-- keimeno: (.*) -->/.exec(text)?.[1] ?? '';
};
const marked = (cls: string): string[] =>
  [...element.querySelectorAll(`td.${cls}`)].map((cell) => cell.textContent);

describe('group rows and the footer row in the editor (ADR 0184)', () => {
  it('draws a group row as one cell, and with its cells while the cursor is in it', () => {
    open(table(' group-rows footer-row'));
    cursorIn('Before.');
    expect(marked('stanza-group-row')).toEqual(['Design', 'Building']);
    expect(element.querySelector('td.stanza-group-row')?.getAttribute('colspan')).toBe('2');
    expect(marked('stanza-group-rest')).toEqual(['', '']);
    expect(marked('stanza-footer-row')).toEqual(['Total', '30']);
    cursorIn('Design');
    expect(marked('stanza-group-row')).toEqual(['Design', '', 'Building']);
    expect(marked('stanza-group-rest')).toEqual(['']);
  });

  it('switches group rows on from one of them and says how many there are', () => {
    const api = open(table(''));
    cursorIn('Design');
    expect(api.getContext().tableRow).toBeUndefined();
    const on = api.run({ type: 'toggle-group-rows' });
    expect(on).toMatchObject({ ok: true, note: expect.stringContaining('2 rows') as string });
    expect(annotation(api)).toBe('#tb00000001 group-rows');
    expect(api.getContext().tableRow).toBe('group');
    expect(api.run({ type: 'toggle-group-rows' }).ok).toBe(true);
    expect(annotation(api)).toBe('#tb00000001');
  });

  it('refuses a row with other text, the header row and a table of data', () => {
    const api = open(table(''));
    cursorIn('Walls');
    expect(api.check({ type: 'toggle-group-rows' })).toMatchObject({
      ok: false,
      message: 'A group row has text in its first cell only. Empty the other cells first.',
    });
    expect(api.check({ type: 'toggle-footer-row' }).ok).toBe(false);
    cursorIn('Item');
    expect(api.check({ type: 'toggle-group-rows' })).toMatchObject({ reason: 'header-row' });
    api.destroy();
    const data = open(table(' type="cost"'));
    cursorIn('Design');
    expect(data.check({ type: 'toggle-group-rows' }).ok).toBe(false);
  });

  it('keeps the footer the last row, and none when it is deleted', () => {
    const api = open(table(''));
    cursorIn('Total');
    expect(api.run({ type: 'toggle-footer-row' })).toEqual({ ok: true });
    expect(annotation(api)).toBe('#tb00000001 footer-row');
    expect(api.run({ type: 'add-row', where: 'after' }).ok).toBe(true);
    expect(marked('stanza-footer-row')).toEqual(['Total', '30']);
    expect(element.querySelectorAll('tr')).toHaveLength(7);
    cursorIn('Total');
    expect(api.run({ type: 'delete-row' }).ok).toBe(true);
    expect(annotation(api)).toBe('#tb00000001');
    expect(marked('stanza-footer-row')).toEqual([]);
  });
});
