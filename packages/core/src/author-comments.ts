import type { Block, CellBlock, Document, ListItemBlock, TableCell } from './document.js';

/**
 * Author comments (ADR 0192): plain text for the next author, above a block of the file and in no
 * output. Here is where they belong in a document, and how their text is written.
 */

/**
 * The text of an author comment as a file can hold it: without space around it, and without `-->`,
 * which would end the comment, or `keimeno:` at its start, which would make it an annotation.
 */
export function commentText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+$/gm, '')
    .trim()
    .replace(/--(?=>)/g, '-- ')
    .replace(/^keimeno:/, 'keimeno :');
}

type Commented = Pick<Document, 'comments' | 'blocks' | 'endComments'>;

/** Whether a document has an author comment. */
export const hasComments = (document: Commented): boolean =>
  (document.comments ?? []).length > 0 ||
  (document.endComments ?? []).length > 0 ||
  document.blocks.some((block) => (block.comments ?? []).length > 0);

/** A block as it is without its own author comments. */
export function withoutComments<T extends Block>(block: T): T {
  if (block.comments === undefined) return block;
  return Object.fromEntries(Object.entries(block).filter(([key]) => key !== 'comments')) as T;
}

/** A document without its author comments, as every output has it. */
export const documentWithoutComments = ({ meta, blocks }: Document): Document => ({
  meta,
  blocks: blocks.map(withoutComments),
});

/** A block with these author comments before the ones it has. */
export function withComments<T extends Block>(block: T, comments: readonly string[]): T {
  return comments.length === 0
    ? block
    : { ...block, comments: [...comments, ...(block.comments ?? [])] };
}

/** The author comments of a block and of the blocks inside it, in the order of the text. */
export function commentsIn(block: Block): readonly string[] {
  const inside = (blocks: readonly (ListItemBlock | CellBlock)[]): string[] =>
    blocks.flatMap((each) => [...commentsIn(each)]);
  const cells = (row: readonly TableCell[]): string[] => row.flatMap((cell) => inside(cell.blocks));
  const nested =
    block.type === 'list'
      ? block.items.flatMap((item) => inside(item.blocks))
      : block.type === 'note'
        ? inside(block.blocks)
        : block.type === 'table'
          ? [block.header, ...block.rows].flatMap(cells)
          : [];
  return [...(block.comments ?? []), ...nested];
}

/**
 * The blocks with their author comments where the file has them: those of a block that `dropped`
 * leaves out go to the block after it, or to the end, and those of the first block are about the
 * document.
 */
export function placeComments(
  document: Document,
  dropped: (block: Block, index: number) => boolean,
): Document {
  const blocks: Block[] = [];
  const first = [...(document.comments ?? [])];
  let carried: readonly string[] = [];
  document.blocks.forEach((block, index) => {
    if (dropped(block, index)) {
      carried = [...carried, ...(block.comments ?? [])];
      return;
    }
    const comments = [...carried, ...(block.comments ?? [])];
    carried = [];
    if (blocks.length > 0) blocks.push(withComments(withoutComments(block), comments));
    else {
      first.push(...comments);
      blocks.push(withoutComments(block));
    }
  });
  const last = [...carried, ...(document.endComments ?? [])];
  const comments = blocks.length === 0 ? [...first, ...last] : first;
  return {
    meta: document.meta,
    ...(comments.length > 0 ? { comments } : {}),
    blocks,
    ...(blocks.length > 0 && last.length > 0 ? { endComments: last } : {}),
  };
}
