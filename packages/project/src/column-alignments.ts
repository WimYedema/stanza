/**
 * The alignment of the columns of tables as the build draws them (ADR 0154): what `align` says,
 * and right for a column of a number field of a typed table where it says nothing. With it the cell
 * style of each value of a choice that has one (ADR 0181), also in a form,
 * and what is drawn after a number (ADR 0188).
 */
import {
  columnAlignments,
  withDrawnNumbers,
  type ValueFormats,
  withValueStyles,
  type Block,
  type Document,
  type ListItemBlock,
  type RecordType,
} from '@stanza/core';

/** The document with the alignment of each typed table's columns, and its cells, as drawn. */
export function withColumnAlignments(
  document: Document,
  types: readonly RecordType[],
  formats?: Pick<ValueFormats, 'unit'>,
): Document {
  const byName = new Map(types.map((type) => [type.name, type]));
  const aligned = <T extends Block | ListItemBlock>(block: T): T => {
    if (block.type === 'list') {
      return {
        ...block,
        items: block.items.map((item) => ({ ...item, blocks: item.blocks.map(aligned) })),
      };
    }
    if (block.type !== 'table') return block;
    const type = byName.get(block.recordType ?? block.form ?? '');
    if (type === undefined) return block;
    const table = withDrawnNumbers(withValueStyles(block, type), type, formats?.unit);
    if (block.recordType === undefined) return { ...block, ...table };
    const align = columnAlignments(block, type);
    return align.every((each) => each === 'default')
      ? { ...block, ...table }
      : { ...block, ...table, align };
  };
  return { ...document, blocks: document.blocks.map(aligned) };
}
