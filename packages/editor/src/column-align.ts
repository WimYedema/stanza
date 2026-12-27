/**
 * The alignment of the columns of tables in the editor (ADR 0154): a class on each table that names
 * the alignment of each of its columns, `stanza-align-2-right`, which the page's style sheet turns
 * into the alignment of that column's cells. A column of a number field of a typed table is right
 * when its `align` says nothing, as in the build. The cells of its choices get the class of the cell
 * style of their value (ADR 0181).
 */
import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import {
  alignColumns,
  hasCellStyles,
  labelledField,
  valueCellStyle,
  type ColumnAlign,
  type RecordType,
} from '@stanza/core';
import { cellClass } from '@stanza/css';

/** The prefix of the class of a column's alignment. */
export const ALIGN_CLASS = 'stanza-align';

/**
 * The class of a row beside a merged group cell that starts in a row above it (ADR 0184): it has
 * one cell fewer, so its cells are one place further left among the children of the row (B-507).
 */
export const BESIDE_GROUP_CLASS = 'stanza-beside-group';

/** The most columns whose alignment the page's style sheet has rules for. */
export const MAX_ALIGNED_COLUMNS = 40;

export interface ColumnAlignmentOptions {
  readonly recordTypes: () => readonly RecordType[];
}

/** The classes of a table's alignment: one for each column that is not the default. */
export function alignClasses(aligned: readonly ColumnAlign[]): string {
  return aligned
    .flatMap((align, index) =>
      align === 'default' || index >= MAX_ALIGNED_COLUMNS
        ? []
        : [`${ALIGN_CLASS}-${String(index + 1)}-${align}`],
    )
    .join(' ');
}

/** The alignment of a table node's columns as they are drawn. */
function alignedColumns(node: EditorNode, types: readonly RecordType[]): readonly ColumnAlign[] {
  const header = node.firstChild;
  const headers: string[] = [];
  header?.forEach((cell) => headers.push(cell.textContent));
  const typeName: unknown = node.attrs['recordType'];
  const type =
    typeof typeName === 'string' ? types.find((each) => each.name === typeName) : undefined;
  const align: unknown = node.attrs['align'];
  return alignColumns(Array.isArray(align) ? (align as ColumnAlign[]) : undefined, headers, type);
}

/** The cells of a table of data whose value has a cell style, with the class of the style. */
function styledCells(table: EditorNode, pos: number, type: RecordType): Decoration[] {
  if (!hasCellStyles(type)) return [];
  const fields: ReturnType<typeof labelledField>[] = [];
  table.firstChild?.forEach((cell) => fields.push(labelledField(type, cell.textContent)));
  const found: Decoration[] = [];
  table.forEach((row, rowOffset, rowIndex) => {
    if (rowIndex === 0) return;
    row.forEach((cell, offset, column) => {
      const field = fields[column];
      const style =
        field === undefined ? undefined : valueCellStyle(field, cell.textContent.trim());
      if (style === undefined) return;
      const at = pos + 1 + rowOffset + 1 + offset;
      found.push(Decoration.node(at, at + cell.nodeSize, { class: cellClass(style) }));
    });
  });
  return found;
}

const KEY = new PluginKey<DecorationSet>('columnAlignment');

export const ColumnAlignment = Extension.create<ColumnAlignmentOptions>({
  name: 'columnAlignment',
  addOptions: () => ({ recordTypes: () => [] }),
  addProseMirrorPlugins() {
    const { recordTypes } = this.options;
    const decorate = (doc: EditorNode): DecorationSet => {
      const decorations: Decoration[] = [];
      const types = recordTypes();
      doc.descendants((node, pos) => {
        if (node.type.name !== 'table') return true;
        const classes = alignClasses(alignedColumns(node, types));
        if (classes !== '') {
          decorations.push(Decoration.node(pos, pos + node.nodeSize, { class: classes }));
        }
        const type = types.find((each) => each.name === node.attrs['recordType']);
        if (type !== undefined) decorations.push(...styledCells(node, pos, type));
        return false;
      });
      return DecorationSet.create(doc, decorations);
    };
    return [
      new Plugin<DecorationSet>({
        key: KEY,
        state: {
          init: (_config, state) => decorate(state.doc),
          // The record types can change without a change of the document, so each transaction
          // draws them again; a document has few tables.
          apply: (tr, old) => (tr.docChanged || tr.getMeta(KEY) === true ? decorate(tr.doc) : old),
        },
        props: {
          decorations: (state) => KEY.getState(state),
        },
      }),
    ];
  },
});

/**
 * The rules of the page's style sheet for the classes of `alignClasses`: the cells of a column, but
 * not the cell of a group row, which is over them all (ADR 0184), and the paragraphs in them, which would otherwise take the alignment of their style.
 */
export function columnAlignCss(): string {
  const rules: string[] = [];
  for (let column = 1; column <= MAX_ALIGNED_COLUMNS; column++) {
    for (const align of ['left', 'center', 'right'] as const) {
      const rows = `table.${ALIGN_CLASS}-${String(column)}-${align} > tbody > tr`;
      const cells = [
        `${rows}:not(.${BESIDE_GROUP_CLASS}) > :nth-child(${String(column)}):not([colspan])`,
      ];
      if (column > 1)
        cells.push(`${rows}.${BESIDE_GROUP_CLASS} > :nth-child(${String(column - 1)})`);
      const selectors = cells.flatMap((cell) => [cell, `${cell} p`]);
      rules.push(`${selectors.join(', ')} { text-align: ${align}; }`);
    }
  }
  return rules.join('\n');
}

/** Asks the editor to draw the alignment again, after the record types changed. */
export const COLUMN_ALIGNMENT_META = KEY;
