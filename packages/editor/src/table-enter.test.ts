// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { TableMap } from '@tiptap/pm/tables';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecordType } from '@stanza/core';
import { parseDocument, serializeDocument } from '@stanza/format';
import { fromEditorContent, toEditorContent } from './convert.js';
import { stanzaExtensions } from './editor.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';
import {
  TABLE_OFFER_CLASS,
  TableEnter,
  cellIsEmpty,
  holdsTextAlone,
  rowIsEmpty,
  type TableColumnRequest,
} from './table-enter.js';

/** Enter and buttons in a table (ADR 0166). */

const NOTE: RecordType = {
  name: 'note',
  label: 'Note',
  fields: [
    { name: 'name', label: 'Name', type: { kind: 'text' }, required: false },
    { name: 'size', label: 'Size', type: { kind: 'number' }, required: false },
    { name: 'about', label: 'About', type: { kind: 'rich-text' }, required: false },
  ],
};

const FRONT = '---\nkeimeno-format: 1\n---\n\n';
const PLAIN = ['<!-- keimeno: #tb00000001 -->', '| A | B |', '| --- | --- |', '| 1 | 2 |', ''].join(
  '\n',
);
const DATA = [
  '<!-- keimeno: #tb00000002 type="note" -->',
  '| Name | Size | About |',
  '| --- | --- | --- |',
  '| Fire | 3 | Hot |',
  '| Flood | 4 | Wet |',
  '',
].join('\n');

let element: HTMLElement;
let editor: Editor | undefined;
let columns: TableColumnRequest[];

beforeEach(() => {
  // jsdom measures nothing; the editor scrolls the cursor into view after Enter.
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  element = document.createElement('div');
  document.body.append(element);
  columns = [];
});
afterEach(() => {
  editor?.destroy();
  editor = undefined;
  element.remove();
});

function open(body: string, takeColumns = false): Editor {
  const parsed = parseDocument(`${FRONT}${body}`);
  expect(parsed.diagnostics).toEqual([]);
  editor = new Editor({
    element,
    extensions: [
      ...stanzaExtensions(
        () => COMMANDS_STYLESHEET.stylesheet,
        () => undefined,
      ),
      TableEnter.configure({
        stylesheet: () => COMMANDS_STYLESHEET.stylesheet,
        recordTypes: () => [NOTE],
        replacing: () => false,
        ...(takeColumns
          ? {
              addColumn: (request: TableColumnRequest) => {
                columns.push(request);
                return true;
              },
            }
          : {}),
      }),
    ],
    content: toEditorContent(parsed.document),
  });
  return editor;
}

const META = parseDocument(FRONT).document.meta;
const text = (made: Editor): string => {
  const back = fromEditorContent(made.state.doc, META).document;
  if (back === undefined) throw new Error('no document');
  return serializeDocument(back).slice(FRONT.length);
};

/** The position of the table that is the `index`th top-level block. */
function tableAt(made: Editor, index = 0): number {
  let found = -1;
  let count = 0;
  made.state.doc.forEach((node, pos) => {
    if (node.type.name === 'table' && count++ === index) found = pos;
  });
  return found;
}

/** Puts the cursor at the end of the text of a cell. */
function inCell(made: Editor, row: number, column: number, table = 0): void {
  const pos = tableAt(made, table);
  const node = made.state.doc.nodeAt(pos);
  if (node === null) throw new Error('no table');
  const cellPos = pos + 1 + TableMap.get(node).positionAt(row, column, node);
  const cell = made.state.doc.nodeAt(cellPos);
  if (cell === null) throw new Error('no cell');
  made.view.dispatch(
    made.state.tr.setSelection(
      TextSelection.near(made.state.doc.resolve(cellPos + cell.nodeSize - 1), -1),
    ),
  );
}

/** The row and column of the cell with the cursor, or undefined outside a table. */
function cursorCell(made: Editor): [number, number] | undefined {
  const { $head } = made.state.selection;
  for (let depth = $head.depth; depth > 0; depth -= 1) {
    if ($head.node(depth).type.name === 'table') {
      const table = $head.node(depth);
      const rect = TableMap.get(table).findCell($head.before(depth + 2) - $head.start(depth));
      return [rect.top, rect.left];
    }
  }
  return undefined;
}

