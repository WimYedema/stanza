// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TextSelection } from '@tiptap/pm/state';
import { parseDocument, serializeDocument } from '@stanza/format';
import { Editor } from '@tiptap/core';
import { createStanzaEditor, stanzaExtensions, type StanzaEditor } from './editor.js';
import { fromEditorContent, toEditorContent } from './convert.js';
import { Notes, type NoteSuggestions } from './notes.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

/** Notes in the editor (ADR 0157). */

let element: HTMLElement;
let editor: StanzaEditor | undefined;
let offered: (NoteSuggestions | undefined)[];

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
  offered = [];
});
afterEach(() => {
  editor?.destroy();
  editor = undefined;
  typing?.destroy();
  typing = undefined;
  document.body.replaceChildren();
});

const FRONT = '---\nkeimeno-format: 1\n---\n\n';

function open(text: string): StanzaEditor {
  editor = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parseDocument(FRONT + text).document,
    onNoteSuggestions: (suggestions) => offered.push(suggestions),
  });
  editor.setEditable(true);
  return editor;
}

let typing: Editor | undefined;

/** An editor with the notes extension, whose view a test can type into. */
function openTyping(text: string): Editor {
  const parsed = parseDocument(FRONT + text).document;
  typing = new Editor({
    element,
    extensions: [
      ...stanzaExtensions(
        () => COMMANDS_STYLESHEET.stylesheet,
        () => undefined,
      ),
      Notes.configure({ changed: (suggestions) => offered.push(suggestions) }),
    ],
    content: toEditorContent(parsed),
  });
  return typing;
}

const view = () => {
  if (typing === undefined) throw new Error('No editor.');
  return typing.view;
};

/** Types text at the start of the first paragraph. */
function typeAtStart(text: string): void {
  const v = view();
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1)));
  for (const character of text) {
    const { from } = v.state.selection;
    v.dispatch(v.state.tr.insertText(character, from));
  }
}

const press = (key: string): void => {
  view().dom.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
};

const written = (): string => {
  const document =
    typing !== undefined
      ? fromEditorContent(typing.state.doc, { fields: {} }).document
      : editor?.getDocument().document;
  if (document === undefined) throw new Error('No document.');
  return serializeDocument(document).slice(FRONT.length);
};

describe('notes in the editor (ADR 0157)', () => {
  it('offers the kinds after "> " at the start of a paragraph, Note first, and Enter makes it', () => {
    openTyping('Do not open the valve.\n');
    typeAtStart('> ');
    expect(offered.at(-1)).toMatchObject({
      kinds: ['note', 'tip', 'important', 'warning', 'caution'],
      highlighted: 0,
    });
    press('ArrowDown');
    press('ArrowDown');
    press('ArrowDown');
    press('Enter');
    expect(offered.at(-1)).toBeUndefined();
    expect(written()).toBe('> [!WARNING]\n> Do not open the valve.\n');
  });

  it('leaves "> " as text when the typing goes on, or after Escape', () => {
    openTyping('Users.\n');
    typeAtStart('> 1');
    expect(offered.at(-1)).toBeUndefined();
    expect(written()).not.toContain('[!');
    typing?.destroy();
    openTyping('Users.\n');
    typeAtStart('> ');
    press('Escape');
    expect(offered.at(-1)).toBeUndefined();
    press('Enter');
    expect(written()).not.toContain('[!');
  });

  it('is left with Enter in its empty last paragraph, as a list is (B-478)', () => {
    openTyping('> [!NOTE]\n> Mind the step.\n');
    const v = view();
    v.dispatch(v.state.tr.setSelection(TextSelection.atEnd(v.state.doc)));
    press('Enter');
    expect(v.state.doc.childCount).toBe(1);
    press('Enter');
    expect(v.state.doc.children.map((node) => node.type.name)).toEqual(['note', 'paragraph']);
    v.dispatch(v.state.tr.insertText('After.'));
    expect(written()).toBe('> [!NOTE]\n> Mind the step.\n\nAfter.\n');
  });

  it('becomes a paragraph with Enter when it holds nothing', () => {
    openTyping('> [!NOTE]\n> x\n');
    const v = view();
    v.dispatch(v.state.tr.delete(2, 3));
    press('Enter');
    expect(v.state.doc.children.map((node) => node.type.name)).toEqual(['paragraph']);
  });

  it('inserts a note, and changes the kind of the note the cursor is in', () => {
    const current = open('Text.\n');
    expect(current.run({ type: 'insert-note', kind: 'tip' })).toEqual({ ok: true });
    expect(current.noteAt()?.kind).toBe('tip');
    expect(current.run({ type: 'set-note-kind', kind: 'caution' })).toEqual({ ok: true });
    expect(current.noteAt()?.kind).toBe('caution');
    expect(current.run({ type: 'set-note-kind', kind: 'caution' }).ok).toBe(false);
  });

  it('offers no style and no code block in a note, whose blocks take its style (B-442)', () => {
    const current = open('> [!WARNING]\n> Close it.\n>\n> - one\n');
    current.setPosition({ block: 0, offset: 2 });
    expect(current.getContext().inNote).toBe(true);
    const refused = current.run({ type: 'toggle-code-block' });
    expect(refused).toMatchObject({ ok: false, message: 'A note holds no code blocks.' });
    expect(written()).toBe('> [!WARNING]\n> Close it.\n> - one\n');
  });

  it('keeps a note with its paragraphs and lists through the editor', () => {
    open('> [!IMPORTANT]\n> Read this.\n>\n> - one\n> - two\n');
    expect(written()).toBe('> [!IMPORTANT]\n> Read this.\n> - one\n> - two\n');
    expect(element.querySelector('aside.stanza-note-important')?.getAttribute('data-label')).toBe(
      'Important',
    );
  });
});
