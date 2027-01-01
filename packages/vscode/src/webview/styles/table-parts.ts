import { FOOTER_ROW_CLASS, GROUP_ROW_CLASS } from '@stanza/css';
/**
 * The parts of a table style in the Styles view (ADR 0107): the table, the header row, the banded
 * rows and the borders, each selected on the sample table or from the buttons under it, and the
 * cell text, which is the cell style in the samples. The inspector shows the properties of the
 * part chosen, under the title it has here.
 */

export type TablePart =
  'table' | 'header-row' | 'group-row' | 'banded-rows' | 'footer-row' | 'borders';

/** The parts in the order of the buttons, each with its title, which is also its group of properties. */
export const TABLE_PARTS: readonly (readonly [TablePart, string])[] = [
  ['table', 'Table'],
  ['header-row', 'Header row'],
  ['group-row', 'Group row'],
  ['banded-rows', 'Banded rows'],
  ['footer-row', 'Footer row'],
  ['borders', 'Borders'],
];

export const partTitle = (part: TablePart): string =>
  TABLE_PARTS.find(([id]) => id === part)?.[1] ?? 'Table';

/** How near the edge of a cell, in pixels, a click picks the borders. */
const EDGE = 4;

/**
 * The part of a sample table at a click: near the edge of a cell, or on the table between cells,
 * the borders; in a header cell the header row; in a cell of a group row or the footer row that row; in a body cell the banded rows; anywhere else the
 * table.
 */
export function partAt(target: EventTarget | null, x: number, y: number): TablePart {
  const cell = target instanceof Element ? target.closest('th, td') : null;
  if (cell === null)
    return target instanceof Element && target.closest('table') ? 'borders' : 'table';
  const box = cell.getBoundingClientRect();
  if (
    box.width > 0 &&
    box.height > 0 &&
    Math.min(x - box.left, box.right - x, y - box.top, box.bottom - y) <= EDGE
  ) {
    return 'borders';
  }
  if (cell.classList.contains(GROUP_ROW_CLASS)) return 'group-row';
  if (cell.classList.contains(FOOTER_ROW_CLASS)) return 'footer-row';
  return cell.tagName === 'TH' ? 'header-row' : 'banded-rows';
}