function press(key: string): void {
  editor?.view.dom.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );
}

const typeText = (made: Editor, value: string): void => {
  made.view.dispatch(made.state.tr.insertText(value));
};

const buttons = (): HTMLButtonElement[] => [
  ...element.querySelectorAll<HTMLButtonElement>(`.${TABLE_OFFER_CLASS} button`),
];

describe('what a row and a cell hold (ADR 0166)', () => {
  it('counts no text but spaces as empty, and a key Stanza wrote as nothing written', () => {
    const made = open(
      [
        '<!-- keimeno: #tb00000003 type="note" -->',
        '| Name | Size | About | key |',
        '| --- | --- | --- | --- |',
        '| Fire | 3 | Hot | k7m2q9x4zb |',
        '|  |  |  | k7m2q9x4zc |',
        '',
      ].join('\n'),
    );
    const table = made.state.doc.nodeAt(tableAt(made));
    if (table === null) throw new Error('no table');
    expect(rowIsEmpty(table, 1, [NOTE])).toBe(false);
    expect(rowIsEmpty(table, 2, [NOTE])).toBe(true);
    expect(cellIsEmpty(table.child(2).child(0))).toBe(true);
  });

  it('takes a column of text, a number or a date as text alone, and rich text and plain tables not', () => {
    const made = open(`${DATA}\n${PLAIN}`);
    const data = made.state.doc.nodeAt(tableAt(made, 0));
    const plain = made.state.doc.nodeAt(tableAt(made, 1));
    if (data === null || plain === null) throw new Error('no table');
    expect([0, 1, 2].map((column) => holdsTextAlone(data, column, [NOTE]))).toEqual([
      true,
      true,
      false,
    ]);
    expect(holdsTextAlone(plain, 0, [NOTE])).toBe(false);
  });
});

describe('Enter in a table (ADR 0166)', () => {
  it('goes down at once in a cell of text alone, to the same column', () => {
    const made = open(DATA);
    inCell(made, 1, 1);
    press('Enter');
    expect(cursorCell(made)).toEqual([2, 1]);
    expect(text(made)).toBe(DATA);
  });

  it('adds a row to its own table from an empty paragraph, whatever follows it (B-477)', () => {
    for (const after of ['Text.\n', '> [!NOTE]\n> Text.\n', PLAIN.replace('01 -->', '09 -->')]) {
      const made = open(`${DATA}\n${after}`);
      inCell(made, 2, 2);
      press('Enter');
      press('Enter');
      expect(cursorCell(made)).toEqual([3, 0]);
      expect(text(made)).toBe(`${DATA.trimEnd()}\n|  |  |  |\n\n${after}`);
      made.destroy();
    }
  });

  it('goes from the header row to the first body row', () => {
    const made = open(DATA);
    inCell(made, 0, 0);
    press('Enter');
    expect(cursorCell(made)).toEqual([1, 0]);
  });

  it('splits a paragraph of rich text, and from an empty one goes down and removes it', () => {
    const made = open(PLAIN);
    inCell(made, 0, 0);
    press('Enter');
    // The header of a plain table is rich text: a second paragraph.
    expect(made.state.doc.nodeAt(tableAt(made))?.child(0).child(0).childCount).toBe(2);
    press('Enter');
    expect(cursorCell(made)).toEqual([1, 0]);
    expect(text(made)).toBe(PLAIN);
  });

  it('adds a row from the last row, and leaves the table from the empty row', () => {
    const made = open(DATA);
    inCell(made, 2, 0);
    press('Enter');
    expect(made.state.doc.nodeAt(tableAt(made))?.childCount).toBe(4);
    expect(cursorCell(made)).toEqual([3, 0]);
    typeText(made, 'Storm');
    // In a table of data: type, Enter, type, and Enter twice to leave.
    press('Enter');
    expect(cursorCell(made)).toEqual([4, 0]);
    press('Enter');
    expect(cursorCell(made)).toBeUndefined();
    expect(made.state.selection.$head.parent.type.name).toBe('paragraph');
    expect(made.state.doc.nodeAt(tableAt(made))?.childCount).toBe(4);
    expect(text(made)).toContain('| Storm |  |  |\n');
  });

  it('makes the row in one change, so that one Undo takes it back', () => {
    const made = open(DATA);
    inCell(made, 2, 0);
    let changes = 0;
    made.on('transaction', ({ transaction }) => {
      if (transaction.docChanged) changes += 1;
    });
    press('Enter');
    expect(changes).toBe(1);
  });

  it('leaves a form from its last row, and adds no row to it', () => {
    const made = open(
      [
        '<!-- keimeno: #tb00000004 form="note" -->',
        '| Name | Fire |',
        '| --- | --- |',
        '| Size | 3 |',
        '| About | Hot |',
        '',
      ].join('\n'),
    );
    inCell(made, 2, 1);
    press('Enter');
    press('Enter');
    expect(cursorCell(made)).toBeUndefined();
    expect(made.state.doc.nodeAt(tableAt(made))?.childCount).toBe(3);
  });

  it('removes an empty caption, and puts the cursor in the first cell', () => {
    const made = open(PLAIN);
    inCell(made, 1, 0);
    buttons()
      .find((button) => button.textContent === '+ Caption')
      ?.click();
    expect(made.state.selection.$head.parent.type.name).toBe('captionAbove');
    press('Enter');
    expect(cursorCell(made)).toEqual([0, 0]);
    expect(text(made)).toBe(PLAIN);
  });
});

