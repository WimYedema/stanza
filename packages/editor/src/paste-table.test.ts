// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stanzaExtensions } from './editor.js';
import type { Notice } from './notice.js';
import { pasteLines } from './paste.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

const LINES = ['| Item | Price |', '| :--- | ---: |', '| Pump | 12.50 |'];
const TEXT = LINES.join('\n');
const TABLE =
  'table(tableRow(tableHeader(paragraph("Item")), tableHeader(paragraph("Price"))), tableRow(tableCell(paragraph("Pump")), tableCell(paragraph("12.50"))))';

let editor: Editor | undefined;
let notices: Notice[];

beforeEach(() => {
  // jsdom has no clipboard events, and the view only needs one to hand to its handlers.
  vi.stubGlobal('ClipboardEvent', class extends Event {});
  notices = [];
});
afterEach(() => {
  vi.unstubAllGlobals();
  editor?.destroy();
  editor = undefined;
});

const paragraph = (text = '') => ({
  type: 'paragraph',
  content: text === '' ? [] : [{ type: 'text', text }],
});

function open(...content: object[]): Editor {
  editor?.destroy();
  editor = new Editor({
    extensions: stanzaExtensions(
      () => COMMANDS_STYLESHEET.stylesheet,
      (notice) => notices.push(notice),
    ),
    content: { type: 'doc', content },
  });
  return editor;
}

/** Pastes as the browser does: `view.pasteText` is a paste as plain text, Ctrl+Shift+V. */
function paste(current: Editor, text: string, html = ''): void {
  const event = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), {
    clipboardData: { getData: (type: string) => (type === 'text/html' ? html : text), files: [] },
  });
  current.view.dom.dispatchEvent(event);
  current.state.doc.check();
}

/** What a paste of text into an empty document gives. */
function pasted(text: string): string {
  const current = open(paragraph());
  paste(current, text);
  return current.state.doc.toString();
}

describe('pasting a Markdown table (B-487)', () => {
  it('makes a table of the lines, in place of an empty paragraph, with the alignment', () => {
    for (const end of ['\n', '\r\n']) {
      expect(pasted(end + LINES.join(end) + end)).toBe(`doc(${TABLE})`);
      expect(editor?.state.doc.firstChild?.attrs['align']).toEqual(['left', 'right']);
      expect(editor?.state.doc.firstChild?.attrs['id']).toMatch(/^[0-9a-z]{10}$/);
    }
    expect(notices).toEqual([]);
  });

  it('sets no alignment when the markers name none, and needs no pipes at the ends', () => {
    expect(pasted('Item | Price\n--- | ---\nPump | 12.50')).toBe(`doc(${TABLE})`);
    expect(editor?.state.doc.firstChild?.attrs['align']).toBeNull();
  });

  it('keeps empty cells, fills a short row, and reads an escaped pipe', () => {
    pasted('| | B |\n| - | :-: |\n| a \\| b | |\n| c |');
    const rows = editor?.state.doc.firstChild?.children ?? [];
    expect(rows.map((row) => row.children.map((cell) => cell.textContent))).toEqual([
      ['', 'B'],
      ['a | b', ''],
      ['c', ''],
    ]);
  });

  it('leaves other Markdown in a cell as text', () => {
    expect(pasted('| **A** |\n| --- |\n| `b` |')).toContain('paragraph("**A**")');
  });

  it('leaves lines that are not one table as text', () => {
    for (const text of [
      LINES.slice(0, 1).join('\n'),
      `Prices:\n${TEXT}`,
      `${TEXT}\nThat was all.`,
      `${TEXT}\n\n${TEXT}`,
      '| a | b |\n| c | d |',
      '| a | b |\n| --- |\n| c | d |',
      '| a |\n| --- |\n| b | lost |',
      'Title\n---',
    ]) {
      expect(pasted(text)).not.toContain('table');
    }
  });

  it('reads the lines that VS Code copies with their colors', () => {
    const line = (text: string) =>
      `<div><span style="color: #000000;">${text.replaceAll('  ', ' &nbsp;')}</span></div>`;
    const html = `<meta charset='utf-8'><div style="color: #3b3b3b;font-family: Consolas, monospace;font-size: 14px;white-space: pre;">${LINES.map(line).join('')}</div>`;
    const current = open(paragraph());
    paste(current, TEXT, html);
    expect(current.state.doc.toString()).toBe(`doc(${TABLE})`);
  });

  it('keeps the lines as text when they are copied from the editor', () => {
    const current = open(...LINES.map((line) => paragraph(line)), paragraph());
    const { dom } = current.view.serializeForClipboard(
      current.state.doc.slice(0, current.state.doc.content.size - 2),
    );
    current.commands.setTextSelection(current.state.doc.content.size - 1);
    paste(current, TEXT, dom.innerHTML);
    expect(current.state.doc.toString()).not.toContain('table');
  });

  it('keeps the lines as text when they are pasted as plain text', () => {
    const current = open(paragraph());
    current.view.pasteText(TEXT);
    expect(current.state.doc.children.map((node) => node.textContent)).toEqual(LINES);
  });

  it('puts the table after, before or inside the text at the cursor', () => {
    const at = (pos: number): string => {
      const current = open(paragraph('Text'));
      current.commands.setTextSelection(pos);
      paste(current, TEXT);
      return current.state.doc.toString();
    };
    expect(at(5)).toBe(`doc(paragraph("Text"), ${TABLE})`);
    expect(at(1)).toBe(`doc(${TABLE}, paragraph("Text"))`);
    expect(at(3)).toBe(`doc(paragraph("Te"), ${TABLE}, paragraph("xt"))`);
  });

  it('takes the place of the text that is selected', () => {
    const current = open(paragraph('One'), paragraph('Two'), paragraph('Three'));
    current.commands.setTextSelection({ from: 6, to: 9 });
    paste(current, TEXT);
    expect(current.state.doc.toString()).toBe(
      `doc(paragraph("One"), ${TABLE}, paragraph("Three"))`,
    );
  });

  it('puts the table in a list item, and the cursor in its last cell', () => {
    const current = open({
      type: 'bulletList',
      content: [{ type: 'listItem', content: [paragraph('Prices')] }],
    });
    current.commands.setTextSelection(9);
    paste(current, TEXT);
    expect(current.state.doc.toString()).toBe(
      `doc(bulletList(listItem(paragraph("Prices"), ${TABLE})))`,
    );
    expect(current.state.selection.$from.parent.textContent).toBe('12.50');
  });

  it('pastes the lines as text in a cell and in code, where no table can stand', () => {
    const cell = open({
      type: 'table',
      content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [paragraph('x')] }] }],
    });
    cell.commands.setTextSelection(5);
    paste(cell, TEXT);
    expect(cell.state.doc.firstChild?.childCount).toBe(1);
    expect(cell.state.doc.textContent).toContain('| Pump | 12.50 |');
    const code = open({ type: 'codeBlock' });
    code.commands.setTextSelection(1);
    paste(code, TEXT);
    expect(code.state.doc.firstChild?.textContent).toBe(TEXT);
  });
});

it('keeps the lines of a table that is pasted as plain text (B-543)', () => {
  const current = open(paragraph());
  pasteLines(current.view, TEXT);
  expect(current.state.doc.toString()).not.toContain('table(');
  expect(current.state.doc.textContent).toContain('| Pump | 12.50 |');
  // The next paste makes a table again.
  const next = open(paragraph());
  paste(next, TEXT);
  expect(next.state.doc.toString()).toBe(`doc(${TABLE})`);
});
