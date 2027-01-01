import {
  inlineText,
  type Block,
  type Document,
  type Inline,
  type LinkMark,
  type PropertyReference,
  type ListItemBlock,
  type TableCell,
} from './document.js';
import { isNodeId, type NodeId } from './ids.js';
import { parseReferenceLink } from './reference-links.js';

/** A block that has an ID, so that a reference can point at it (ADR 0068). */
export interface ReferenceTarget {
  readonly id: NodeId;
  readonly kind: (Block | ListItemBlock)['type'];
  /** The path of the block, such as `blocks[2].items[0].blocks[1]`. */
  readonly path: string;
}

/** A link with an immutable block ID fragment, optionally qualified by a Stanza filename. */
export interface Reference {
  /** What follows the `#`. It is not checked here: a broken reference is one that does not resolve. */
  readonly target: string;
  /** The text of the link, as written. */
  readonly text: string;
  /** The path of the content that holds it, such as `blocks[2].content`. */
  readonly path: string;
  /** The ID of the block that holds the reference, when it has one. */
  readonly blockId?: NodeId;
  /** True for a reference whose text Stanza computes, "Figure 3" (ADR 0102). */
  readonly computed?: true;
  /** True for a reference that shows a property of its target (ADR 0178). */
  readonly property?: true;
}

export interface ReferenceIndex {
  /** The first block with each ID; a second one is a `duplicate-id` of the validation. */
  readonly targets: ReadonlyMap<NodeId, ReferenceTarget>;
  /** In document order. */
  readonly references: readonly Reference[];
  /** The references that show a property (ADR 0178), also of the document itself, in order. */
  readonly properties: readonly PlacedProperty[];
}

/** A reference that shows a property, with the path of the content that holds it. */
export interface PlacedProperty {
  readonly reference: PropertyReference;
  readonly path: string;
  readonly blockId?: NodeId;
}

const linkOf = (inline: Inline | undefined): LinkMark | undefined =>
  inline?.marks.find((mark): mark is LinkMark => mark.type === 'link');

/** Reads the targets and the references of a document. It is derived each time, never stored. */
export function indexReferences(document: Document): ReferenceIndex {
  const targets = new Map<NodeId, ReferenceTarget>();
  const references: Reference[] = [];
  const properties: PlacedProperty[] = [];

  const collect = (content: readonly Inline[], path: string, blockId: NodeId | undefined): void => {
    let index = 0;
    while (index < content.length) {
      const inline = content[index];
      if (inline?.type === 'number') {
        references.push({
          target: inline.target,
          text: inline.label,
          path,
          ...(blockId !== undefined ? { blockId } : {}),
          computed: true,
        });
        index += 1;
        continue;
      }
      if (inline?.type === 'property') {
        properties.push({
          reference: inline,
          path,
          ...(blockId !== undefined ? { blockId } : {}),
        });
        // A value of the document's own metadata points at nothing.
        if (inline.target !== undefined) {
          references.push({
            target: inline.target,
            text: inline.label,
            path,
            ...(blockId !== undefined ? { blockId } : {}),
            property: true,
          });
        }
        index += 1;
        continue;
      }
      const link = linkOf(inline);
      const target = link === undefined ? undefined : parseReferenceLink(link.href)?.target;
      if (target === undefined) {
        index += 1;
        continue;
      }
      // Runs that share a destination are one reference, as they are one link in the export.
      let end = index + 1;
      while (linkOf(content[end])?.href === link?.href) end += 1;
      references.push({
        target,
        text: content.slice(index, end).map(inlineText).join(''),
        path,
        ...(blockId !== undefined ? { blockId } : {}),
      });
      index = end;
    }
  };

  const visit = (block: Block | ListItemBlock, path: string): void => {
    if (block.id !== undefined && !targets.has(block.id)) {
      targets.set(block.id, { id: block.id, kind: block.type, path });
    }
    switch (block.type) {
      case 'heading':
      case 'paragraph':
        collect(block.content, `${path}.content`, block.id);
        break;
      case 'list':
        block.items.forEach((item, itemIndex) => {
          item.blocks.forEach((child, index) => {
            visit(child, `${path}.items[${String(itemIndex)}].blocks[${String(index)}]`);
          });
        });
        break;
      case 'table': {
        const visitCell = (cell: TableCell, cellPath: string): void => {
          cell.blocks.forEach((child, index) => {
            visit(child, `${cellPath}.blocks[${String(index)}]`);
          });
        };
        block.header.forEach((cell, index) => {
          visitCell(cell, `${path}.header[${String(index)}]`);
        });
        block.rows.forEach((row, rowIndex) => {
          row.forEach((cell, index) => {
            visitCell(cell, `${path}.rows[${String(rowIndex)}][${String(index)}]`);
          });
        });
        if (block.caption !== undefined) collect(block.caption, `${path}.caption`, block.id);
        break;
      }
      case 'figure':
        if (block.caption !== undefined) collect(block.caption, `${path}.caption`, block.id);
        break;
      case 'note':
        block.blocks.forEach((child, index) => {
          visit(child, `${path}.blocks[${String(index)}]`);
        });
        break;
      case 'code':
      case 'stanza':
        break;
    }
  };

  document.blocks.forEach((block, index) => {
    visit(block, `blocks[${String(index)}]`);
  });
  return { targets, references, properties };
}

/** A row of a table of a record type, as a reference names it (ADR 0121). */
export interface RowTarget {
  readonly table: NodeId;
  readonly key: string;
}

/** The target of a reference to a row: the ID of its table, `/`, and its key as in a URL fragment. */
export const rowTarget = (table: string, key: string): string =>
  `${table}/${encodeURIComponent(key)}`;

/** The table and the key of a reference to a row, or undefined when the target is not one. */
export function parseRowTarget(target: string): RowTarget | undefined {
  const slash = target.indexOf('/');
  if (slash < 0) return undefined;
  const table = target.slice(0, slash);
  if (!isNodeId(table)) return undefined;
  try {
    const key = decodeURIComponent(target.slice(slash + 1));
    return key === '' ? undefined : { table, key };
  } catch (error) {
    if (error instanceof URIError) return undefined;
    throw error;
  }
}

/**
 * The block that a reference points at, or undefined when there is none. A reference to a row
 * resolves to its table, when that is a table; whether the table has the row is a check of the
 * project, which knows the keys of its rows (ADR 0121).
 */
export function resolveReference(
  index: ReferenceIndex,
  target: string,
): ReferenceTarget | undefined {
  const row = parseRowTarget(target);
  const id = row?.table ?? target;
  const found = isNodeId(id) ? index.targets.get(id) : undefined;
  return row !== undefined && found?.kind !== 'table' ? undefined : found;
}

/** The references that point at a block, in document order. */
export const findIncoming = (index: ReferenceIndex, id: NodeId): readonly Reference[] =>
  index.references.filter((reference) => reference.target === id);

/** The references that do not resolve: not the ID of a block, or the ID of a block that is not there. */
export const findBroken = (index: ReferenceIndex): readonly Reference[] =>
  index.references.filter((reference) => resolveReference(index, reference.target) === undefined);
