import type { Block, CellBlock, Document, Inline, ListItemBlock } from './document.js';

/** Every inline content of a block and the blocks in it, captions included, in document order. */
function* blockInlines(block: Block | ListItemBlock | CellBlock): Generator<readonly Inline[]> {
  switch (block.type) {
    case 'heading':
    case 'paragraph':
      yield block.content;
      return;
    case 'list':
      for (const item of block.items) for (const child of item.blocks) yield* blockInlines(child);
      return;
    case 'table':
      for (const row of [block.header, ...block.rows]) {
        for (const cell of row) for (const child of cell.blocks) yield* blockInlines(child);
      }
      if (block.caption !== undefined) yield block.caption;
      return;
    case 'figure':
      if (block.caption !== undefined) yield block.caption;
      return;
    case 'note':
      for (const child of block.blocks) yield* blockInlines(child);
      return;
    case 'code':
    case 'stanza':
      return;
  }
}

/** Every inline content of a document, in document order. */
export function* documentInlines(document: Document): Generator<readonly Inline[]> {
  for (const block of document.blocks) yield* blockInlines(block);
}

/** Whether a document holds a reference that shows a property (ADR 0178). */
export function hasPropertyReference(document: Document): boolean {
  for (const content of documentInlines(document)) {
    if (content.some((inline) => inline.type === 'property')) return true;
  }
  return false;
}

/** Whether a document holds a reference whose text Stanza computes (ADR 0102). */
export function hasNumberReference(document: Document): boolean {
  for (const content of documentInlines(document)) {
    if (content.some((inline) => inline.type === 'number')) return true;
  }
  return false;
}
