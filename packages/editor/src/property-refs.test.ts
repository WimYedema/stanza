// @vitest-environment jsdom
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseDocument, serializeDocument } from '@stanza/format';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import {
  PROPERTY_REF_EMPTY_CLASS,
  PROPERTY_REF_MISSING_CLASS,
  type PropertyReader,
} from './property-refs.js';
import { PROPERTY_REF_CLASS } from './schema.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

/** References that show a property in the editor (ADR 0178). */

const TEXT = `---
keimeno-format: 3
title: "Note"
---

<!-- keimeno: #hh00000001 -->
# Pumps

See ![title](keimeno:title:hh00000001) by ![owner](keimeno:field:owner:hh00000001).

A [pump](#hh00000001) here.
`;

const read: PropertyReader = ({ property, target }) =>
  property === 'field:owner'
    ? { kind: 'text', text: 'Ann' }
    : property === 'field:level'
      ? { kind: 'empty', message: 'Level has no value there' }
      : target === undefined && property === 'title'
        ? { kind: 'text', text: 'Note' }
        : { kind: 'unknown', message: 'there is no such property' };

let element: HTMLElement;
let editor: StanzaEditor;

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
  editor = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parseDocument(TEXT).document,
    properties: read,
  });
});
afterEach(() => {
  editor.destroy();
  element.remove();
});

const text = (): string => {
  const { document: back, diagnostics } = editor.getDocument();
  if (back === undefined) throw new Error(JSON.stringify(diagnostics));
  return serializeDocument(back);
};
const shown = (): (string | null)[] =>
  [...element.querySelectorAll(`.${PROPERTY_REF_CLASS}`)].map((each) => each.textContent);
const view = (): EditorView =>
  (element.querySelector('.ProseMirror') as unknown as { editor: { view: EditorView } }).editor
    .view;
/** Selects the nth atom, or puts the cursor in the text. */
function select(what: number | string): void {
  const { state } = view();
  let count = 0;
  let at = -1;
  state.doc.descendants((node, pos) => {
    if (typeof what === 'number' && node.type.name === 'propertyRef') {
      if (count === what) at = pos;
      count += 1;
    }
    if (typeof what === 'string' && at < 0 && node.isText && node.text?.includes(what) === true) {
      at = pos + node.text.indexOf(what) + 1;
    }
  });
  if (at < 0) throw new Error(`Nothing ${String(what)}.`);
  view().dispatch(
    state.tr.setSelection(
      typeof what === 'number'
        ? NodeSelection.create(state.doc, at)
        : TextSelection.create(state.doc, at),
    ),
  );
}

describe('a reference that shows a property in the editor', () => {
  it('is drawn as its value, a title from the page as it is now, and written as it was', () => {
    expect(shown()).toEqual(['Pumps', 'Ann']);
    expect(text()).toBe(TEXT);
    select('Pumps');
    view().dispatch(view().state.tr.insertText('ower '));
    expect(shown()).toEqual(['Power umps', 'Ann']);
  });

  it('is drawn again when the project is read, and marks what is empty or not there', () => {
    editor.setProperties(() => ({ kind: 'empty', message: 'Owner has no value there' }));
    const owner = element.querySelectorAll<HTMLElement>(`.${PROPERTY_REF_CLASS}`)[1];
    expect(owner?.textContent).toBe('owner');
    expect(owner?.classList.contains(PROPERTY_REF_EMPTY_CLASS)).toBe(true);
    expect(owner?.title).toBe('Shows nothing: Owner has no value there.');
    editor.setProperties(() => ({ kind: 'unknown', message: 'x' }));
    expect(owner?.classList.contains(PROPERTY_REF_MISSING_CLASS)).toBe(true);
  });

  it('changes between the text, and a property, in place', () => {
    select('pump');
    expect(editor.getReferenceAt()).toMatchObject({
      shows: 'text',
      target: 'hh00000001',
      text: 'pump',
    });
    expect(editor.run({ type: 'set-reference-shows', shows: 'title' }).ok).toBe(true);
    expect(text()).toContain('A ![title](keimeno:title:hh00000001) here.');
    expect(editor.getReferenceAt()).toMatchObject({ shows: 'title', text: 'Pumps' });
    expect(editor.run({ type: 'set-reference-shows', shows: 'text' }).ok).toBe(true);
    expect(text()).toContain('A [Pumps](#hh00000001) here.');
    // The heading has no number in this stylesheet.
    expect(editor.check({ type: 'set-reference-shows', shows: 'number' }).ok).toBe(false);
  });

  it('is inserted at the cursor, and not in a heading', () => {
    select('here.');
    expect(editor.run({ type: 'insert-property-reference', property: 'title' }).ok).toBe(true);
    expect(text()).toContain('h![title](keimeno:title)ere.');
    select('Pumps');
    expect(editor.run({ type: 'insert-property-reference', property: 'title' })).toMatchObject({
      ok: false,
    });
  });

  it('counts as a reference to its target, and is copied and pasted as itself', () => {
    expect(editor.referencesTo('hh00000001')).toHaveLength(3);
    const { state } = view();
    const from = state.doc.child(0).nodeSize;
    const { dom } = view().serializeForClipboard(
      state.doc.slice(from, from + state.doc.child(1).nodeSize),
    );
    view().dispatch(
      state.tr.setSelection(TextSelection.create(state.doc, state.doc.content.size - 1)),
    );
    view().pasteHTML(dom.innerHTML, new Event('paste') as unknown as ClipboardEvent);
    expect(text().match(/keimeno:field:owner:hh00000001/g)).toHaveLength(2);
  });
});
