import { MERMAID_LANGUAGE } from './diagram.js';
import type {
  Block,
  CellBlock,
  Document,
  Inline,
  ListItemBlock,
  Mark,
  Table,
  TableCell,
} from './document.js';
import { commentText, commentsIn, placeComments, withoutComments } from './author-comments.js';
import { isScriptMark } from './document.js';
import { MARK_TYPES } from './vocabulary.js';

const MARK_ORDER = Object.fromEntries(MARK_TYPES.map((type, index) => [type, index])) as Record<
  Mark['type'],
  number
>;

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

function markKey(mark: Mark): string {
  switch (mark.type) {
    case 'link':
      return `link:${mark.href}`;
    case 'style':
      return `style:${mark.name}`;
    default:
      return mark.type;
  }
}

function normalizeMarks(marks: readonly Mark[]): readonly Mark[] {
  const unique = new Map<string, Mark>();
  let script = false;
  for (const mark of marks) {
    // Text is at most one of subscript and superscript: the first one holds (ADR 0213).
    if (isScriptMark(mark.type)) {
      if (script) continue;
      script = true;
    }
    unique.set(markKey(mark), mark);
  }
  return [...unique.values()].sort(
    (a, b) => MARK_ORDER[a.type] - MARK_ORDER[b.type] || compareStrings(markKey(a), markKey(b)),
  );
}

function sameMarks(a: readonly Mark[], b: readonly Mark[]): boolean {
  return a.length === b.length && a.every((mark, i) => markKey(mark) === markKey(b[i] as Mark));
}

/** How many leading marks two neighbouring runs share. The code mark is never shared. */
function sharedPrefix(marks: readonly Mark[], other: readonly Mark[] | undefined): number {
  if (other === undefined) return 0;
  let count = 0;
  while (count < marks.length && count < other.length) {
    const left = marks[count];
    const right = other[count];
    if (left === undefined || right === undefined) break;
    if (left.type === 'code' || markKey(left) !== markKey(right)) break;
    count += 1;
  }
  return count;
}

/** A reference is never merged with the text around it (ADR 0102). */
function mergeRuns(runs: readonly Inline[]): Inline[] {
  const result: Inline[] = [];
  for (const run of runs) {
    if (run.type !== 'text') {
      result.push(run);
      continue;
    }
    if (run.text === '') continue;
    const last = result[result.length - 1];
    if (last?.type === 'text' && sameMarks(last.marks, run.marks)) {
      result[result.length - 1] = { ...last, text: last.text + run.text };
    } else {
      result.push(run);
    }
  }
  return result;
}

/**
 * Whitespace at the start or end of a span of marks moves out to the marks that continue around
 * it. Whitespace inside a span stays, even when the span is made of several runs. Returns
 * undefined when nothing needed to move.
 */
function moveEdgeWhitespace(runs: readonly Inline[]): Inline[] | undefined {
  let changed = false;
  const result: Inline[] = [];
  for (const [index, run] of runs.entries()) {
    if (run.type !== 'text') {
      result.push(run);
      continue;
    }
    const before = sharedPrefix(run.marks, runs[index - 1]?.marks);
    const after = sharedPrefix(run.marks, runs[index + 1]?.marks);
    const leading = run.marks.length > before ? (/^\s+/u.exec(run.text)?.[0] ?? '') : '';
    const rest = run.text.slice(leading.length);
    const trailing = run.marks.length > after ? (/\s+$/u.exec(rest)?.[0] ?? '') : '';
    if (leading === '' && trailing === '') {
      result.push(run);
      continue;
    }
    changed = true;
    result.push(
      { type: 'text', text: leading, marks: run.marks.slice(0, before) },
      { ...run, text: rest.slice(0, rest.length - trailing.length) },
      { type: 'text', text: trailing, marks: run.marks.slice(0, after) },
    );
  }
  return changed ? result : undefined;
}

/**
 * Brings inline content to the one form Markdown can express: line breaks become spaces, no empty
 * runs, marks ordered and unique, no whitespace at the edges of a span of marks or of the block,
 * and adjacent runs with equal marks merged.
 */
export function normalizeInlines(inlines: readonly Inline[]): readonly Inline[] {
  let runs: Inline[] = inlines.map((inline) =>
    inline.type === 'text'
      ? {
          ...inline,
          text: inline.text.replace(/\r\n|\r|\n/g, ' '),
          marks: normalizeMarks(inline.marks),
        }
      : { ...inline, marks: normalizeMarks(inline.marks) },
  );
  for (;;) {
    runs = mergeRuns(runs);
    const moved = moveEdgeWhitespace(runs);
    if (moved === undefined) break;
    runs = moved;
  }
  trimBlockEdges(runs);
  return runs;
}

/** Marked runs never start or end a block with whitespace, so only plain runs need trimming. */
function trimBlockEdges(runs: Inline[]): void {
  const first = runs[0];
  if (first?.type === 'text' && first.marks.length === 0) {
    const text = first.text.trimStart();
    if (text === '') runs.shift();
    else runs[0] = { ...first, text };
  }
  const last = runs[runs.length - 1];
  if (last?.type === 'text' && last.marks.length === 0) {
    const text = last.text.trimEnd();
    if (text === '') runs.pop();
    else runs[runs.length - 1] = { ...last, text };
  }
}

function normalizeCellBlock(block: CellBlock): CellBlock {
  if (block.type === 'paragraph') return { ...block, content: normalizeInlines(block.content) };
  return {
    ...block,
    items: block.items.map((item) => ({ blocks: normalizeListItemBlocks(item.blocks) })),
  };
}

