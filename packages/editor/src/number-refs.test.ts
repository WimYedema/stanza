// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EditorView } from '@tiptap/pm/view';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseDocument, parseStylesheet, serializeDocument } from '@stanza/format';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { NUMBER_REF_MISSING_CLASS } from './number-ref-view.js';
import { NUMBER_REF_CLASS } from './schema.js';

const stylesheet = parseStylesheet(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../../fixtures/example-project/styles/default.yaml',
    ),
    'utf8',
  ),
).stylesheet;

const SOURCE = [
  '---',
  'keimeno-format: 2',
  '---',
  '',
  'See ![figure](keimeno:number:k7m2q9x4zb) and ![table](keimeno:number:b2c3d4e5f6).',
  '',
  '<!-- keimeno: #b2c3d4e5f6 -->',
  '| A |',
  '| --- |',
  '| 1 |',
  '',
  '<!-- keimeno: .caption -->',
  'Measurements.',
  '',
  '<!-- keimeno: #k7m2q9x4zb -->',
  '![A pump](p.png)',
  '',
  '<!-- keimeno: .caption -->',
  'The pump house.',
  '',
  '<!-- keimeno: #a1b2c3d4e5 -->',
  '# After',
  '',
].join('\n');

let element: HTMLElement;
let editor: StanzaEditor | undefined;

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
});
afterEach(() => {
  editor?.destroy();
  editor = undefined;
  element.remove();
});

const open = (source = SOURCE): StanzaEditor => {
  const parsed = parseDocument(source);
  expect(parsed.diagnostics).toEqual([]);
  editor = createStanzaEditor({ element, stylesheet, document: parsed.document });
  return editor;
};

const shown = (): string[] =>
  [...element.querySelectorAll(`.${NUMBER_REF_CLASS}`)].map((n) => n.textContent);

describe('references with computed text in the editor (ADR 0102)', () => {
  it('show the number of their target, and are written back as they were', () => {
    const api = open();
    // Inside a sentence the label is in lower case (ADR 0136).
    expect(shown()).toEqual(['figure 1', 'table 1']);
    // The text is drawn content (ADR 0115), and its title says where it comes from.
    const first = element.querySelector(`.${NUMBER_REF_CLASS}`);
    expect(first?.classList.contains('stanza-drawn')).toBe(true);
    expect(first?.getAttribute('title')).toMatch(/^Refers to Figure 1: The pump house\. /);
    expect(
      serializeDocument(api.getDocument().document ?? { meta: { fields: {} }, blocks: [] }),
    ).toBe(SOURCE);
  });

  it('write the label as the stylesheet does at the start of a sentence (ADR 0136)', () => {
    open(SOURCE.replace('See ![figure]', '![figure]').replace(' and ![table]', '. ![table]'));
    expect(shown()).toEqual(['Figure 1', 'Table 1']);
  });

  it('follow the sentence when the text before them changes (ADR 0136)', () => {
    const api = open(SOURCE.replace('See ![figure]', '![figure]'));
    expect(shown()).toEqual(['Figure 1', 'table 1']);
    api.setPosition({ block: 0, offset: 0 });
    const { view } = (
      element.querySelector('.ProseMirror') as unknown as { editor: { view: EditorView } }
    ).editor;
    view.dispatch(view.state.tr.insertText('As '));
    expect(shown()).toEqual(['figure 1', 'table 1']);
  });

  it('are renumbered when the numbered blocks change', () => {
    const api = open();
    api.setPosition({ block: 0, offset: 0 });
    expect(api.run({ type: 'insert-figure', src: 'q.png', alt: 'Another' })).toEqual({ ok: true });
    expect(api.run({ type: 'insert-caption' })).toEqual({ ok: true });
    // The new caption is empty, so the new figure has no number yet, as in the document.
    expect(shown()).toEqual(['figure 1', 'table 1']);
  });

  it('show their label, marked, when the target has no number', () => {
    open(
      SOURCE.replace('keimeno:number:b2c3d4e5f6', 'keimeno:number:a1b2c3d4e5').replace(
        '# After',
        'After.',
      ),
    );
    const missing = element.querySelector(`.${NUMBER_REF_MISSING_CLASS}`);
    expect(missing?.textContent).toBe('table');
  });

  it('show only the number of a numbered heading, which follows the headings (ADR 0133)', () => {
    const api = open(
      SOURCE.replace(
        '![table](keimeno:number:b2c3d4e5f6)',
        'section ![number](keimeno:number:a1b2c3d4e5)',
      ),
    );
    expect(shown()).toEqual(['figure 1', '1']);
    // The tooltip names the heading, not its ID.
    const heading = element.querySelectorAll(`.${NUMBER_REF_CLASS}`)[1];
    expect(heading?.getAttribute('title')).toMatch(/^Refers to 1 After\. /);
    // The paragraph before it becomes a numbered heading too.
    api.setPosition({ block: 0, offset: 0 });
    expect(api.run({ type: 'set-heading', level: 1 })).toMatchObject({ ok: true });
    expect(shown()).toEqual(['figure 1', '2']);
  });

  it('are made at the cursor, and an @ that opened the list goes', () => {
    const api = open(SOURCE.replace('See ![figure]', 'See @ ![figure]'));
    api.setPosition({ block: 0, offset: 5 });
    expect(
      api.run({
        type: 'insert-number-reference',
        target: 'b2c3d4e5f6',
        label: 'table',
        replaces: '@',
      }),
    ).toEqual({ ok: true });
    expect(shown()).toEqual(['table 1', 'figure 1', 'table 1']);
    expect(api.getDocument().document?.blocks[0]).toMatchObject({
      content: [
        { text: 'See ' },
        { type: 'number', target: 'b2c3d4e5f6' },
        { text: ' ' },
        {},
        {},
        {},
        {},
      ],
    });
  });

  it('are pasted as references, not as their words (B-471)', () => {
    const api = open();
    const { view } = (
      element.querySelector('.ProseMirror') as unknown as { editor: { view: EditorView } }
    ).editor;
    const { state } = view;
    const { dom } = view.serializeForClipboard(state.doc.slice(0, state.doc.child(0).nodeSize));
    api.setPosition({ block: 5, offset: 5 });
    view.pasteHTML(dom.innerHTML, new Event('paste') as unknown as ClipboardEvent);
    const { document } = api.getDocument();
    const text = document === undefined ? '' : serializeDocument(document);
    expect(text.match(/keimeno:number:k7m2q9x4zb/g)).toHaveLength(2);
  });

  it('give the editor block of a document block, counting a block and its caption as one', () => {
    const api = open();
    // The table caption is drawn above the table, so the heading is the editor's sixth block.
    expect([0, 1, 2, 3].map((block) => api.editorBlock(block))).toEqual([0, 2, 3, 5]);
  });
});
