// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDocument, parseStylesheet, serializeDocument } from '@stanza/format';
import { CAPTION_NUMBER_CLASS, CAPTION_PLACEHOLDER_CLASS } from './captions.js';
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
  'keimeno-format: 2',
  '---',
  '',
  '<!-- keimeno: #k7m2q9x4zb -->',
  '![A pump](p.png)',
  '',
  '<!-- keimeno: .caption -->',
  'The pump house.',
  '',
  '<!-- keimeno: #b2c3d4e5f6 -->',
  '| A |',
  '| --- |',
  '| 1 |',
  '',
  '<!-- keimeno: .caption -->',
  'Measurements.',
  '',
  '<!-- keimeno: #c3d4e5f6a7 -->',
  '![Another](q.png)',
  '',
  '<!-- keimeno: .caption -->',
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
        'keimeno-format: 1',
        '---',
        '',
        '<!-- keimeno: #b2c3d4e5f6 -->',
        '| A |',
        '| --- |',
        '| 1 |',
        '',
      ].join('\n'),
    );
    api.setPosition({ block: 0, offset: 0 });
    expect(api.run({ type: 'insert-caption' })).toEqual({ ok: true });
    // The caption is empty until it is typed, and shows the number it will have (B-482).
    expect(numbers()).toEqual(['Table 1. ']);
    const caption = element.querySelector(`.${CAPTION_PLACEHOLDER_CLASS}`);
    expect(caption?.textContent).toContain('Caption');
    expect(api.getContext().textStyle).toBe('caption');
  });
});

describe('a list of figures or tables in the editor (ADR 0103)', () => {
  it('shows the captions of its kind as they are drawn, and follows the document', () => {
    const api = open(
      SOURCE.replace(
        '<!-- keimeno: #k7m2q9x4zb -->',
        '```keimeno-toc\nof: figures\n```\n\n<!-- keimeno: #k7m2q9x4zb -->',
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
    // An empty caption is no caption in the document, so it gets no entry; the editor
    // shows the number it will have, and those after it keep theirs until it is typed (B-482).
    expect(list()).toEqual(['Figure 1. The pump house.', 'Figure 2. The intake.']);
    expect(numbers()).toEqual(['Figure 1. ', 'Figure 2. ', 'Table 1. ', 'Figure 2. ']);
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

  const viewOf = (): EditorView =>
    (element.querySelector('.ProseMirror') as unknown as { editor: { view: EditorView } }).editor
      .view;

  it('never puts anything between a block and its caption, whatever the edit (ADR 0137)', () => {
    const api = open();
    const view = viewOf();
    const before = view.state.doc;
    // Right after the figure, before its caption.
    const paragraph = view.state.schema.nodes['paragraph'];
    if (paragraph === undefined) throw new Error('no paragraph');
    view.dispatch(view.state.tr.insert(1, paragraph.create()));
    expect(view.state.doc.eq(before)).toBe(true);
    // Typing over the selected figure would leave its caption behind.
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 0)));
    view.dispatch(view.state.tr.insertText('x'));
    expect(view.state.doc.eq(before)).toBe(true);
    // Backspace at the start of the caption takes its label away: it is a paragraph with its
    // text after the figure, never joined into it (B-440).
    api.setPosition({ block: 1, offset: 0 });
    key('Backspace');
    const [figure, after] = api.getDocument().document?.blocks ?? [];
    expect(figure).toMatchObject({ type: 'figure' });
    expect(figure).not.toHaveProperty('caption');
    expect(after).toMatchObject({ type: 'paragraph', content: [{ text: 'The pump house.' }] });
    expect(after).not.toHaveProperty('style');
    // Nothing is made up for a caption to belong to.
    expect(view.state.doc.content.content.some((n) => n.type.name === 'stanzaBlock')).toBe(false);
  });

  it('removes a selected figure or table with its caption (ADR 0137)', () => {
    const api = open();
    const view = viewOf();
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 0)));
    key('Delete');
    let blocks = api.getDocument().document?.blocks ?? [];
    expect(blocks.map((b) => b.type)).toEqual(['table', 'figure', 'paragraph']);
    expect(blocks.some((b) => b.type === 'paragraph' && b.style === 'caption')).toBe(false);
    // The table's caption is drawn above it.
    let tableAt = 0;
    view.state.doc.forEach((node, pos) => {
      if (node.type.name === 'table') tableAt = pos;
    });
    // A selected table is held as all its cells.
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, tableAt)));
    key('Backspace');
    blocks = api.getDocument().document?.blocks ?? [];
    expect(blocks.map((b) => b.type)).toEqual(['figure', 'paragraph']);
  });

  it('deletes a table with its caption (ADR 0137)', () => {
    const api = open();
    api.setPosition({ block: 2, offset: 0 });
    const view = viewOf();
    // Into the table's first cell, after its caption.
    view.dispatch(
      view.state.tr.setSelection(
        TextSelection.near(view.state.doc.resolve(view.state.selection.$from.after(1) + 4)),
      ),
    );
    expect(api.run({ type: 'delete-table' })).toEqual({ ok: true });
    expect(api.getDocument().document?.blocks.map((b) => b.type)).toEqual([
      'figure',
      'figure',
      'paragraph',
    ]);
  });

  it('copies and cuts a selected figure with its caption (ADR 0137)', () => {
    const api = open();
    const view = viewOf();
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 0)));
    const data = new Map<string, string>();
    const event = new Event('cut', { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(event, 'clipboardData', {
      value: {
        clearData: () => {
          data.clear();
        },
        setData: (type: string, value: string) => data.set(type, value),
      },
    });
    view.dom.dispatchEvent(event);
    expect(data.get('text/html')).toContain('The pump house.');
    expect(data.get('text/html')).toContain('data-stanza-caption="below"');
    expect(api.getDocument().document?.blocks.map((b) => b.type)).toEqual([
      'table',
      'figure',
      'paragraph',
    ]);
  });

  it('puts text typed on a selected figure in a paragraph before it (ADR 0138)', () => {
    const api = open();
    const view = viewOf();
    const typeOn = (pos: number, text: string): void => {
      view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
      const { from, to } = view.state.selection;
      const taken = view.someProp('handleTextInput', (handle) =>
        handle(view, from, to, text, () => view.state.tr.insertText(text)),
      );
      if (taken !== true) view.dispatch(view.state.tr.insertText(text));
    };
    typeOn(0, 'A');
    view.dispatch(view.state.tr.insertText('bove.'));
    let blocks = api.getDocument().document?.blocks ?? [];
    expect(blocks.slice(0, 2)).toMatchObject([
      { type: 'paragraph', content: [{ text: 'Above.' }] },
      { type: 'figure', caption: [{ text: 'The pump house.' }] },
    ]);
    // The last figure has its caption below it; a figure without one stays too.
    let lastFigure = 0;
    view.state.doc.forEach((node, pos) => {
      if (node.type.name === 'figure') lastFigure = pos;
    });
    typeOn(lastFigure, 'X');
    blocks = api.getDocument().document?.blocks ?? [];
    expect(blocks.map((b) => b.type)).toEqual([
      'paragraph',
      'figure',
      'table',
      'paragraph',
      'figure',
      'paragraph',
    ]);
    expect(blocks[3]).toMatchObject({ content: [{ text: 'X' }] });
  });
});