function normalizeCell(cell: TableCell): TableCell {
  return {
    blocks: cell.blocks.map(normalizeCellBlock).filter((block) => !isEmptyParagraph(block)),
  };
}

/** A caption without text is no caption. */
function withCaption<T extends { readonly caption?: readonly Inline[] }>(block: T): T {
  if (block.caption === undefined) return block;
  const caption = normalizeInlines(block.caption);
  if (caption.length > 0) return { ...block, caption };
  return Object.fromEntries(Object.entries(block).filter(([key]) => key !== 'caption')) as T;
}

function normalizeTable(table: Table): Table {
  return withCaption({
    ...table,
    header: table.header.map(normalizeCell),
    rows: table.rows.map((row) => row.map(normalizeCell)),
  });
}

function isEmptyParagraph(block: Block): boolean {
  return block.type === 'paragraph' && block.content.length === 0;
}

function normalizeListItemBlocks(blocks: readonly ListItemBlock[]): ListItemBlock[] {
  return blocks.map(normalizeListItemBlock).filter((block) => !isEmptyParagraph(block));
}

function normalizeListItemBlock(block: ListItemBlock): ListItemBlock {
  switch (block.type) {
    case 'paragraph':
      return { ...block, content: normalizeInlines(block.content) };
    case 'list':
      return {
        ...block,
        items: block.items.map((item) => ({ blocks: normalizeListItemBlocks(item.blocks) })),
      };
    case 'table':
      return normalizeTable(block);
    case 'code':
    case 'break':
      return block;
    case 'stanza':
      return withCaption(block);
  }
}

function normalizeBlock(block: Block): Block {
  if (block.type === 'figure') return withCaption(block);
  // A top-level `mermaid` fence is a diagram in the file (ADR 0104), so it is one in the model.
  if (block.type === 'code' && block.language === MERMAID_LANGUAGE) {
    return {
      type: 'figure',
      ...(block.id !== undefined ? { id: block.id } : {}),
      mermaid: block.text,
      alt: '',
      ...(block.comments !== undefined ? { comments: block.comments } : {}),
    };
  }
  if (block.type === 'note') {
    return {
      ...block,
      blocks: block.blocks.map(normalizeCellBlock).filter((each) => !isEmptyParagraph(each)),
    };
  }
  return block.type === 'heading'
    ? { ...block, content: normalizeInlines(block.content) }
    : normalizeListItemBlock(block);
}

/**
 * Normalizes the inline content of every block and drops paragraphs left empty, which Markdown
 * cannot express. Author comments go where the file has them (ADR 0192). Metadata is left as it is.
 */
export function normalizeDocument(document: Document): Document {
  const placed = placeComments(
    { ...document, blocks: document.blocks.map(normalizeCommented) },
    isEmptyParagraph,
  );
  return {
    ...placed,
    ...(placed.comments !== undefined ? { comments: placed.comments.map(commentText) } : {}),
    ...(placed.endComments !== undefined
      ? { endComments: placed.endComments.map(commentText) }
      : {}),
  };
}

/** A block in normal form, with the author comments of what is inside it, such as an item's. */
function normalizeCommented(block: Block): Block {
  const comments = commentsIn(block).map(commentText);
  if (comments.length === 0) return normalizeBlock(block);
  return { ...withoutNestedComments(normalizeBlock(withoutComments(block))), comments };
}

/** A block in normal form without author comments on the blocks inside it. */
function withoutNestedComments(block: Block): Block {
  const bare = <T extends ListItemBlock>(each: T): T =>
    withoutNestedComments(withoutComments(each)) as T;
  const cell = ({ blocks }: TableCell): TableCell => ({ blocks: blocks.map(bare) });
  switch (block.type) {
    case 'list':
      return { ...block, items: block.items.map(({ blocks }) => ({ blocks: blocks.map(bare) })) };
    case 'note':
      return { ...block, blocks: block.blocks.map(bare) };
    case 'table':
      return { ...block, header: block.header.map(cell), rows: block.rows.map((r) => r.map(cell)) };
    default:
      return block;
  }
}

/**
 * The breaks that `stanza format` keeps (ADR 0117): one of two in a row, and none at the start or
 * end of the blocks, or next to a heading. The editor does not tidy while a person types, since a
 * break at the end is where the next part starts; the checks report what this removes.
 */
export function tidyBreaks(document: Document): Document {
  const kept = new Set(keptBreaks(document.blocks));
  const placed = placeComments(document, (_block, index) => !kept.has(index));
  return { ...placed, blocks: placed.blocks.map(tidyNestedBreaks) };
}

function tidyBlockBreaks<T extends Block>(blocks: readonly T[]): T[] {
  const kept = new Set(keptBreaks(blocks));
  return blocks.filter((_block, index) => kept.has(index)).map(tidyNestedBreaks);
}

/** The places of the blocks that stay: those of the breaks that separate nothing are left out. */
function keptBreaks(blocks: readonly Block[]): number[] {
  const kept: number[] = [];
  blocks.forEach((block, index) => {
    const last = kept[kept.length - 1];
    const previous = last === undefined ? undefined : blocks[last];
    if (block.type === 'break' && (previous === undefined || previous.type === 'break')) return;
    if (block.type === 'heading' && previous?.type === 'break') kept.pop();
    if (block.type === 'break' && previous?.type === 'heading') return;
    kept.push(index);
  });
  const last = kept[kept.length - 1];
  if (last !== undefined && blocks[last]?.type === 'break') kept.pop();
  return kept;
}

function tidyNestedBreaks<T extends Block>(block: T): T {
  if (block.type !== 'list') return block;
  return {
    ...block,
    items: block.items.map((item) => ({ blocks: tidyBlockBreaks(item.blocks) })),
  };
}