describe('an empty row (ADR 0166)', () => {
  const EMPTY_ROW = [
    '<!-- keimeno: #tb00000001 -->',
    '| A | B |',
    '| --- | --- |',
    '| 1 | 2 |',
    '|  |  |',
    '',
    'After.',
    '',
  ].join('\n');

  it('goes when the cursor leaves it', () => {
    const made = open(EMPTY_ROW);
    inCell(made, 2, 0);
    made.commands.setTextSelection(made.state.doc.content.size - 2);
    expect(made.state.doc.nodeAt(tableAt(made))?.childCount).toBe(2);
    expect(made.state.selection.$head.parent.textContent).toBe('After.');
  });

  it('stays while the cursor moves in it, and when it is the only body row', () => {
    const made = open(EMPTY_ROW);
    inCell(made, 2, 0);
    inCell(made, 2, 1);
    expect(made.state.doc.nodeAt(tableAt(made))?.childCount).toBe(3);
    const only = [
      '<!-- keimeno: #tb00000001 -->',
      '| A | B |',
      '| --- | --- |',
      '|  |  |',
      '',
      'After.',
      '',
    ].join('\n');
    editor?.destroy();
    const again = open(only);
    inCell(again, 1, 0);
    again.commands.setTextSelection(again.state.doc.content.size - 2);
    expect(again.state.doc.nodeAt(tableAt(again))?.childCount).toBe(2);
  });
});

