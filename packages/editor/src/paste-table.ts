/**
 * A Markdown table in pasted text (B-487): lines that are a pipe table, a header row, a row of
 * markers and rows, become a table, with the alignment of the markers. No other Markdown is read:
 * what is in a cell stays the text it is.
 */
import type { ColumnAlign } from '@stanza/core';
import { Fragment, type Node as EditorNode, type Schema, type Slice } from '@tiptap/pm/model';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { cellPlace } from './selection.js';

/** Stands for something in a line that is not text, such as a reference, and is one position. */
const OBJECT = '\ufffc';

/** The cells of a line of a pipe table, as content; undefined when the line has no `|`. */
function cellsOf(line: EditorNode): Fragment[] | undefined {
  const text = line.textBetween(0, line.content.size, undefined, OBJECT);
  // A position in the text is one in the line only when nothing in it is larger than one.
  if (text.length !== line.content.size) return undefined;
  const pipes = [...text.matchAll(/(?<!\\)\|/g)].map((match) => match.index);
  if (pipes.length === 0) return undefined;
  const starts = [0, ...pipes.map((at) => at + 1)];
  const ranges = starts.map((from, index) => {
    const cell = text.slice(from, pipes[index] ?? text.length);
    const start = from + cell.length - cell.trimStart().length;
    return { from: start, to: start + cell.trim().length };
  });
  // The pipes at the ends of a line are its border, and there is no cell outside them.
  const blank = (range: { from: number; to: number } | undefined): boolean =>
    range !== undefined && range.from === range.to;
  if (blank(ranges[0])) ranges.shift();
  if (ranges.length > 1 && blank(ranges.at(-1)) && /\|\s*$/.test(text)) ranges.pop();
  return ranges.map(({ from, to }) => {
    // `\|` is how a pipe is written in a cell.
    let content = Fragment.empty;
    let start = from;
    for (const { index } of text.slice(from, to).matchAll(/\\\|/g)) {
      content = content.append(line.content.cut(start, from + index));
      start = from + index + 1;
    }
    return content.append(line.content.cut(start, to));
  });
}

const plain = (cell: Fragment): string => cell.textBetween(0, cell.size, undefined, OBJECT);

/** The alignment that a row of markers gives its columns; undefined when it is another row. */
function markersOf(cells: readonly Fragment[]): ColumnAlign[] | undefined {
  const found = cells.map((cell) => /^(:?)-+(:?)$/.exec(plain(cell)));
  if (found.length === 0 || found.includes(null)) return undefined;
  return found.map((match) => {
    const left = match?.[1] === ':';
    const right = match?.[2] === ':';
    return left && right ? 'center' : left ? 'left' : right ? 'right' : 'default';
  });
}

/**
 * The table that the lines of a paste are, or undefined when they are not one table and nothing
 * else. A short row gets empty cells, as on GitHub. A row with more cells than the header, which
 * GitHub cuts off, makes the lines no table, so that no text is lost.
 */
export function pastedTable(slice: Slice, schema: Schema): EditorNode | undefined {
  const { table, tableRow, tableHeader, tableCell, paragraph } = schema.nodes;
  if (!table || !tableRow || !tableHeader || !tableCell || !paragraph) return undefined;
  // The line end after the last row leaves an empty line, and one may be copied above the table.
  const all = slice.content.content;
  const filled = all.map((line) => line.content.size > 0);
  const lines = all.slice(Math.max(filled.indexOf(true), 0), filled.lastIndexOf(true) + 1);
  if (lines.length < 2 || lines.some((line) => line.type !== paragraph)) return undefined;
  const cells: Fragment[][] = [];
  for (const line of lines) {
    const found = cellsOf(line);
    if (found === undefined) return undefined;
    cells.push(found);
  }
  const [header = [], markers = [], ...rows] = cells;
  const align = markersOf(markers);
  if (align?.length !== header.length) return undefined;
  // A second row of markers is that of a second table, under the first.
  if (rows.some((row) => row.length > header.length || markersOf(row) !== undefined)) {
    return undefined;
  }
  const row = (type: typeof tableCell, of: readonly Fragment[]): EditorNode =>
    tableRow.create(
      null,
      header.map((_, index) => type.create(null, paragraph.create(null, of[index]))),
    );
  return table.create(align.some((each) => each !== 'default') ? { align } : null, [
    row(tableHeader, header),
    ...rows.map((each) => row(tableCell, each)),
  ]);
}

/**
 * Puts a pasted table at the selection, in place of an empty paragraph; undefined where no table
 * can stand, such as in a cell, a caption or a note.
 */
export function placeTable(state: EditorState, table: EditorNode): Transaction | undefined {
  const { $from, $to } = state.selection;
  if (cellPlace($from) !== undefined || cellPlace($to) !== undefined) return undefined;
  const inText = $from.parent.isTextblock;
  if (inText && !['paragraph', 'heading'].includes($from.parent.type.name)) return undefined;
  const depth = inText ? $from.depth - 1 : $from.depth;
  const index = $from.index(depth);
  if (!$from.node(depth).canReplaceWith(index, index, table.type)) return undefined;
  const empty = $from.parent.type.name === 'paragraph' && $from.parent.content.size === 0;
  return empty && $from.sameParent($to)
    ? state.tr.replaceRangeWith($from.before(), $from.after(), table)
    : state.tr.replaceSelectionWith(table, false);
}
