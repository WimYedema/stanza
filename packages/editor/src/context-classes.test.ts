// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TextSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { afterEach, describe, expect, it } from 'vitest';
import type { StyleName } from '@stanza/core';
import { parseDocument, parseStylesheet } from '@stanza/format';
import { REFRESH_CLASSES, contextClassesKey } from './context-classes.js';
import { createStanzaEditor, type StanzaEditor } from './editor.js';

const stylesheet = parseStylesheet(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../../fixtures/example-project/styles/default.yaml',
    ),
    'utf8',
  ),
).stylesheet;

const SOURCE = `---
keimeno-format: 1
title: "T"
---

<!-- keimeno: #k7m2q9x4zb -->
# Title

First paragraph.

- one
- two

  - nested

| A | B |
| - | - |
| 1 | 2 |

Last paragraph.
`;

const editors: { editor: StanzaEditor; element: HTMLElement }[] = [];
afterEach(() => {
  for (const { editor, element } of editors.splice(0)) {
    editor.destroy();
    element.remove();
  }
});

function open(source: string): { editor: StanzaEditor; view: EditorView } {
  const element = document.createElement('div');
  document.body.append(element);
  const parsed = parseDocument(source);
  expect(parsed.diagnostics).toEqual([]);
  const editor = createStanzaEditor({ element, stylesheet, document: parsed.document });
  editors.push({ editor, element });
  const view = (
    element.querySelector('.ProseMirror') as unknown as { editor: { view: EditorView } }
  ).editor.view;
  return { editor, view };
}

/** The classes of the blocks, as the plugin has them, in order. */
function classes(view: EditorView): string[] {
  const state = contextClassesKey.getState(view.state);
  return (state?.decorations.find() ?? [])
    .map((each) => {
      const attrs = (each as unknown as { type: { attrs: { class?: string } } }).type.attrs;
      return `${String(each.from)}-${String(each.to)} ${attrs.class ?? ''}`;
    })
    .sort();
}

/** The classes as a full rebuild on the same content gives them, as after a new stylesheet. */
function fresh(view: EditorView): string[] {
  view.dispatch(view.state.tr.setMeta(contextClassesKey, REFRESH_CLASSES));
  return classes(view);
}

describe('the paragraphs of a note (B-435)', () => {
  it('take the paragraph style of its note style, as in the DOCX', () => {
    const { editor, view } = open(
      '---\nkeimeno-format: 1\ntitle: "T"\n---\n\n> [!WARNING]\n> Hot.\n\n> [!TIP]\n> Cool.\n',
    );
    const caption = 'caption' as StyleName;
    editor.setStylesheet({
      ...stylesheet,
      noteStyles: new Map([['warning' as StyleName, { paragraphStyle: caption }]]),
    });
    expect(classes(view).map((each) => each.split(' ')[1])).toEqual([
      'stanza-p-caption',
      'stanza-p-body',
    ]);
  });
});

describe('the line of a new page (B-419)', () => {
  const heading = stylesheet.paragraphStyles.get('heading-1' as StyleName);
  if (heading === undefined) throw new Error('No heading style.');
  const breaking = (paragraph: object) => ({
    ...stylesheet,
    paragraphStyles: new Map([
      ...stylesheet.paragraphStyles,
      ['heading-1' as StyleName, { ...heading, paragraph: { ...heading.paragraph, ...paragraph } }],
    ]),
  });
  const lines = (view: EditorView) =>
    [...view.dom.querySelectorAll('.stanza-new-page')].map((each) =>
      each.textContent.replace(/^▾?[\d.]+/, ''),
    );

  it('is above each block whose style starts a new page, and follows the stylesheet', () => {
    const { editor, view } = open(
      '---\nkeimeno-format: 1\ntitle: "T"\n---\n\n# One\n\nText.\n\n# Two\n\nThree\n',
    );
    expect(lines(view)).toEqual([]);
    editor.setStylesheet(breaking({ pageBreakBefore: true, spaceBeforePt: 24 }));
    expect(lines(view)).toEqual(['One', 'Two']);
    expect(view.dom.querySelector('.stanza-new-page-tight')).toBeNull();
    editor.setStylesheet(breaking({ pageBreakBefore: true, spaceBeforePt: 0 }));
    expect(view.dom.querySelectorAll('.stanza-new-page-tight').length).toBe(2);
    editor.setPosition({ block: 3, offset: 0 });
    expect(editor.run({ type: 'set-heading', level: 1 })).toMatchObject({ ok: true });
    expect(lines(view)).toEqual(['One', 'Two', 'Three']);
    expect(classes(view)).toEqual(fresh(view));
  });
});

describe('the classes of the blocks after edits (item 242)', () => {
  it('are those of a full rebuild after typing, splitting, a new heading and a deleted block', () => {
    const { editor, view } = open(SOURCE);
    expect(classes(view).length).toBeGreaterThan(5);

    editor.setPosition({ block: 1, offset: 5 });
    view.dispatch(view.state.tr.insertText('typed '));
    expect(classes(view)).toEqual(fresh(view));

    // Enter in the middle of the paragraph: two paragraphs.
    view.dispatch(view.state.tr.split(view.state.selection.from));
    expect(classes(view)).toEqual(fresh(view));

    expect(editor.run({ type: 'set-heading', level: 2 })).toMatchObject({ ok: true });
    expect(classes(view)).toEqual(fresh(view));

    // The list goes as a whole.
    const doc = view.state.doc;
    let start = 0;
    let end = 0;
    doc.forEach((node, pos) => {
      if (node.type.name === 'bulletList') {
        start = pos;
        end = pos + node.nodeSize;
      }
    });
    view.dispatch(view.state.tr.delete(start, end));
    expect(classes(view)).toEqual(fresh(view));

    // Typing in a cell of the table.
    let cell = 0;
    view.state.doc.descendants((node, pos) => {
      if (cell === 0 && node.type.name === 'paragraph' && node.textContent === '1') cell = pos + 1;
      return true;
    });
    view.dispatch(
      view.state.tr.setSelection(TextSelection.create(view.state.doc, cell)).insertText('0'),
    );
    expect(classes(view)).toEqual(fresh(view));
  });
});