describe('the buttons of a table (ADR 0166, ADR 0199)', () => {
  it('show only while the cursor is in it, with their titles', () => {
    const made = open(`Before.\n\n${PLAIN}\nAfter.\n`);
    expect(buttons()).toHaveLength(0);
    inCell(made, 1, 0);
    expect(buttons().map((button) => [button.textContent, button.title])).toEqual([
      ['+', 'Add a row at the end'],
      ['+', 'Add a column at the end'],
      ['+ Caption', 'Add a caption'],
    ]);
    made.commands.setTextSelection(made.state.doc.content.size - 2);
    expect(buttons()).toHaveLength(0);
  });

  it('add a row and a column at the end of a plain table', () => {
    const made = open(PLAIN);
    inCell(made, 0, 0);
    buttons()[0]?.click();
    expect(cursorCell(made)).toEqual([2, 0]);
    typeText(made, '3');
    buttons()[1]?.click();
    expect(cursorCell(made)).toEqual([0, 2]);
    const table = made.state.doc.nodeAt(tableAt(made));
    expect(table?.childCount).toBe(3);
    expect(table?.child(0).childCount).toBe(3);
  });

  it('ask the host for a column of a table of data, after the last one', () => {
    const made = open(DATA, true);
    inCell(made, 1, 0);
    expect(buttons()[1]?.title).toBe('Add a column, and its property to Note');
    buttons()[1]?.click();
    expect(columns).toEqual([{ table: 'tb00000002', column: 3 }]);
    expect(text(made)).toBe(DATA);
  });

  it('offer a form only + Caption, and a table with a caption no + Caption', () => {
    const made = open(
      [
        '<!-- keimeno: #tb00000004 form="note" -->',
        '| Name | Fire |',
        '| --- | --- |',
        '| Size | 3 |',
        '| About | Hot |',
        '',
      ].join('\n'),
    );
    inCell(made, 1, 1);
    expect(buttons().map((button) => button.textContent)).toEqual(['+ Caption']);
    editor?.destroy();
    const captioned = open(`${PLAIN}\n<!-- keimeno: .caption -->\nMeasurements.\n`);
    inCell(captioned, 1, 0);
    expect(buttons().map((button) => button.textContent)).toEqual(['+', '+']);
  });

  it('stand at the edges of the table, over the page', () => {
    // jsdom lays nothing out, so the table and the buttons get a size here.
    const sizes: Record<string, readonly [number, number, number, number]> = {
      TABLE: [40, 100, 300, 90],
      TR: [0, 0, 300, 30],
      BUTTON: [0, 0, 60, 20],
    };
    const names = ['offsetLeft', 'offsetTop', 'offsetWidth', 'offsetHeight'] as const;
    const spies = names.map((name, index) =>
      vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function size(
        this: HTMLElement,
      ) {
        return sizes[this.tagName]?.[index] ?? 0;
      }),
    );
    const made = open(PLAIN);
    inCell(made, 1, 0);
    expect(buttons().map((button) => [button.style.left, button.style.top])).toEqual([
      ['14px', '184px'],
      ['346px', '107px'],
      ['280px', '78px'],
    ]);
    for (const spy of spies) spy.mockRestore();
  });
});

describe('+ Caption of a figure (ADR 0170)', () => {
  it('stands at a selected figure without a caption, and adds one', () => {
    const made = open('Before.\n\n<!-- keimeno: #fg00000001 -->\n![A pump](p.png)\n');
    let figure = -1;
    made.state.doc.forEach((node, pos) => {
      if (node.type.name === 'figure') figure = pos;
    });
    expect(buttons()).toHaveLength(0);
    made.view.dispatch(made.state.tr.setSelection(NodeSelection.create(made.state.doc, figure)));
    expect(buttons().map((button) => [button.textContent, button.title])).toEqual([
      ['+ Caption', 'Add a caption'],
    ]);
    buttons()[0]?.click();
    expect(made.state.selection.$head.parent.type.name).toMatch(/^caption/u);
    // A figure with a caption has no + Caption.
    let found = -1;
    made.state.doc.forEach((node, pos) => {
      if (node.type.name === 'figure') found = pos;
    });
    made.view.dispatch(made.state.tr.setSelection(NodeSelection.create(made.state.doc, found)));
    expect(buttons()).toHaveLength(0);
  });
});

describe('a row with space to fill in by hand (ADR 0172)', () => {
  const SIGNED = [
    '<!-- keimeno: #tb00000001 fill="by-hand by-hand" -->',
    '| Name | Signature |',
    '| --- | --- |',
    '| Ada |  |',
    '|  |  |',
    '',
    'After.',
    '',
  ].join('\n');

  it('is not empty, so it stays when the cursor leaves it', () => {
    const made = open(SIGNED);
    const table = made.state.doc.nodeAt(tableAt(made));
    if (table === null) throw new Error('no table');
    expect(rowIsEmpty(table, 2, [NOTE])).toBe(false);
    inCell(made, 2, 0);
    made.commands.setTextSelection(made.state.doc.content.size - 2);
    expect(made.state.doc.nodeAt(tableAt(made))?.childCount).toBe(3);
  });

  it('takes Enter down a row, and does not leave the table', () => {
    const made = open(SIGNED);
    inCell(made, 1, 1);
    press('Enter');
    expect(cursorCell(made)).toEqual([2, 1]);
  });
});
