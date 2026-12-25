import {
  checkView,
  drawView,
  inlineText,
  viewDataFromPlain,
  type CellBlock,
  type ListItemBlock,
  type Stylesheet,
  type ViewCell,
} from '@stanza/core';
import type { DrawnView, ViewDrawer } from '@stanza/editor';
import { parseCellMarkdown, readViewBlock } from '@stanza/format';
import type { DataSetView } from '../../shared/protocol.js';

/**
 * The views of the document in the editor (ADR 0111): each is read, checked and drawn here from the
 * sets of data the host sent, with the stylesheet's formats of values, and the editor shows the
 * table. Nothing of it is written into the document.
 */

/** The lines of a cell: rich text as its paragraphs, and a list item on a line of its own. */
export function cellLines(cell: ViewCell): string[] {
  if (!cell.rich) return cell.text === '' ? [] : [cell.drawn ?? cell.text];
  const lines = (blocks: readonly (CellBlock | ListItemBlock)[], prefix: string): string[] =>
    blocks.flatMap((block) =>
      block.type === 'paragraph'
        ? [prefix + block.content.map(inlineText).join('')]
        : block.type === 'list'
          ? block.items.flatMap((item, index) =>
              lines(
                item.blocks,
                `${prefix}${block.kind === 'numbered' ? `${String(index + 1)}.` : '•'} `,
              ),
            )
          : [],
    );
  return lines(parseCellMarkdown(cell.text), '');
}

/** Draws views from these sets, with the formats of the stylesheet in force when one is drawn. */
export function viewDrawer(
  sets: readonly DataSetView[],
  stylesheet: () => Stylesheet | undefined,
): ViewDrawer {
  // The protocol repeats the shape of a set, since it may not import `core`.
  const data = viewDataFromPlain(sets);
  return (text): DrawnView => {
    const read = readViewBlock(text);
    const problems = read.diagnostics.map((d) => d.message);
    if (read.view === undefined) return { layout: 'grid', header: [], rows: [], problems };
    const { view } = read;
    problems.push(...checkView(view, data).map((d) => d.message));
    const set = data.sets.get(view.data);
    if (set === undefined) {
      return { data: view.data, layout: view.layout, header: [], rows: [], problems };
    }
    const formats = stylesheet()?.values;
    const drawn = drawView(view, set, {
      ...(formats !== undefined ? { formats } : {}),
      reference: data.reference,
    });
    problems.push(...drawn.diagnostics.map((d) => d.message));
    const { table } = drawn;
    const source = table.record === undefined ? undefined : data.sourceOf(table.record);
    return {
      data: view.data,
      layout: table.layout,
      header: table.header,
      ...(table.align !== undefined ? { align: table.align } : {}),
      rows: table.rows.map((row) => {
        const from = row.record === undefined ? undefined : data.sourceOf(row.record);
        return {
          cells: row.cells.map(cellLines),
          ...(row.cells.some((cell) => cell.style !== undefined)
            ? { styles: row.cells.map((cell) => cell.style) }
            : {}),
          ...(from !== undefined ? { source: from } : {}),
        };
      }),
      ...(table.group !== undefined
        ? {
            group: {
              label: table.group.label,
              as: table.group.as,
              groups: table.group.groups.map(({ cell, heading, rows }) => ({
                cell: cellLines(cell),
                ...(cell.style !== undefined ? { style: cell.style } : {}),
                heading,
                rows,
              })),
            },
          }
        : {}),
      ...(source !== undefined ? { source } : {}),
      problems,
    };
  };
}

/** The catalogued sets, by name, for the inspector's form of a view. */
export function catalogued(sets: readonly DataSetView[]): ReadonlyMap<string, DataSetView> {
  return new Map(sets.filter((set) => set.catalogued).map((set) => [set.name, set]));
}
