// @vitest-environment jsdom
import type { EditorView } from '@tiptap/pm/view';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TitleHintContext } from '@stanza/core';
import { parseDocument, serializeDocument } from '@stanza/format';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

/** Using the hints of title matter (ADR 0143): the properties and the blocks change as one edit. */

let element: HTMLElement;
let editor: StanzaEditor | undefined;
let changes: string[] = [];

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
  changes = [];
});
afterEach(() => {
  editor?.destroy();
  editor = undefined;
  document.body.replaceChildren();
});

const viewOf = (): EditorView =>
  (element.querySelector('.ProseMirror') as unknown as { editor: { view: EditorView } }).editor
    .view;

function open(text: string, context: Omit<TitleHintContext, 'title'>): StanzaEditor {
  const parsed = parseDocument(text);
  expect(parsed.diagnostics).toEqual([]);
  editor = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parsed.document,
    titleMatter: () => context,
    onChange: (result) => {
      if (result.document !== undefined) changes.push(serializeDocument(result.document));
    },
  });
  return editor;
}

/** Types a letter at the end of a top-level block and takes it out again, as the author would. */
function touch(block: number): void {
  const view = viewOf();
  let end = 0;
  for (let index = 0; index <= block; index += 1) end += view.state.doc.child(index).nodeSize;
  view.dispatch(view.state.tr.insertText('x', end - 1));
  view.dispatch(view.state.tr.delete(end - 1, end));
  changes = [];
}

const CONTEXT = { showsTitle: true, quiet: false, properties: new Map() };

describe('the hints of title matter in the editor', () => {
  it("makes a typed title the document's title and takes the heading out, in one change", () => {
    const api = open('---\nkeimeno-format: 1\n---\n\n# Pump test\n\nText.\n', CONTEXT);
    touch(0);
    const hint = api.hints().find((each) => each.kind === 'typed-title');
    expect(hint?.label).toBe("Make this the document's title");
    expect(hint === undefined ? false : api.useHint(hint)).toBe(true);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toContain('title: "Pump test"');
    expect(changes[0]).not.toContain('# Pump test');
    expect(api.getDocument().document?.meta.title).toBe('Pump test');
  });

  it('keeps the heading where the template shows no title, and still writes the title', () => {
    const api = open('---\nkeimeno-format: 1\n---\n\n# Pump test\n\nText.\n', {
      ...CONTEXT,
      showsTitle: false,
    });
    touch(0);
    const hint = api.hints().find((each) => each.kind === 'typed-title');
    expect(hint === undefined ? false : api.useHint(hint)).toBe(true);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toContain('title: "Pump test"');
    expect(changes[0]).toContain('# Pump test');
  });

  it('moves typed lines into the properties and takes them out', () => {
    const api = open(
      '---\nkeimeno-format: 1\ntitle: "Pump test"\n---\n\nAuthor: Ann, Bo\n\nClassification: Internal\n\n# Introduction\n\nText.\n',
      CONTEXT,
    );
    touch(1);
    const hint = api.hints().find((each) => each.kind === 'typed-properties');
    expect(hint === undefined ? false : api.useHint(hint)).toBe(true);
    const meta = api.getDocument().document?.meta;
    expect(meta?.authors).toEqual(['Ann', 'Bo']);
    expect(meta?.classification).toBe('Internal');
    expect(changes.at(-1)).not.toContain('Author:');
    expect(changes.at(-1)).toContain('# Introduction');
  });

  it('points to the Properties tab where the template shows no title', () => {
    const api = open('---\nkeimeno-format: 1\n---\n\nText.\n', { ...CONTEXT, showsTitle: false });
    touch(0);
    const hint = api.hints().find((each) => each.kind === 'no-title-matter');
    expect(hint?.conversion).toEqual({ type: 'open', action: 'document-properties' });
    // It opens the tab, which the host does: the editor changes nothing.
    expect(hint === undefined ? true : api.useHint(hint)).toBe(false);
  });
});
