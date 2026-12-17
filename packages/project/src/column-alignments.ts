/**
 * The alignment of the columns of tables as the build draws them (ADR 0154): what `align` says,
 * and right for a column of a number field of a typed table where it says nothing.
 */
import {
  columnAlignments,
  type Block,
  type Document,
  type ListItemBlock,
  type RecordType,
} from '@stanza/core';

/** The document with the alignment of each typed table's columns as they are drawn. */
export function withColumnAlignments(document: Document, types: readonly RecordType[]): Document {
  const byName = new Map(types.map((type) => [type.name, type]));
  const aligned = <T extends Block | ListItemBlock>(block: T): T => {
    if (block.type === 'list') {
      return {
        ...block,
        items: block.items.map((item) => ({ ...item, blocks: item.blocks.map(aligned) })),
      };
    }
    if (block.type !== 'table' || block.recordType === undefined) return block;
    const type = byName.get(block.recordType);
    if (type === undefined) return block;
    const align = columnAlignments(block, type);
    return align.every((each) => each === 'default') ? block : { ...block, align };
  };
  return { ...document, blocks: document.blocks.map(aligned) };
}
