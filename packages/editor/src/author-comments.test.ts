// @vitest-environment jsdom
import { getSchema } from '@tiptap/core';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { afterEach, describe, expect, it } from 'vitest';
import { parseDocument, parseStylesheet, serializeDocument } from '@stanza/format';
import { authorComments, findComment, newCommentPlace, writeComment } from './author-comments.js';
import { fromEditorContent, toEditorContent } from './convert.js';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { schemaExtensions } from './schema.js';
import { COMMANDS_STYLESHEET_TEXT } from './styles.testing.js';

const schema = getSchema(schemaExtensions());

const TEXT = `---
keimeno-format: 4
title: "Pumps"
---

<!-- Ask the site manager to read this. -->

First.

<!-- From the supplier's manual. -->
<!-- Still to check. -->
<!-- keimeno: #k7m2q9x4zb -->
# Pumps

- One.
- Two.

<!-- Next year: the spare parts. -->
`;

const documentOf = (text: string) => {
  const { document, diagnostics } = parseDocument(text);
  expect(diagnostics.filter((each) => each.severity === 'error')).toEqual([]);
  return document;
};

const stateOf = (text: string): EditorState =>
  EditorState.create({ schema, doc: schema.nodeFromJSON(toEditorContent(documentOf(text))) });

const textOf = (state: EditorState): string => {
  const { document, diagnostics } = fromEditorContent(state.doc, documentOf(TEXT).meta);
  if (document === undefined) throw new Error(JSON.stringify(diagnostics));
  return serializeDocument(document);
};

describe('author comments in the editor (ADR 0192)', () => {
  it('come back from the editor as they went in', () => {
    expect(textOf(stateOf(TEXT))).toBe(TEXT);
  });

  it('are listed with what they are about', () => {
    expect(authorComments(stateOf(TEXT).doc)).toEqual([
      { about: 'document', index: 0, text: 'Ask the site manager to read this.' },
      { about: 1, index: 0, text: "From the supplier's manual." },
      { about: 1, index: 1, text: 'Still to check.' },
      { about: 'end', index: 0, text: 'Next year: the spare parts.' },
    ]);
  });

  it('are added after the others of the block at the cursor, changed and removed', () => {
    let state = stateOf(TEXT);
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 10)));
    const place = newCommentPlace(state);
    expect(place).toEqual({ about: 1, index: 2 });
    if (place === undefined) return;
    state = state.apply(writeComment(state, place, ' Two\nlines. ') ?? state.tr);
    expect(textOf(state)).toContain('<!--\nTwo\nlines.\n-->\n<!-- keimeno: #k7m2q9x4zb -->');
    state = state.apply(writeComment(state, { about: 1, index: 0 }, '') ?? state.tr);
    expect(authorComments(state.doc).filter(({ about }) => about === 1)).toEqual([
      { about: 1, index: 0, text: 'Still to check.' },
      { about: 1, index: 1, text: 'Two\nlines.' },
    ]);
    state = state.apply(writeComment(state, { about: 'document', index: 0 }, 'New.') ?? state.tr);
    state = state.apply(writeComment(state, { about: 'end', index: 0 }, '') ?? state.tr);
    expect(textOf(state)).toContain('<!-- New. -->\n\nFirst.');
    expect(textOf(state)).not.toContain('Next year');
  });

  it('writes nothing for the same text, an empty new one or a place that is gone', () => {
    const state = stateOf(TEXT);
    expect(writeComment(state, { about: 1, index: 1 }, 'Still to check. ')).toBeUndefined();
    expect(writeComment(state, { about: 2, index: 0 }, ' ')).toBeUndefined();
    expect(writeComment(state, { about: 9, index: 0 }, 'Text')).toBeUndefined();
  });

  it('finds a comment again in a document that was changed from outside', () => {
    const { doc } = stateOf(TEXT.replace('First.', 'First.\n\nMore.'));
    expect(findComment(doc, { about: 1, index: 1 }, 'Still to check.')).toEqual({
      about: 2,
      index: 1,
    });
    expect(findComment(doc, { about: 1, index: 0 }, 'Another')).toBeUndefined();
  });
});

describe('author comments while the document is edited', () => {
  let api: StanzaEditor | undefined;
  afterEach(() => {
    api?.destroy();
    api = undefined;
    document.body.replaceChildren();
  });

  const open = (text: string): StanzaEditor => {
    const element = document.createElement('div');
    document.body.append(element);
    const { stylesheet } = parseStylesheet(COMMANDS_STYLESHEET_TEXT);
    api = createStanzaEditor({ element, stylesheet, document: documentOf(text), editable: true });
    return api;
  };
  const viewOf = (): EditorView =>
    (document.querySelector('.ProseMirror') as unknown as { editor: { view: EditorView } }).editor
      .view;
  const comments = (editor: StanzaEditor) =>
    editor.authorComments().map(({ about, text }) => [about, text]);

  it('stay with a paragraph that becomes a heading, and with the first part of a split', () => {
    const editor = open(
      '---\ntitle: T\nkeimeno-format: 4\n---\n\nFirst.\n\n<!-- Note. -->\n\nSecond text.\n',
    );
    const view = viewOf();
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 12)));
    expect(editor.run({ type: 'set-heading', level: 1 })).toMatchObject({ ok: true });
    expect(comments(editor)).toEqual([[1, 'Note.']]);
    expect(editor.run({ type: 'set-paragraph' })).toMatchObject({ ok: true });
    view.dispatch(view.state.tr.split(13));
    expect(view.state.doc.childCount).toBe(3);
    expect(comments(editor)).toEqual([[1, 'Note.']]);
    // A list made of the paragraph has the comment of the paragraph.
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 12)));
    expect(editor.run({ type: 'toggle-list', kind: 'bulleted' })).toMatchObject({ ok: true });
    expect(comments(editor)).toEqual([[1, 'Note.']]);
    editor.writeComment({ about: 1, index: 0 }, 'Changed.');
    expect(comments(editor)).toEqual([[1, 'Changed.']]);
  });

  it('are replaced with the document, those on no block too', () => {
    const editor = open(TEXT);
    editor.setDocument(documentOf(TEXT.replace('Ask the site', 'Do not ask the')));
    expect(comments(editor)[0]).toEqual(['document', 'Do not ask the manager to read this.']);
    editor.setDocument(documentOf('---\nkeimeno-format: 1\ntitle: T\n---\n\nText.\n'));
    expect(comments(editor)).toEqual([]);
  });

  it('are copied with their block', () => {
    open(TEXT);
    const view = viewOf();
    const { state } = view;
    const heading = state.doc.child(0).nodeSize;
    const slice = state.doc.slice(heading, heading + state.doc.child(1).nodeSize);
    const { dom } = view.serializeForClipboard(slice);
    expect(dom.querySelector('[data-stanza-comments]')?.getAttribute('data-stanza-comments')).toBe(
      JSON.stringify(["From the supplier's manual.", 'Still to check.']),
    );
  });

  it('are not written in a document that is read only', () => {
    const editor = open(TEXT);
    editor.setEditable(false);
    editor.writeComment({ about: 'end', index: 0 }, 'Changed.');
    expect(comments(editor).at(-1)).toEqual(['end', 'Next year: the spare parts.']);
  });
});
