// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseDocument } from '@stanza/format';
import { COLUMN_MENU_CLASS, type ColumnMenuRequest } from './column-menu.js';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

/** The column menu of a table without a type (ADR 0145). */

let element: HTMLElement;
let editor: StanzaEditor | undefined;
let opened: ColumnMenuRequest[] = [];

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
  opened = [];
});
afterEach(() => {
  editor?.destroy();
  editor = undefined;
  document.body.replaceChildren();
});

const TABLES = `---
stanza-format: 1
---

<!-- stanza: #tb00000001 -->
| Name | Status |
| --- | --- |
| Fire | open |

<!-- stanza: #tb00000002 type="risk" -->
| Name | Status |
| --- | --- |
| Flood | closed |
`;

function open(text: string, withMenu = true): StanzaEditor {
  const parsed = parseDocument(text);
  expect(parsed.diagnostics).toEqual([]);
  editor = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parsed.document,
    ...(withMenu ? { onColumnMenu: (request: ColumnMenuRequest) => opened.push(request) } : {}),
  });
  return editor;
}

const buttons = (): HTMLButtonElement[] => [
  ...element.querySelectorAll<HTMLButtonElement>(`.${COLUMN_MENU_CLASS}`),
];

describe('the column menu', () => {
  it('has a button in each header cell of a table without a type, and none in a typed one', () => {
    open(TABLES);
    expect(buttons()).toHaveLength(2);
    expect(buttons().every((button) => button.closest('th') !== null)).toBe(true);
    expect(buttons()[1]?.title).toBe('What the column "Status" holds');
  });

  it('says which table and column it was opened for', () => {
    open(TABLES);
    buttons()[1]?.click();
    expect(opened.map(({ table, column, header }) => ({ table, column, header }))).toEqual([
      { table: 'tb00000001', column: 1, header: 'Status' },
    ]);
  });

  it('has no buttons without a menu to open, or while the document cannot be edited', () => {
    open(TABLES, false);
    expect(buttons()).toHaveLength(0);
    editor?.destroy();
    open(TABLES).setEditable(false);
    expect(buttons()).toHaveLength(0);
  });
});