describe('taking back a caption that was just added (B-542)', () => {
  const open = (): StanzaEditor => {
    const element = document.createElement('div');
    document.body.append(element);
    const { document: parsed } = parseDocument(
      '---\nkeimeno-format: 1\n---\n\nBefore.\n\n<!-- keimeno: #b2c3d4e5f6 -->\n| A |\n| --- |\n| 1 |\n\nAfter.\n',
    );
    const made = createStanzaEditor({ element, document: parsed, stylesheet });
    made.setPosition({ block: 1, offset: 0 });
    return made;
  };
  const captions = (): number => document.querySelectorAll(`.${CAPTION_NUMBER_CLASS}`).length;

  it('removes it, with the cursor back in the table', () => {
    const made = open();
    expect(made.takeBackCaption()).toBe(false);
    made.run({ type: 'insert-caption' });
    expect(captions()).toBe(1);
    expect(made.takeBackCaption()).toBe(true);
    expect(captions()).toBe(0);
    expect(made.getPosition().block).toBe(1);
    expect(made.takeBackCaption()).toBe(false);
    made.destroy();
  });

  it('leaves it once something was edited, which the history has', () => {
    const made = open();
    made.run({ type: 'insert-caption' });
    // jsdom has no clipboard events, and the view only needs one to hand to its handlers.
    vi.stubGlobal('ClipboardEvent', class extends Event {});
    made.pasteText('Sizes');
    vi.unstubAllGlobals();
    expect(made.takeBackCaption()).toBe(false);
    expect(captions()).toBe(1);
    made.destroy();
  });
});
