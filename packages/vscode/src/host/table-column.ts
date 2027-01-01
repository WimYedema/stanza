/**
 * + Column on a table of data (ADR 0160): the property it adds to the type, and where; the table
 * with the new column; and the other uses of the type, which make the editor ask first.
 */
import { plainCell, type Document, type RecordType, type Table } from '@stanza/core';
import { recordTypeUses, type LoadedProject } from '@stanza/project';

/** The property + Column adds: its name and label, and its place among the type's fields. */
export interface NewColumnProperty {
  readonly name: string;
  readonly label: string;
  readonly at: number;
}

const LABEL = 'New column';

/** The plain text of a header cell. */
const headerText = (table: Table, column: number): string =>
  (table.header[column]?.blocks ?? [])
    .map((block) =>
      block.type === 'paragraph'
        ? block.content.map((inline) => ('text' in inline ? inline.text : '')).join('')
        : '',
    )
    .join(' ')
    .trim();

/**
 * The property for a column added at `column` (from 0, the place of the new column): "New column",
 * with a number when the type or the table has that name already, after the field of the column
 * before it, else at the end.
 */
export function newColumnProperty(
  type: RecordType,
  table: Table,
  column: number,
): NewColumnProperty {
  const taken = new Set(
    [
      ...type.fields.flatMap((field) => [field.name, field.label]),
      ...table.header.map((_, at) => headerText(table, at)),
    ].map((each) => each.toLowerCase()),
  );
  let label = LABEL;
  for (let n = 2; taken.has(label.toLowerCase()) || taken.has(nameOf(label)); n++) {
    label = `${LABEL} ${String(n)}`;
  }
  const before = column > 0 ? headerText(table, column - 1) : undefined;
  const after = type.fields.findIndex(
    (field) => before !== undefined && (field.label === before || field.name === before),
  );
  return { name: nameOf(label), label, at: after < 0 ? type.fields.length : after + 1 };
}

/** The place after the last column that is a property of the type, before Stanza's own key. */
export function endColumn(type: RecordType, table: Table): number {
  let end = 0;
  table.header.forEach((_, at) => {
    const text = headerText(table, at);
    if (type.fields.some((field) => field.label === text || field.name === text)) end = at + 1;
  });
  return end;
}

const nameOf = (label: string): string => label.toLowerCase().replace(/\s+/g, '-');

/** The table with an empty column at `column`, headed by `header`. */
export function withColumn(table: Table, column: number, header: string): Table {
  const at = Math.max(0, Math.min(column, table.header.length));
  const insert = <T>(items: readonly T[], item: T): T[] => [
    ...items.slice(0, at),
    item,
    ...items.slice(at),
  ];
  const { widths, align } = table;
  const mean =
    widths === undefined || widths.length === 0
      ? undefined
      : Math.max(1, Math.round(widths.reduce((sum, each) => sum + each, 0) / widths.length));
  return {
    ...table,
    header: insert(table.header, plainCell([{ type: 'text', text: header, marks: [] }])),
    rows: table.rows.map((row) => insert(row, plainCell([]))),
    ...(widths !== undefined && mean !== undefined ? { widths: insert(widths, mean) } : {}),
    ...(align !== undefined ? { align: insert(align, 'default') } : {}),
  };
}

/**
 * How many other tables, forms, sections and files of data have the type of the table `table` of
 * the document at `own`: those of the document as it is now, and those of the rest of the project
 * as it was loaded. A reference to the type from another type is no use that a new property
 * changes.
 */
export function otherUsesOfType(
  loaded: LoadedProject,
  name: string,
  own: { readonly path: string; readonly document: Document; readonly table: string },
): number {
  const elsewhere = recordTypeUses(loaded, name).filter(
    (use) =>
      use.path !== own.path &&
      (use.what === 'table' || use.what === 'form' || use.what === 'sections'),
  ).length;
  // A data file of the type; an entry of the table itself, as ADR 0145 wrote one, is no other use.
  const files = (loaded.settings?.data ?? []).filter(
    (entry) => entry.type === name && entry.source !== `${own.path}#${own.table}`,
  ).length;
  const here = own.document.blocks.filter(
    (block) =>
      block.type === 'table' &&
      block.id !== own.table &&
      (block.recordType === name || block.form === name),
  ).length;
  return elsewhere + files + here;
}
