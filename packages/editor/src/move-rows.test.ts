// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Editor } from '@tiptap/core';
import type { RecordType } from '@stanza/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { CellSelection } from '@tiptap/pm/tables';
import { parseDocument, serializeDocument } from '@stanza/format';
import { COLUMN_MENU_CLASS, type ColumnMenuRequest } from './column-menu.js';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { ROW_GRIP_CLASS, ROW_LANDING_CLASS, type RowMoveAnswer } from './move-rows.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

/** Moving the rows and columns of a table (ADR 0185). */

let element: HTMLElement;
let editor: StanzaEditor | undefined;
let answers: RowMoveAnswer[] = [];
let menus: ColumnMenuRequest[] = [];

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
  answers = [];
  menus = [];
});
afterEach(() => {
  editor?.destroy();
  editor = undefined;
  document.body.replaceChildren();
});

const RISK: RecordType = {
  name: 'risk',
  label: 'Risk',
  fields: [
    { name: 'name', label: 'Name', required: false, type: { kind: 'text' } },
    { name: 'status', label: 'Status', required: false, type: { kind: 'text' } },
  ],
};

const document_ = (words: string, rows: string): string => `---
keimeno-format: 1
---

Before.

<!-- keimeno: #tb00000001${words} -->
${rows}
`;

const PLAIN = document_(
  ' widths="50 30 20" align="left right center"',
  `| Item | Cost | Who |
| --- | --- | --- |
| Walls | 10 | Ann |
| Roof | 20 | Bo |
| Doors | 30 | Cy |`,
);

function open(text: string, types: readonly RecordType[] = []): StanzaEditor {
  const parsed = parseDocument(text);
  expect(parsed.diagnostics).toEqual([]);
  editor = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parsed.document,
    recordTypes: types,
    onRowMove: (answer) => answers.push(answer),
    onColumnMenu: (request) => menus.push(request),
  });
  return editor;
}

const inner = (): Editor =>
  (element.querySelector('.ProseMirror') as unknown as { editor: Editor }).editor;

/** Where a text starts in the document. */
function at(text: string): number {
  let found: number | undefined;
  inner().view.state.doc.descendants((node, pos) => {
    if (node.isText && node.text === text) found = pos;
  });
  if (found === undefined) throw new Error(`No text "${text}".`);
  return found;
}

function cursorIn(text: string, offset = 1): void {
  const { view } = inner();
  view.dispatch(
    view.state.tr.setSelection(TextSelection.create(view.state.doc, at(text) + offset)),
  );
}

const press = (key: 'ArrowUp' | 'ArrowDown'): void => {
  inner().view.dom.dispatchEvent(
    new KeyboardEvent('keydown', { key, altKey: true, bubbles: true, cancelable: true }),
  );
};

const saved = (api: StanzaEditor): string => {
  const { document: doc, diagnostics } = api.getDocument();
  expect(diagnostics).toEqual([]);
  if (doc === undefined) throw new Error('No document.');
  return serializeDocument(doc);
};

/** The first cell of each row below the header, as saved. */
const firstCells = (api: StanzaEditor): string[] =>
  [...saved(api).matchAll(/^\| *([^|]*?) *\|/gm)].map((match) => match[1] ?? '').slice(2);

const grips = (): HTMLElement[] => [...element.querySelectorAll<HTMLElement>(`.${ROW_GRIP_CLASS}`)];

const pointer = (target: EventTarget, type: string, clientY: number, shiftKey = false): void => {
  target.dispatchEvent(
    new MouseEvent(type, { clientY, shiftKey, button: 0, bubbles: true, cancelable: true }),
  );
};

/** Gives each row of the table a box of 20 pixels high, which jsdom does not lay out. */
function layOut(): void {
  element.querySelectorAll('tr').forEach((row, index) => {
    row.getBoundingClientRect = () => new DOMRect(0, index * 20, 100, 20);
  });
}

