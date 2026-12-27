/**
 * The shape every table keeps, whatever edit made it (B-510, B-511, B-512, B-514): its first row is the
 * header row and no other row has header cells (ADR 0023, ADR 0048), and what it says for each
 * column, its width, alignment and space to fill in, has one value for each column.
 */
import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state';

type ListName = 'widths' | 'align' | 'fill';

/** What a new column has: no alignment of its own, no space to fill in, and a width like the others. */
function newValue(name: ListName, list: readonly unknown[]): unknown {
  if (name === 'align') return 'default';
  if (name === 'fill') return 'none';
  const widths = list.map(Number);
  const sum = widths.reduce((total, width) => total + width, 0);
  return widths.length === 0 ? 1 : Math.max(1, Math.round(sum / widths.length));
}

/**
 * The attributes of a table after `removed` columns at `at` went and `added` came there, or
 * undefined when it says nothing for each column.
 */
export function splicedColumns(
  attrs: Readonly<Record<string, unknown>>,
  at: number,
  removed: number,
  added: number,
): Record<string, unknown> | undefined {
  const changed: Record<string, unknown> = {};
  for (const name of ['widths', 'align', 'fill'] as const) {
    const value: unknown = attrs[name];
    if (!Array.isArray(value)) continue;
    const list: unknown[] = [...(value as unknown[])];
    const made = newValue(name, list);
    list.splice(at, removed, ...Array.from({ length: added }, () => made));
    changed[name] = list;
  }
  return Object.keys(changed).length === 0 ? undefined : { ...attrs, ...changed };
}

/** Puts a table at `pos` in shape again; positions of cells stay, as only their kind changes. */
function shapeTable(tr: Transaction, table: EditorNode, pos: number): void {
  const { tableHeader, tableCell } = table.type.schema.nodes;
  const columns = table.firstChild?.childCount ?? 0;
  if (tableHeader === undefined || tableCell === undefined || columns === 0) return;
  table.forEach((row, rowOffset, index) => {
    const wanted = index === 0 ? tableHeader : tableCell;
    row.forEach((cell, cellOffset) => {
      if (cell.type === wanted) return;
      tr.setNodeMarkup(pos + 1 + rowOffset + 1 + cellOffset, wanted);
    });
  });
  for (const name of ['widths', 'align', 'fill'] as const) {
    const value: unknown = table.attrs[name];
    if (!Array.isArray(value) || value.length === columns) continue;
    const list = value as unknown[];
    const missing = Math.max(0, columns - list.length);
    tr.setNodeAttribute(pos, name, [
      ...list.slice(0, columns),
      ...Array.from({ length: missing }, () => newValue(name, list)),
    ]);
  }
}

/** Keeps the shape of the tables that an edit changed, as part of the same step of the history. */
export const TableShape = Extension.create({
  name: 'tableShape',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('table-shape'),
        appendTransaction(transactions, before, state) {
          if (!transactions.some((each) => each.docChanged)) return null;
          const kept = new Set<EditorNode>();
          before.doc.forEach((node) => kept.add(node));
          const tr = state.tr;
          state.doc.forEach((block, offset) => {
            if (kept.has(block)) return;
            const visit = (node: EditorNode, pos: number): boolean => {
              if (node.type.name !== 'table') return !node.isTextblock;
              shapeTable(tr, node, pos);
              return false;
            };
            if (visit(block, offset)) {
              block.descendants((node, pos) => visit(node, offset + 1 + pos));
            }
          });
          return tr.docChanged ? tr : null;
        },
      }),
    ];
  },
});
