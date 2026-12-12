// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseDocument, parseStylesheet, serializeDocument } from '@stanza/format';
import { CAPTION_NUMBER_CLASS } from './captions.js';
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

const SOURCE = [
  '---',
  'stanza-format: 2',
  '---',
  '',
  '<!-- stanza: #k7m2q9x4zb -->',
  '![A pump](p.png)',
  '',
  '<!-- stanza: .caption -->',
  'The pump house.',
  '',
  '<!-- stanza: #b2c3d4e5f6 -->',
  '| A |',
  '| --- |',
  '| 1 |',
  '',
  '<!-- stanza: .caption -->',
  'Measurements.',
  '',
  '<!-- stanza: #c3d4e5f6a7 -->',
  '![Another](q.png)',
  '',
  '<!-- stanza: .caption -->',
  'The intake.',
  '',
  'After.',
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

const numbers = (): string[] =>
  [...element.querySelectorAll(`.${CAPTION_NUMBER_CLASS}`)].map((n) => n.textContent);

describe('captions in the editor (ADR 0102)', () => {
  it('are drawn where the stylesheet puts them, whatever the order in the file', () => {
    open();
    const order = [...(element.querySelector('.ProseMirror')?.children ?? [])].map((child) =>
      child.tagName === 'TABLE'
        ? 'table'
        : child.classList.contains('stanza-figure')
          ? 'figure'
          : child.textContent.replace(/\s+/g, ' ').trim(),
    );
    // By default a figure has its caption below it, and a table above it.
    expect(order.filter((entry) => entry !== '')).toEqual([
      'figure',
      'Figure 1. The pump house.',
      'Table 1. Measurements.',
      'table',
      'figure',
      'Figure 2. The intake.',
      'After.',
    ]);
  });

  it('move when the stylesheet draws them on the other side, and the document stays the same', () => {
    const api = open();
    expect(
      api.setStylesheet({
        ...stylesheet,
        captions: {
          figure: { label: 'Figure', separator: '. ', position: 'above' },
          table: { label: 'Table', separator: '. ', position: 'below' },
        },
      }),
    ).toEqual([]);
    const tags = [...(element.querySelector('.ProseMirror')?.children ?? [])].map(
      (child) => child.tagName,
    );
    expect(tags.indexOf('TABLE')).toBeLessThan(
      [...(element.querySelector('.ProseMirror')?.children ?? [])].findIndex((child) =>
        child.textContent.includes('Measurements.'),
      ),
    );
    expect(
      serializeDocument(api.getDocument().document ?? { meta: { fields: {} }, blocks: [] }),
    ).toBe(SOURCE);
  });

  it('are paragraphs beside their block, and come back as the captions of the blocks', () => {
    const api = open();
    const { document: back } = api.getDocument();
    expect(back?.blocks.map((b) => b.type)).toEqual(['figure', 'table', 'figure', 'paragraph']);
    expect(serializeDocument(back ?? { meta: { fields: {} }, blocks: [] })).toBe(SOURCE);
  });

  it('show their number, which is not part of the text', () => {
    open();
    expect(numbers()).toEqual(['Figure 1. ', 'Table 1. ', 'Figure 2. ']);
  });

  it('mark the block of a diagnostic of the document, counting a block and its caption as one', () => {
    const api = open();
    api.setDiagnostics([
      { severity: 'warning', code: 'x', message: 'After.', path: 'blocks[3].content' },
      { severity: 'warning', code: 'y', message: 'Caption.', path: 'blocks[1].caption' },
    ]);
    const marked = [...element.querySelectorAll('[title]')].map((n) => n.textContent);
    expect(marked.some((t) => t.includes('After.'))).toBe(true);
    expect(marked.some((t) => t.includes('Measurements.'))).toBe(true);
  });

  it('are made for the table at the cursor, and taken in with their figure or table', () => {
    const api = open(
      [
        '---',
        'stanza-format: 1',
        '---',
        '',
        '<!-- stanza: #b2c3d4e5f6 -->',
        '| A |',
        '| --- |',
        '| 1 |',
        '',
      ].join('\n'),
    );
    api.setPosition({ block: 0, offset: 0 });
    expect(api.run({ type: 'insert-caption' })).toEqual({ ok: true });
    // The caption is empty until it is typed, so it has no number yet, as in the document.
    expect(numbers()).toEqual([]);
    expect(api.getContext().textStyle).toBe('caption');
  });
});

describe('a list of figures or tables in the editor (ADR 0103)', () => {
  it('shows the captions of its kind as they are drawn, and follows the document', () => {
    const api = open(
      SOURCE.replace(
        '<!-- stanza: #k7m2q9x4zb -->',
        '```stanza-toc\nof: figures\n```\n\n<!-- stanza: #k7m2q9x4zb -->',
      ),
    );
    const list = (): string[] =>
      [...element.querySelectorAll('.stanza-block p')].map((line) => line.textContent);
    expect(element.querySelector('.stanza-block')?.getAttribute('aria-label')).toContain(
      'A list of figures, drawn from their captions.',
    );
    expect(list()).toEqual(['Figure 1. The pump house.', 'Figure 2. The intake.']);
    api.setPosition({ block: 2, offset: 0 });
    expect(api.run({ type: 'insert-figure', src: 'r.png', alt: 'A third' })).toEqual({ ok: true });
    expect(api.run({ type: 'insert-caption' })).toEqual({ ok: true });
    // An empty caption is no caption in the document, so it gets no number and no entry.
    expect(list()).toEqual(['Figure 1. The pump house.', 'Figure 2. The intake.']);
    expect(numbers()).toEqual(['Figure 1. ', 'Table 1. ', 'Figure 2. ']);
  });
});

describe('editing next to a caption', () => {
  const key = (name: string): void => {
    element
      .querySelector('.ProseMirror')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
  };

  it('puts a new block after a table and its caption, not between them', () => {
    const api = open();
    // The editor's third block is the caption drawn above the table.
    api.setPosition({ block: 2, offset: 0 });
    expect(api.run({ type: 'insert-stanza-block', kind: 'toc', text: 'of: tables' })).toEqual({
      ok: true,
    });
    const blocks = api.getDocument().document?.blocks ?? [];
    expect(blocks.map((b) => b.type)).toEqual(['figure', 'table', 'stanza', 'figure', 'paragraph']);
    expect(blocks[1]).toMatchObject({ caption: [{ text: 'Measurements.' }] });
  });

  it('ends a caption on Enter, with the rest of it in a paragraph after its block', () => {
    const api = open();
    api.setPosition({ block: 1, offset: 4 });
    key('Enter');
    const blocks = api.getDocument().document?.blocks ?? [];
    expect(blocks.slice(0, 2)).toMatchObject([
      { type: 'figure', caption: [{ text: 'The' }] },
      { type: 'paragraph', content: [{ text: 'pump house.' }] },
    ]);
    expect(blocks.some((b) => b.type === 'paragraph' && b.style === 'caption')).toBe(false);
  });

  it('puts the paragraph of Enter on a selected figure after its caption (B-385)', () => {
    const api = open();
    const { view } = (
      element.querySelector('.ProseMirror') as unknown as { editor: { view: EditorView } }
    ).editor;
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 0)));
    key('Enter');
    view.dispatch(view.state.tr.insertText('Typed.'));
    const blocks = api.getDocument().document?.blocks ?? [];
    expect(blocks.slice(0, 2)).toMatchObject([
      { type: 'figure', caption: [{ text: 'The pump house.' }] },
      { type: 'paragraph', content: [{ text: 'Typed.' }] },
    ]);
  });
});
