// @vitest-environment jsdom
import { TextSelection } from '@tiptap/pm/state';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { CellSelection } from '@tiptap/pm/tables';
import type { EditorView } from '@tiptap/pm/view';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDocument, serializeDocument } from '@stanza/format';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

const FRONT = '---\nkeimeno-format: 3\ntitle: "T"\n---\n\n';
const table = (attrs = ''): string =>
  `Above the table.\n\n<!-- keimeno: #aaaaaaaaaa${attrs} -->\n| Item | Cost |\n| --- | --- |\n| Pump | 12 |\n| Pipe | 3 |\n\nBelow.\n`;

let editor: StanzaEditor;
let view: EditorView;

beforeEach(() => {
  vi.stubGlobal('ClipboardEvent', class extends Event {});
});
afterEach(() => {
  editor.destroy();
  vi.unstubAllGlobals();
});

function open(body: string): void {
  const element = document.createElement('div');
  document.body.replaceChildren(element);
  const { document: parsed, diagnostics } = parseDocument(FRONT + body);
  expect(diagnostics).toEqual([]);
  let made = 0;
  editor = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parsed,
    newId: () => `n${String(made++)}`.padEnd(10, '0'),
  });
  const page = element.querySelector('.ProseMirror') as unknown as { editor: { view: EditorView } };
  view = page.editor.view;
}

/** The position of a piece of text, or of its end. */
function at(text: string, end = false): number {
  let found = -1;
  view.state.doc.descendants((node: EditorNode, pos) => {
    const index = node.text?.indexOf(text) ?? -1;
    if (found < 0 && index >= 0) found = pos + index + (end ? text.length : 0);
  });
  expect(found).toBeGreaterThan(0);
  return found;
}

const select = (from: number, to = from): void => {
  const { doc, tr } = view.state;
  view.dispatch(tr.setSelection(TextSelection.create(doc, from, to)));
};
function selectCells(from: string, to: string): void {
  const { doc, tr } = view.state;
  const cell = (text: string): number => doc.resolve(at(text)).before(-1);
  view.dispatch(tr.setSelection(CellSelection.create(doc, cell(from), cell(to))));
}
function paste(text: string, html = ''): void {
  const event = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), {
    clipboardData: {
      getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? text : ''),
      files: [],
      types: [],
    },
  });
  view.dom.dispatchEvent(event);
}

/** The body as it is saved, which must open again and be the same then. */
function saved(): string {
  const got = editor.getDocument();
  expect(got.diagnostics).toEqual([]);
  if (got.document === undefined) throw new Error('not saved');
  const text = serializeDocument(got.document);
  const back = parseDocument(text);
  expect(back.diagnostics).toEqual([]);
  expect(serializeDocument(back.document)).toBe(text);
  return text.slice(text.indexOf('---\n', 4) + 5);
}

describe('the shape of a table', () => {
  it('gives a pasted table without header cells a header row (B-510)', () => {
    open('Text.\n');
    select(at('Text.', true));
    paste(
      'a\tb\nc\td',
      '<table><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></table>',
    );
    expect(saved()).toContain('| a | b |\n| --- | --- |\n| c | d |');
  });

  it('keeps a header row when a selection from the text above goes into it (B-511)', () => {
    open(table());
    select(at('table.'), at('Pipe', true));
    view.dispatch(view.state.tr.insertText('x'));
    const kinds = new Set<string>();
    view.state.doc.descendants((node) => {
      if (node.type.name === 'table') node.child(0).forEach((cell) => kinds.add(cell.type.name));
    });
    expect([...kinds].filter((kind) => kind !== 'tableHeader')).toEqual([]);
    saved();
  });

  it('can be saved after lines are pasted over cells with the header row (B-514)', () => {
    open(table());
    selectCells('Item', 'Pipe');
    paste('one\ntwo\n\nthree');
    expect(saved()).toContain('one');
  });

  it.each([
    ['align', ' align="- right"', 'align="- - right"', undefined],
    ['fill', ' fill="- by-hand"', 'fill="- - by-hand"', undefined],
    ['widths', ' widths="1 3"', 'widths="1 2 3"', 'widths="2 3"'],
  ])('keeps %s beside its column when one comes or goes (B-512)', (_, attrs, added, left) => {
    open(table(attrs));
    select(at('Pump'));
    expect(editor.run({ type: 'add-column', where: 'after' }).ok).toBe(true);
    expect(saved()).toContain(added);
    expect(editor.run({ type: 'delete-column' }).ok).toBe(true);
    if (left !== undefined) expect(saved()).toContain(left);
    else saved();
  });
});
