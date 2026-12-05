import {
  KEY_FIELD_NAME,
  nextInSequence,
  parseSequence,
  plainCell,
  recordField,
  type Block,
  type Diagnostic,
  type Document,
  type ListItemBlock,
  type RecordType,
  type Table,
  type TableCell,
} from '@stanza/core';
import { completeForm } from './forms.js';
import { cellText, matchColumns } from './records.js';

/**
 * What `stanza format` writes into a table of a record type (ADR 0108): the labels of the fields
 * in its header, and, with `--assign-ids`, a key of Stanza's own for each row of a type without a
 * key field and the next number of a sequence for a row without one.
 */

const textCell = (text: string): TableCell =>
  plainCell(text === '' ? [] : [{ type: 'text', text, marks: [] }]);

/** The headers that are not the label of their field, which `format` can write (ADR 0108). */
export function headerMismatches(table: Table, type: RecordType): readonly Diagnostic[] {
  const columns = matchColumns(table.header.map(cellText), type);
  return columns.flatMap((column, index): Diagnostic[] => {
    if (column.kind !== 'field') return [];
    const header = cellText(table.header[index] ?? { blocks: [] });
    if (header === column.field.label) return [];
    return [
      {
        severity: 'warning',
        code: 'header-mismatch',
        message: `The header "${header}" is not the label "${column.field.label}" of the field ${column.field.name}; stanza format writes the label.`,
        ...(table.id !== undefined ? { nodeId: table.id } : {}),
      },
    ];
  });
}

export interface CompleteTableOptions {
  /** A random key, as for an ID. Without it, no key or number is written. */
  readonly generateKey?: () => string;
}

export interface CompletedTable {
  readonly table: Table;
  /** Keys and numbers written into rows. */
  readonly keys: number;
}

/** A column put in front, its width the smallest of the others so the rest keep their share. */
function withColumnInFront(table: Table, header: string, values: readonly string[]): Table {
  return {
    ...table,
    header: [textCell(header), ...table.header],
    rows: table.rows.map((row, index) => [textCell(values[index] ?? ''), ...row]),
    ...(table.widths !== undefined ? { widths: [Math.min(...table.widths), ...table.widths] } : {}),
  };
}

/**
 * The keys of records in order, the missing ones filled (ADR 0108): the next number of the key
 * field's sequence, or a random key of Stanza's own when the type has no key field. A key field
 * without a sequence is the person's to fill in, so nothing is filled then.
 */
export function fillKeys(
  current: readonly string[],
  type: RecordType,
  generate: () => string,
): { readonly filled: readonly string[]; readonly keys: number } {
  const keyField = type.key === undefined ? undefined : recordField(type, type.key);
  const sequence = keyField?.sequence === undefined ? undefined : parseSequence(keyField.sequence);
  if (keyField !== undefined && sequence === undefined) return { filled: current, keys: 0 };
  const taken = new Set(current.filter((key) => key !== ''));
  let keys = 0;
  const next = (): string => {
    let key = sequence === undefined ? generate() : nextInSequence(sequence, taken);
    // A random key that is already taken is not used, as for an ID.
    for (let tries = 0; taken.has(key) && tries < 100; tries += 1) key = generate();
    taken.add(key);
    keys += 1;
    return key;
  };
  return { filled: current.map((key) => (key === '' ? next() : key)), keys };
}

/** Writes the labels into the header and, with a generator, the keys and numbers of the rows. */
export function completeRecordTable(
  table: Table,
  type: RecordType,
  options: CompleteTableOptions,
): CompletedTable {
  const columns = matchColumns(table.header.map(cellText), type);
  let result: Table = {
    ...table,
    header: table.header.map((cell, index) => {
      const column = columns[index];
      return column?.kind === 'field' && cellText(cell) !== column.field.label
        ? textCell(column.field.label)
        : cell;
    }),
  };
  const generate = options.generateKey;
  if (generate === undefined) return { table: result, keys: 0 };

  const keyField = type.key === undefined ? undefined : recordField(type, type.key);
  const keyIndex = columns.findIndex((column) =>
    keyField === undefined
      ? column.kind === 'key'
      : column.kind === 'field' && column.field.name === keyField.name,
  );
  const current = result.rows.map((row) =>
    keyIndex === -1 ? '' : cellText(row[keyIndex] ?? { blocks: [] }),
  );
  const { filled, keys } = fillKeys(current, type, generate);
  if (keys === 0) return { table: result, keys: 0 };

  if (keyIndex === -1) {
    result = withColumnInFront(result, keyField?.label ?? KEY_FIELD_NAME, filled);
  } else {
    result = {
      ...result,
      rows: result.rows.map((row, index) =>
        row.map((cell, column) =>
          column === keyIndex && current[index] === '' ? textCell(filled[index] ?? '') : cell,
        ),
      ),
    };
  }
  return { table: result, keys };
}

function completeBlocks<T extends Block | ListItemBlock>(
  blocks: readonly T[],
  types: ReadonlyMap<string, RecordType>,
  options: CompleteTableOptions,
  count: { keys: number },
): T[] {
  return blocks.map((block): T => {
    // A form gets its rows in the order of its type, with their labels (ADR 0113).
    if (block.type === 'table' && block.form !== undefined) {
      const type = types.get(block.form);
      return type === undefined ? block : (completeForm(block, type) as T);
    }
    if (block.type === 'table' && block.recordType !== undefined) {
      const type = types.get(block.recordType);
      if (type === undefined) return block;
      const completed = completeRecordTable(block, type, options);
      count.keys += completed.keys;
      return completed.table as T;
    }
    if (block.type === 'list') {
      return {
        ...block,
        items: block.items.map((item) => ({
          ...item,
          blocks: completeBlocks(item.blocks, types, options, count),
        })),
      };
    }
    return block;
  });
}

/** Completes every table of a record type in a document; tables of unknown types are left. */
export function completeRecordTables(
  document: Document,
  types: readonly RecordType[],
  options: CompleteTableOptions,
): { readonly document: Document; readonly keys: number } {
  const count = { keys: 0 };
  const byName = new Map(types.map((type) => [type.name, type]));
  const blocks = completeBlocks(document.blocks, byName, options, count);
  return { document: { ...document, blocks }, keys: count.keys };
}
