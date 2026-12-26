// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import { GapCursor } from '@tiptap/pm/gapcursor';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { EditorState, Selection } from '@tiptap/pm/state';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RecordType } from '@stanza/core';
import { stanzaExtensions } from './editor.js';
import type { EditorRecords } from './record-sections.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

/**
 * An author can write before, after and between blocks of every kind, from the keyboard (ADR 0198).
 * The kinds come from the schema: a new kind of block fails here until it has a sample, and needs
 * nothing more than that.
 */

const ITEM: RecordType = {
  name: 'item',
  label: 'Item',
  fields: [
    { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
    { name: 'size', label: 'Size', type: { kind: 'text' }, required: false },
  ],
};
const RECORDS: EditorRecords = {
  document: { rule: { type: 'item', level: 2 }, recordType: ITEM, named: [], keys: [] },
};

const text = (value: string): object[] => [{ type: 'text', text: value }];
const paragraph = { type: 'paragraph', content: text('Text') };
const list = (type: string, ...more: object[]): object => ({
  type,
  content: [{ type: 'listItem', content: [paragraph, ...more] }],
});
const table = (...content: object[]): object => ({
  type: 'table',
  content: [
    { type: 'tableRow', content: [{ type: 'tableHeader', content: [paragraph] }] },
    { type: 'tableRow', content: [{ type: 'tableCell', content }] },
  ],
});
const code = { type: 'codeBlock', content: text('code') };

/** A sample of each block of the schema. The fields of a record stand under its heading only. */
const SAMPLES: Readonly<Record<string, readonly object[]>> = {
  paragraph: [paragraph],
  heading: [{ type: 'heading', attrs: { level: 1 }, content: text('Heading') }],
  bulletList: [list('bulletList')],
  orderedList: [list('orderedList')],
  codeBlock: [code],
  break: [{ type: 'break' }],
  stanzaBlock: [{ type: 'stanzaBlock', attrs: { kind: 'view', text: '' } }],
  figure: [{ type: 'figure', attrs: { src: 'p.png', alt: 'A pump' } }],
  note: [{ type: 'note', content: [paragraph] }],
  recordFields: [
    { type: 'heading', attrs: { level: 2 }, content: text('Record') },
    {
      type: 'recordFields',
      content: [
        { type: 'recordField', attrs: { name: 'size', prefix: 'size: ' }, content: text('S') },
      ],
    },
  ],
  table: [table(paragraph)],
};

/** Blocks that end in another block, whose edges are those of both. */
const NESTED: Readonly<Record<string, readonly object[]>> = {
  'a list item that ends in code': [list('bulletList', code)],
  'a list item that ends in a table': [list('bulletList', table(paragraph))],
  'a note of a list': [{ type: 'note', content: [list('bulletList')] }],
  'a table with a list in its cell': [table(list('bulletList'))],
};

let element: HTMLElement;
let editor: Editor;

beforeAll(() => {
  // jsdom measures nothing; the editor scrolls the cursor into view.
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  element = document.createElement('div');
  document.body.append(element);
  const none = (): undefined => undefined;
  editor = new Editor({
    element,
    extensions: stanzaExtensions(
      () => COMMANDS_STYLESHEET.stylesheet,
      none,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      () => [ITEM],
      undefined,
      () => RECORDS,
    ),
  });
});
afterAll(() => {
  editor.destroy();
  element.remove();
});

/** Every sample, and each block that takes a caption with one above it and one below it. */
function samples(): ReadonlyMap<string, readonly object[]> {
  const all = new Map(Object.entries(SAMPLES));
  for (const [name, blocks] of Object.entries(SAMPLES)) {
    if (editor.schema.nodes[name]?.isInGroup('captionable') !== true) continue;
    const caption = (type: string): object => ({ type, content: text('Caption') });
    all.set(`${name}, caption above`, [caption('captionAbove'), ...blocks]);
    all.set(`${name}, caption below`, [...blocks, caption('captionBelow')]);
  }
  return all;
}

/** Shows the blocks, with the cursor at the end of the block before `at` or the start of the next. */
function show(doc: EditorNode, pos: number, side: 'before' | 'after'): boolean {
  const selection = Selection.findFrom(doc.resolve(pos), side === 'before' ? -1 : 1);
  if (selection === null) return false;
  editor.view.updateState(EditorState.create({ doc, selection, plugins: editor.state.plugins }));
  return true;
}

function press(key: string): void {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  editor.view.someProp('handleKeyDown', (handle) => handle(editor.view, event));
}

/** The kinds and the text of the blocks, without attributes such as a style that a key may set. */
const shape = (nodes: readonly EditorNode[]): string[] =>
  nodes.map((node) => node.toString()).map((each) => each.replace(/\s+/g, ' '));

/** Whether Enter, or an arrow key to the place and then Enter, makes a paragraph at block `at`. */
function canWriteAt(blocks: readonly object[], at: number): boolean {
  const doc = editor.schema.nodeFromJSON({ type: 'doc', content: blocks });
  doc.check();
  const pos = doc.children.slice(0, at).reduce((sum, node) => sum + node.nodeSize, 0);
  const expected = shape(doc.children);
  expected.splice(at, 0, 'paragraph');
  const made = (): boolean =>
    JSON.stringify(shape(editor.state.doc.children)) === JSON.stringify(expected);

  for (const side of ['before', 'after'] as const) {
    if (!show(doc, pos, side)) continue;
    // A block in a block has a place of its own on the way.
    for (let count = 0; count < 4; count += 1) {
      const { selection } = editor.state;
      if (selection instanceof GapCursor && selection.from === pos) {
        press('Enter');
        if (made()) return true;
        break;
      }
      press(side === 'before' ? 'ArrowRight' : 'ArrowLeft');
    }
    show(doc, pos, side);
    for (let count = 0; count < 2; count += 1) {
      press('Enter');
      if (made()) return true;
    }
  }
  return false;
}

describe('a place to write beside every block (ADR 0198)', () => {
  it('has a sample of every block of the schema', () => {
    const blocks = Object.values(editor.schema.nodes)
      .filter((type) => type.isInGroup('block'))
      .map((type) => type.name);
    expect(Object.keys(SAMPLES).sort()).toEqual(blocks.sort());
  });

  it('is there at the start and the end of the document', () => {
    const stuck: string[] = [];
    for (const [name, blocks] of [...samples(), ...Object.entries(NESTED)]) {
      if (!canWriteAt(blocks, 0)) stuck.push(`before ${name}`);
      if (!canWriteAt(blocks, blocks.length)) stuck.push(`after ${name}`);
    }
    expect(stuck).toEqual([]);
  });

  it('is there between any two blocks', () => {
    const stuck: string[] = [];
    for (const [first, before] of samples()) {
      for (const [second, after] of samples()) {
        if (!canWriteAt([...before, ...after], before.length)) stuck.push(`${first} | ${second}`);
      }
    }
    expect(stuck).toEqual([]);
  });

  it('is never between a block and its caption', () => {
    for (const [name, blocks] of samples()) {
      if (!name.includes('caption')) continue;
      const doc = editor.schema.nodeFromJSON({ type: 'doc', content: blocks });
      const place = doc.resolve(doc.child(0).nodeSize);
      expect(
        (GapCursor as unknown as { valid(at: typeof place): boolean }).valid(place),
      ).toBeFalsy();
    }
  });

  it('makes a paragraph before a caption above its block, on Enter at its start', () => {
    const [caption, block] = samples().get('table, caption above') ?? [];
    const doc = editor.schema.nodeFromJSON({ type: 'doc', content: [caption, block] });
    show(doc, 0, 'after');
    press('Enter');
    const names = editor.state.doc.children.map((node) => node.type.name);
    expect(names).toEqual(['paragraph', 'captionAbove', 'table']);
    expect(editor.state.doc.child(1).textContent).toBe('Caption');
    // As at the start of a heading, the cursor stays with the text.
    expect(editor.state.selection.$from.parent.type.name).toBe('captionAbove');
  });
});
