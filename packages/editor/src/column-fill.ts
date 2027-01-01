/**
 * Space to fill in by hand in the editor (ADR 0172): an empty body cell of a column whose `fill`
 * says `by-hand` gets the class that the stylesheet's CSS makes as tall as its fill height, and a
 * light area in the editor, with "To fill in by hand" for a screen reader.
 */
import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { FILL_CELL_CLASS } from '@stanza/css';

/** What a screen reader says for a cell to fill in by hand. */
export const FILL_CELL_LABEL = 'To fill in by hand';

/** Whether a cell node holds no text and no picture or other leaf. */
function blank(cell: EditorNode): boolean {
  let empty = true;
  cell.descendants((node) => {
    if (!empty) return false;
    if (node.isText) {
      if ((node.text ?? '').trim() !== '') empty = false;
    } else if (node.isLeaf) empty = false;
    return true;
  });
  return empty;
}

/** Whether the column at `index` of a table node is to be filled in by hand. */
export function fillsByHandNode(table: EditorNode, index: number): boolean {
  const fill: unknown = table.attrs['fill'];
  return Array.isArray(fill) && fill[index] === 'by-hand';
}

/** Whether the cell at `column` of a body row of a table node is space to fill in. */
export function isSpaceToFillNode(table: EditorNode, cell: EditorNode, column: number): boolean {
  return table.attrs['form'] == null && fillsByHandNode(table, column) && blank(cell);
}

const KEY = new PluginKey<DecorationSet>('columnFill');

function decorate(doc: EditorNode): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== 'table') return true;
    const fill: unknown = node.attrs['fill'];
    if (!Array.isArray(fill) || node.attrs['form'] != null) return true;
    node.forEach((row, rowOffset, rowIndex) => {
      const header = rowIndex === 0 && row.firstChild?.type.name === 'tableHeader';
      if (header) return;
      row.forEach((cell, cellOffset, column) => {
        if (!isSpaceToFillNode(node, cell, column)) return;
        const at = pos + 1 + rowOffset + 1 + cellOffset;
        decorations.push(
          Decoration.node(at, at + cell.nodeSize, {
            class: FILL_CELL_CLASS,
            'aria-label': FILL_CELL_LABEL,
          }),
        );
      });
    });
    return true;
  });
  return DecorationSet.create(doc, decorations);
}

export const ColumnFill = Extension.create({
  name: 'columnFill',
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: KEY,
        state: {
          init: (_config, state) => decorate(state.doc),
          apply: (tr, old) => (tr.docChanged ? decorate(tr.doc) : old),
        },
        props: { decorations: (state) => KEY.getState(state) },
      }),
    ];
  },
});