describe('Alt+Up and Alt+Down in a table', () => {
  it('move the row, with the cursor where it was in its cell', () => {
    const api = open(PLAIN);
    cursorIn('Doors', 3);
    press('ArrowUp');
    expect(firstCells(api)).toEqual(['Walls', 'Doors', 'Roof']);
    expect(inner().state.selection.head).toBe(at('Doors') + 3);
    expect(answers).toEqual([{ kind: 'heard', text: 'Row 2 of 3' }]);
    press('ArrowDown');
    expect(firstCells(api)).toEqual(['Walls', 'Roof', 'Doors']);
    expect(inner().state.selection.head).toBe(at('Doors') + 3);
  });

  it('are one change, so one step for Undo', () => {
    const api = open(PLAIN);
    cursorIn('Walls');
    let changes = 0;
    inner().on('update', () => {
      changes += 1;
    });
    press('ArrowDown');
    expect(firstCells(api)).toEqual(['Roof', 'Walls', 'Doors']);
    expect(changes).toBe(1);
  });

  it('move the selected rows together, and keep them selected', () => {
    const api = open(PLAIN);
    const { view } = inner();
    const cell = (text: string) => view.state.doc.resolve(at(text) - 2);
    view.dispatch(
      view.state.tr.setSelection(
        CellSelection.create(view.state.doc, at('Roof') - 2, at('30') - 2),
      ),
    );
    expect(cell('Roof').parent.type.name).toBe('tableRow');
    press('ArrowUp');
    expect(firstCells(api)).toEqual(['Roof', 'Doors', 'Walls']);
    expect(answers).toEqual([{ kind: 'heard', text: 'Rows 1 to 2 of 3' }]);
    press('ArrowDown');
    expect(firstCells(api)).toEqual(['Walls', 'Roof', 'Doors']);
  });

  it('say only to a screen reader that the row is the first or the last', () => {
    const api = open(PLAIN);
    cursorIn('Walls');
    press('ArrowUp');
    cursorIn('Doors');
    press('ArrowDown');
    expect(saved(api)).toBe(PLAIN);
    expect(answers).toEqual([
      { kind: 'heard', text: 'First row' },
      { kind: 'heard', text: 'Last row' },
    ]);
  });

  it('leave the header row and the footer row where they are', () => {
    const text = PLAIN.replace('#tb00000001', '#tb00000001 footer-row');
    const api = open(saved(open(text)));
    cursorIn('Item');
    press('ArrowDown');
    cursorIn('Doors');
    press('ArrowUp');
    cursorIn('Roof');
    press('ArrowDown');
    expect(firstCells(api)).toEqual(['Walls', 'Roof', 'Doors']);
    expect(answers).toEqual([
      { kind: 'told', text: 'The header row stays first.' },
      { kind: 'told', text: 'The footer row stays last.' },
      { kind: 'heard', text: 'Last row' },
    ]);
  });

  it('keep an empty row that is moved', () => {
    const api = open(PLAIN.replace('| Roof | 20 | Bo |', '|  |  |  |'));
    const { view } = inner();
    const end = at('Ann') + 'Ann'.length;
    view.dispatch(
      view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(end + 4), 1)),
    );
    press('ArrowUp');
    expect(firstCells(api)).toEqual(['', 'Walls', 'Doors']);
  });

  it('keep the keys of the rows of a table of data', () => {
    const text = document_(
      ' type="risk"',
      `| Key | Name | Status |
| --- | --- | --- |
| k7m2q9x4z1 | Fire | open |
| k7m2q9x4z2 | Flood | closed |`,
    );
    const api = open(text, [RISK]);
    cursorIn('Flood');
    press('ArrowUp');
    expect(firstCells(api)).toEqual(['k7m2q9x4z2', 'k7m2q9x4z1']);
    expect(inner().state.selection.head).toBe(at('Flood') + 1);
  });

  it('do nothing outside a table, and tell that a view follows its data', () => {
    const api = open(
      `${PLAIN}\n\`\`\`keimeno-view\nof: risk\nfields: [name]\n\`\`\`\n`.replace(
        '```keimeno-view',
        '<!-- keimeno: #vw00000001 -->\n```keimeno-view',
      ),
    );
    const before = saved(api);
    cursorIn('Before.');
    press('ArrowUp');
    expect(answers).toEqual([]);
    const { view } = inner();
    let pos = -1;
    view.state.doc.forEach((node, offset) => {
      if (node.type.name === 'stanzaBlock') pos = offset;
    });
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
    press('ArrowUp');
    expect(answers.map((answer) => answer.kind)).toEqual(['view']);
    expect(saved(api)).toBe(before);
  });
});

