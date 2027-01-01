/**
 * The rows of a table that are not plain rows (ADR 0184): the group rows and the footer row that
 * the annotation of a table written by hand says it has, and the groups of a table a view draws.
 */
import { cellIsBlank } from './column-fill.js';
import type { Table, TableCell } from './document.js';

export type TableRowKind = 'body' | 'group' | 'footer';

/** Whether a row can be a group row: text in its first cell only, of more than one. */
const namesGroup = ([first, ...others]: readonly TableCell[]): boolean =>
  first !== undefined && others.length > 0 && !cellIsBlank(first) && others.every(cellIsBlank);

/** Whether each row of a table is a record or a part of one, so that none is a group or footer. */
export const holdsRecords = (table: Pick<Table, 'recordType' | 'form'>): boolean =>
  table.recordType !== undefined || table.form !== undefined;

/** What each body row of a table is, in the order of its rows. */
export function tableRowKinds(table: Table): readonly TableRowKind[] {
  const { groups } = table;
  if (groups !== undefined) {
    const starts = new Set(groups.as === 'rows' ? groups.starts : []);
    return table.rows.map((_, index) => (starts.has(index) ? 'group' : 'body'));
  }
  const marked = !holdsRecords(table);
  return table.rows.map((row, index) => {
    if (!marked) return 'body';
    if (table.footerRow === true && index === table.rows.length - 1) return 'footer';
    return table.groupRows === true && namesGroup(row) ? 'group' : 'body';
  });
}
