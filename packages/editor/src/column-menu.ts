import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as EditorNode } from '@tiptap/pm/model';
import type { RecordType } from '@stanza/core';
import { RECORD_TYPES_META } from './forms.js';
import { columnBeside } from './move-cells.js';
import { ownKeyColumnOf } from './own-keys.js';

/**
 * The column menu of a table (ADR 0145): a button in each header cell of a top-level table without
 * a type opens a menu of what the column holds. Choosing in it makes the table data, which the
 * host does; the editor only offers the button and says which table and column it is. A table of
 * data has the button too, for the alignment of its columns, on the columns that are shown.
 */

/** A header cell's button that opens the menu of its column. */
export const COLUMN_MENU_CLASS = 'stanza-column-menu';

/** The table and the column a menu is opened for, and the button to show it at. */
export interface ColumnMenuRequest {
  /** The ID of the table. */
  readonly table: string;
  /** The column, from 0. */
  readonly column: number;
  /** The text of the column's header. */
  readonly header: string;
  readonly anchor: HTMLElement;
  /** Whether the table is data with Stanza's own key, which Show keys draws (ADR 0145). */
  readonly ownKeys: boolean;
  /** Whether the table is data: it has a record type (ADR 0108). */
  readonly typed: boolean;
  /** Whether the column can move to the left and to the right (ADR 0185). */
  readonly canMove: { readonly left: boolean; readonly right: boolean };
}

export interface ColumnMenuOptions {
  /** Opens the menu of a column; none when left out. */
  readonly open: ((request: ColumnMenuRequest) => void) | undefined;
  /** Whether the document can be edited now. */
  readonly editable: () => boolean;
  /** The record types of the project, to find the tables with Stanza's own key. */
  readonly recordTypes: () => readonly RecordType[];
}

const KEY = new PluginKey<DecorationSet>('column-menu');

/**
 * The buttons of the header cells of the top-level tables with an ID: of those without a type, for
 * their column types, and of those with one, for the alignment of their columns (ADR 0154),
 * except on the column of Stanza's own key.
 */
function buttons(
  doc: EditorNode,
  open: (request: ColumnMenuRequest) => void,
  types: readonly RecordType[],
): DecorationSet {
  const found: Decoration[] = [];
  doc.forEach((table, tablePos) => {
    if (table.type.name !== 'table') return;
    const id: unknown = table.attrs['id'];
    if (typeof id !== 'string' || table.attrs['form'] != null) return;
    const typed = table.attrs['recordType'] != null;
    const own = typed ? ownKeyColumnOf(table, types) : undefined;
    const header = table.firstChild;
    if (header === null || header.firstChild?.type.name !== 'tableHeader') return;
    let cellPos = tablePos + 2;
    header.forEach((cell, _offset, column) => {
      const text = cell.textContent.trim();
      if (column === own) {
        cellPos += cell.nodeSize;
        return;
      }
      const canMove = {
        left: columnBeside(table, column, 'left', types) !== undefined,
        right: columnBeside(table, column, 'right', types) !== undefined,
      };
      found.push(
        Decoration.widget(
          cellPos + 1,
          () => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = COLUMN_MENU_CLASS;
            button.textContent = '▾';
            button.contentEditable = 'false';
            button.title = `What the column ${text === '' ? String(column + 1) : `"${text}"`} holds`;
            button.setAttribute('aria-label', button.title);
            button.addEventListener('mousedown', (event) => {
              event.preventDefault();
            });
            button.addEventListener('click', (event) => {
              event.preventDefault();
              open({
                table: id,
                column,
                header: text,
                anchor: button,
                ownKeys: own !== undefined,
                typed,
                canMove,
              });
            });
            return button;
          },
          {
            side: -1,
            key: `column-menu-${id}-${String(column)}-${text}-${String(canMove.right)}`,
            ignoreSelection: true,
          },
        ),
      );
      cellPos += cell.nodeSize;
    });
  });
  return DecorationSet.create(doc, found);
}

export const ColumnMenu = Extension.create<ColumnMenuOptions>({
  name: 'columnMenu',
  addOptions: () => ({ open: undefined, editable: () => true, recordTypes: () => [] }),
  addProseMirrorPlugins() {
    const { open, editable, recordTypes } = this.options;
    if (open === undefined) return [];
    return [
      new Plugin<DecorationSet>({
        key: KEY,
        state: {
          init: (_config, state) => buttons(state.doc, open, recordTypes()),
          apply: (tr, previous, _old, state) =>
            tr.docChanged || tr.getMeta(RECORD_TYPES_META) === true
              ? buttons(state.doc, open, recordTypes())
              : previous,
        },
        props: {
          decorations: (state) => (editable() ? KEY.getState(state) : DecorationSet.empty),
        },
      }),
    ];
  },
});