describe('the handle of a row', () => {
  it('stands in each row that can move, and is no text', () => {
    open(PLAIN.replace('#tb00000001', '#tb00000001 footer-row'));
    expect(grips().map((grip) => grip.closest('tr')?.cells[1]?.textContent)).toEqual(['10', '20']);
    expect(grips().every((grip) => grip.textContent === '')).toBe(true);
  });

  it('goes while the document cannot be edited', () => {
    open(PLAIN).setEditable(false);
    expect(grips()).toEqual([]);
  });

  it('selects its row with a click, and the rows up to there with Shift', () => {
    open(PLAIN);
    pointer(grips()[0] as HTMLElement, 'pointerdown', 30);
    pointer(document, 'pointerup', 30);
    const rows = (): string[] => {
      const { selection } = inner().state;
      const found: string[] = [];
      if (selection instanceof CellSelection) {
        selection.forEachCell((cell) => found.push(cell.textContent));
      }
      return found;
    };
    expect(rows()).toEqual(['Walls', '10', 'Ann']);
    pointer(grips()[1] as HTMLElement, 'pointerdown', 50, true);
    pointer(document, 'pointerup', 50);
    expect(rows()).toEqual(['Walls', '10', 'Ann', 'Roof', '20', 'Bo']);
  });

  it('drags its row to where the line is, and not above the header', () => {
    const api = open(PLAIN);
    layOut();
    pointer(grips()[2] as HTMLElement, 'pointerdown', 70);
    pointer(document, 'pointermove', 2);
    expect(element.querySelector(`.${ROW_LANDING_CLASS}`)).not.toBeNull();
    pointer(document, 'pointerup', 2);
    expect(element.querySelector(`.${ROW_LANDING_CLASS}`)).toBeNull();
    expect(firstCells(api)).toEqual(['Doors', 'Walls', 'Roof']);
    expect(answers).toEqual([{ kind: 'heard', text: 'Row 1 of 3' }]);
  });

  it('drags the selected rows when it is one of them', () => {
    const api = open(PLAIN);
    layOut();
    pointer(grips()[0] as HTMLElement, 'pointerdown', 30);
    pointer(document, 'pointerup', 30);
    pointer(grips()[1] as HTMLElement, 'pointerdown', 50, true);
    pointer(document, 'pointerup', 50);
    layOut();
    pointer(grips()[0] as HTMLElement, 'pointerdown', 30);
    pointer(document, 'pointermove', 79);
    pointer(document, 'pointerup', 79);
    expect(firstCells(api)).toEqual(['Doors', 'Walls', 'Roof']);
  });

  it('stops with Escape', () => {
    const api = open(PLAIN);
    layOut();
    pointer(grips()[2] as HTMLElement, 'pointerdown', 70);
    pointer(document, 'pointermove', 25);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    pointer(document, 'pointerup', 25);
    expect(saved(api)).toBe(PLAIN);
    expect(element.querySelector(`.${ROW_LANDING_CLASS}`)).toBeNull();
  });
});

describe('Move left and Move right', () => {
  const move = (api: StanzaEditor, column: number, direction: 'left' | 'right') =>
    api.run({ type: 'move-column', table: 'tb00000001', column, direction });

  it('move the column with its width and its alignment', () => {
    const api = open(PLAIN);
    cursorIn('Bo');
    expect(move(api, 2, 'left').ok).toBe(true);
    const text = saved(api);
    expect(text).toContain('widths="50 20 30"');
    expect(text).toContain('align="left center right"');
    expect(text).toContain('| Roof | Bo | 20 |');
    expect(inner().state.selection.head).toBe(at('Bo') + 1);
    expect(move(api, 1, 'right').ok).toBe(true);
    expect(saved(api)).toBe(PLAIN);
  });

  it('are refused at the sides', () => {
    const api = open(PLAIN);
    expect(move(api, 0, 'left')).toMatchObject({ ok: false, message: 'It is the first column.' });
    expect(move(api, 2, 'right')).toMatchObject({ ok: false, message: 'It is the last column.' });
  });

  it('pass over the column of Stanza’s own key', () => {
    const api = open(
      document_(
        ' type="risk"',
        `| Name | Key | Status |
| --- | --- | --- |
| Fire | k7m2q9x4z1 | open |`,
      ),
      [RISK],
    );
    for (const button of element.querySelectorAll<HTMLElement>(`.${COLUMN_MENU_CLASS}`)) {
      button.click();
    }
    expect(menus.map((menu) => menu.canMove)).toEqual([
      { left: false, right: true },
      { left: true, right: false },
    ]);
    expect(move(api, 0, 'right').ok).toBe(true);
    expect(saved(api)).toContain('| k7m2q9x4z1 | open | Fire |');
  });

  it('leave the name of a group row in its first cell', () => {
    const api = open(
      document_(
        ' group-rows',
        `| Item | Cost |
| --- | --- |
| Design |  |
| Walls | 20 |`,
      ),
    );
    expect(move(api, 0, 'right').ok).toBe(true);
    expect(saved(api)).toContain('| Design |  |\n| 20 | Walls |');
  });
});
