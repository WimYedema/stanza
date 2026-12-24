import type { Block, CellBlock, Document, Inline, ListItemBlock, Mark } from './document.js';
import { isNodeId } from './ids.js';
import { normalizeInlines } from './normalize.js';
import { parseReferenceLink } from './reference-links.js';
import { indexReferences, parseRowTarget, rowTarget } from './references.js';

/**
 * The references of a document pointed at other targets, for a target that moved: a row that became
 * a heading, or a heading that became a row (ADR 0179). The words of a reference stay.
 */
export interface Retargeting {
  /**
   * The new target of each old one, as a reference writes them: a block ID, or `<table>/<key>`. One
   * that keeps its ID while it becomes another kind of block is there too, for the references that
   * show its number.
   */
  readonly targets: ReadonlyMap<string, string>;
  /** The field that holds the title of the new targets, when their type has no field `title`. */
  readonly title?: string;
}

export interface Retargeted {
  readonly document: Document;
  /** How many references changed. */
  readonly count: number;
}

/** A target as `rowTarget` writes it, however its key is encoded. */
function written(target: string): string {
  const row = parseRowTarget(target);
  return row === undefined ? target : rowTarget(row.table, row.key);
}

/** The document with its references to moved targets changed; the same one when it has none. */
export function retargetReferences(document: Document, moved: Retargeting): Retargeted {
  const to = (target: string): string | undefined => moved.targets.get(written(target));
  const count = indexReferences(document).references.filter(
    // One that keeps its ID still loses its number, if it had one.
    ({ target, computed }) =>
      to(target) !== undefined && (computed === true || to(target) !== written(target)),
  ).length;
  if (count === 0) return { document, count };

  const marks = (all: readonly Mark[]): Mark[] =>
    all.map((mark) => {
      if (mark.type !== 'link') return mark;
      const link = parseReferenceLink(mark.href);
      const target = link?.target === undefined ? undefined : to(link.target);
      return target === undefined ? mark : { ...mark, href: `${link?.file ?? ''}#${target}` };
    });
  const inline = (run: Inline): Inline => {
    if (run.type === 'text') return { ...run, marks: marks(run.marks) };
    const target = run.target === undefined ? undefined : to(run.target);
    if (target === undefined) return run;
    if (run.type === 'number') {
      // The new target has no number, so the reference is a link with its words.
      return {
        type: 'text',
        text: run.label,
        marks: [...run.marks, { type: 'link', href: `#${target}` }],
      };
    }
    const property =
      run.property === 'title' && moved.title !== undefined && !isNodeId(target)
        ? (`field:${moved.title}` as const)
        : run.property;
    return { ...run, property, target };
  };
  const inlines = (content: readonly Inline[]): readonly Inline[] =>
    normalizeInlines(content.map(inline));
  const visit = <B extends Block | ListItemBlock | CellBlock>(block: B): B => {
    switch (block.type) {
      case 'heading':
      case 'paragraph':
        return { ...block, content: inlines(block.content) };
      case 'list':
        return {
          ...block,
          items: block.items.map((item) => ({ ...item, blocks: item.blocks.map(visit) })),
        };
      case 'table': {
        const row = (cells: typeof block.header) =>
          cells.map((cell) => ({ ...cell, blocks: cell.blocks.map(visit) }));
        return {
          ...block,
          header: row(block.header),
          rows: block.rows.map(row),
          ...(block.caption !== undefined ? { caption: inlines(block.caption) } : {}),
        };
      }
      case 'figure':
        return block.caption === undefined ? block : { ...block, caption: inlines(block.caption) };
      case 'note':
        return { ...block, blocks: block.blocks.map(visit) };
      default:
        return block;
    }
  };
  return { document: { ...document, blocks: document.blocks.map(visit) }, count };
}
