/**
 * The columns of a table that are space to fill in by hand (ADR 0172): which columns, which cells,
 * and the empty cells that keep their row and pass the required check.
 */
import type { Table, TableCell } from './document.js';

/** Whether the column at `index` is to be filled in by hand. */
export function fillsByHand(table: Pick<Table, 'fill'>, index: number): boolean {
  return table.fill?.[index] === 'by-hand';
}

/** Whether a cell holds nothing: no block with text, or no block at all. */
export function cellIsBlank(cell: TableCell): boolean {
  return cell.blocks.every(
    (block) =>
      block.type === 'paragraph' &&
      block.content.every((inline) => inline.type === 'text' && inline.text.trim() === ''),
  );
}

/**
 * Whether a body cell is space to fill in: empty, in a column to fill in by hand. The header row
 * never is.
 */
export function isSpaceToFill(
  table: Pick<Table, 'fill'>,
  cell: TableCell,
  column: number,
): boolean {
  return fillsByHand(table, column) && cellIsBlank(cell);
}
