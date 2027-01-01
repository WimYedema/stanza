// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RecordType } from '@stanza/core';
import { parseDocument, serializeDocument } from '@stanza/format';
import { fromEditorContent, toEditorContent } from './convert.js';
import { createStanzaEditor, stanzaExtensions, type StanzaEditor } from './editor.js';
import { OWN_KEY_CLASS, OwnKeys, ROW_KEY_CLASS } from './own-keys.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

/** Stanza's own key in a table of data (ADR 0145). */

const NOTE: RecordType = {
  name: 'note',
  label: 'Note',
  fields: [
    { name: 'name', label: 'Name', type: { kind: 'text' }, required: false },
    { name: 'size', label: 'Size', type: { kind: 'number' }, required: false },
  ],
};

const FRONT = '---\nkeimeno-format: 1\n---\n\n';
const TABLE = [
  '<!-- keimeno: #tb00000001 type="note" -->',
  '| Name | Size | key |',
  '| --- | --- | --- |',
  '| Fire | 3 | k7m2q9x4zb |',
  '| Flood | 4 | k7m2q9x4zc |',
  '',
].join('\n');

let element: HTMLElement;
let editors: { destroy(): void }[] = [];

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
});

afterEach(() => {
  for (const each of editors) each.destroy();
  editors = [];
  element.remove();
});

function open(body: string, more: { showKeys?: boolean } = {}): StanzaEditor {
  const parsed = parseDocument(`${FRONT}${body}`);
  expect(parsed.diagnostics).toEqual([]);
  const made = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parsed.document,
    recordTypes: [NOTE],
    ...more,
  });
  editors.push(made);
  return made;
}

/** A bare editor with the extension and keys that count up, to change the document directly. */
function bare(body: string): Editor {
  const parsed = parseDocument(`${FRONT}${body}`);
  let next = 0;
  const made = new Editor({
    element,
    extensions: [
      ...stanzaExtensions(
        () => COMMANDS_STYLESHEET.stylesheet,
        () => undefined,
      ),
      OwnKeys.configure({
        recordTypes: () => [NOTE],
        newKey: () => `knew00000${String((next += 1))}`,
      }),
    ],
    content: toEditorContent(parsed.document),
  });
  editors.push(made);
  return made;
}

const text = (api: StanzaEditor): string => {
  const { document: back } = api.getDocument();
  if (back === undefined) throw new Error('no document');
  return serializeDocument(back);
};

const META = parseDocument(FRONT).document.meta;
const bareText = (made: Editor): string => {
  const back = fromEditorContent(made.state.doc, META).document;
  if (back === undefined) throw new Error('no document');
  return serializeDocument(back);
};

describe("Stanza's own key in the editor (ADR 0145)", () => {
  it('is not shown, header and rows, and the file keeps it', () => {
    const api = open(TABLE);
    const hidden = [...element.querySelectorAll(`.${OWN_KEY_CLASS}`)];
    expect(hidden.map((cell) => cell.textContent)).toEqual(['key', 'k7m2q9x4zb', 'k7m2q9x4zc']);
    expect(element.querySelector(`.${ROW_KEY_CLASS}`)).toBeNull();
    expect(text(api)).toContain('| Fire | 3 | k7m2q9x4zb |');
  });

  it('is shown in a table whose type has a key field, and in a plain table', () => {
    open(TABLE.replace(' type="note"', '').replace('#tb00000001', '#tb00000001'));
    expect(element.querySelector(`.${OWN_KEY_CLASS}`)).toBeNull();
  });

  it('is drawn beside each row with Show keys, and taken away again', () => {
    const api = open(TABLE, { showKeys: true });
    const keys = (): string[] =>
      [...element.querySelectorAll(`.${ROW_KEY_CLASS}`)].map((key) => key.textContent);
    expect(keys()).toEqual(['k7m2q9x4zb', 'k7m2q9x4zc']);
    expect(api.keysShown()).toBe(true);
    api.setShowKeys(false);
    expect(keys()).toEqual([]);
    expect(api.keysShown()).toBe(false);
  });

  it('gives a row that + Row adds a new key', () => {
    const made = bare(TABLE);
    // The cursor in the cell "Flood", and a row after it.
    let at = 0;
    made.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === 'Flood') at = pos;
    });
    made.view.dispatch(made.state.tr.setSelection(TextSelection.create(made.state.doc, at)));
    made.commands.addRowAfter();
    expect(bareText(made)).toContain('|  |  | knew000001 |');
  });

  it('gives a row that repeats a key a new one, and leaves the first', () => {
    const made = bare(TABLE);
    let flood = 0;
    made.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === 'k7m2q9x4zc') flood = pos;
    });
    made.view.dispatch(made.state.tr.insertText('k7m2q9x4zb', flood, flood + 'k7m2q9x4zc'.length));
    expect(bareText(made)).toContain('| Fire | 3 | k7m2q9x4zb |');
    expect(bareText(made)).toContain('| Flood | 4 | knew000001 |');
  });

  it('keeps the cursor out of the hidden cell, on to the next row', () => {
    const made = bare(TABLE);
    let inKey = 0;
    let next = 0;
    made.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === 'k7m2q9x4zb') inKey = pos + 1;
      if (node.isText && node.text === 'Flood') next = pos;
    });
    made.view.dispatch(made.state.tr.setSelection(TextSelection.create(made.state.doc, inKey)));
    expect(made.state.selection.head).toBe(next);
  });
});
