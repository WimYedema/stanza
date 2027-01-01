/**
 * The group rows and the footer row of a table in the editor (ADR 0184): which rows they are, and
 * their look. A group row is drawn as one cell across the table, as it is printed, except while the
 * cursor is in it: then it has its cells, so that a row that is being typed can still get text in
 * the others.
 */
import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { FOOTER_ROW_CLASS, GROUP_ROW_CLASS } from '@stanza/css';

/** A cell of a group row that the first cell is drawn over. */
export const GROUP_REST_CLASS = 'stanza-group-rest';

/** Whether a cell node holds no text and no picture or other leaf. */
function blank(cell: EditorNode): boolean {
  let empty = true;
  cell.descendants((node) => {
    if (node.isText ? (node.text ?? '').trim() !== '' : node.isLeaf) empty = false;
    return empty;
  });
  return empty;
}

/** What keeps a row from being a group row: nothing, no text to name it by, or other text. */
export function groupRowProblem(row: EditorNode): 'no-name' | 'other-text' | undefined {
  let problem: 'no-name' | 'other-text' | undefined;
  row.forEach((cell, _offset, column) => {
    if (column > 0 && !blank(cell)) problem = 'other-text';
    else if (column === 0 && blank(cell)) problem = 'no-name';
  });
  return problem;
}

const isHeader = (row: EditorNode): boolean => row.firstChild?.type.name === 'tableHeader';

/** Whether each row of a table node is a record or a part of one (ADRs 0108, 0113). */
export const holdsRecordsNode = (table: EditorNode): boolean =>
  table.attrs['recordType'] != null || table.attrs['form'] != null;

/** What the row at `index` of a table node is, by the marks of the table. */
export function rowKindOf(table: EditorNode, index: number): 'body' | 'group' | 'footer' {
  if (index < 0 || index >= table.childCount || holdsRecordsNode(table)) return 'body';
  const row = table.child(index);
  if (isHeader(row)) return 'body';
  if (table.attrs['footerRow'] === true && index === table.childCount - 1) return 'footer';
  return table.attrs['groupRows'] === true &&
    row.childCount > 1 &&
    groupRowProblem(row) === undefined
    ? 'group'
    : 'body';
}

/** How many rows of a table node would be group rows if it had them. */
export function groupRowCount(table: EditorNode): number {
  let count = 0;
  table.forEach((row, _offset, index) => {
    const footer = table.attrs['footerRow'] === true && index === table.childCount - 1;
    if (!isHeader(row) && !footer && groupRowProblem(row) === undefined) count += 1;
  });
  return count;
}

const isMarked = (table: EditorNode): boolean =>
  table.attrs['groupRows'] === true || table.attrs['footerRow'] === true;

/** The position of the marked table row that holds the cursor, or -1. */
function activeRow({ selection }: EditorState): number {
  const { $head } = selection;
  for (let depth = $head.depth; depth > 0; depth -= 1) {
    if ($head.node(depth).type.name !== 'tableRow') continue;
    return isMarked($head.node(depth - 1)) ? $head.before(depth) : -1;
  }
  return -1;
}

interface Drawn {
  readonly active: number;
  readonly set: DecorationSet;
}

function decorate(state: EditorState, active: number): Drawn {
  const decorations: Decoration[] = [];
  state.doc.descendants((table, pos) => {
    if (table.type.name !== 'table') return !table.isTextblock;
    if (!isMarked(table)) return true;
    table.forEach((row, rowOffset, index) => {
      const kind = rowKindOf(table, index);
      if (kind === 'body') return;
      const rowAt = pos + 1 + rowOffset;
      const merged = kind === 'group' && rowAt !== active;
      row.forEach((cell, cellOffset, column) => {
        const at = rowAt + 1 + cellOffset;
        const attrs =
          kind === 'footer'
            ? { class: FOOTER_ROW_CLASS }
            : merged && column > 0
              ? { class: GROUP_REST_CLASS }
              : {
                  class: GROUP_ROW_CLASS,
                  ...(merged ? { colspan: String(row.childCount) } : {}),
                };
        decorations.push(Decoration.node(at, at + cell.nodeSize, attrs));
      });
    });
    return true;
  });
  return { active, set: DecorationSet.create(state.doc, decorations) };
}

const KEY = new PluginKey<Drawn>('markedRows');

export const MarkedRows = Extension.create({
  name: 'markedRows',
  addProseMirrorPlugins() {
    return [
      new Plugin<Drawn>({
        key: KEY,
        state: {
          init: (_config, state) => decorate(state, activeRow(state)),
          apply: (tr, old, _before, state) => {
            const active = activeRow(state);
            return tr.docChanged || active !== old.active ? decorate(state, active) : old;
          },
        },
        props: { decorations: (state) => KEY.getState(state)?.set },
      }),
    ];
  },
});
