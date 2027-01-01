import {
  BODY_STYLE,
  CAPTION_STYLE,
  LIST_STYLES,
  RECORD_HEADING_STYLE,
  RESERVED_TABLE_STYLE,
  VARIANT_MARKS,
  defaultHeadingStyle,
  isStyleName,
  hasLeadIn,
  markAllowed,
  resolveTableStyle,
  type StyleName,
  type Stylesheet,
  type VariantMark,
} from '@stanza/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { isRecordHeading, type EditorRecords } from './records-source.js';
import { cellPlace, tableDepth } from './selection.js';
import { CAPTION_NODE, RECORD_FIELD_NODE } from './schema.js';

/**
 * Which style a block of text has, and so which marks it may carry (ADR 0006, ADR 0023). The
 * answer depends on the context of the block: a list item takes the style of its list, and a table
 * cell the cell style of its table.
 */

/** The style a node names itself, if it is a declared kind of name. */
export const styleOf = (node: EditorNode): StyleName | undefined => {
  const value: unknown = node.attrs['style'];
  return typeof value === 'string' && isStyleName(value) ? value : undefined;
};

/** The style of the list a list item is in: its own, or the default of its kind. */
export const listStyleOf = (list: EditorNode): StyleName =>
  styleOf(list) ?? LIST_STYLES[list.type.name === 'bulletList' ? 'bulleted' : 'numbered'];

/**
 * The style that decides which marks a block of text may carry, or undefined for a block that
 * takes no marks. `own` stands in for the style of the node itself, to ask what a change would do.
 * A record's heading without a style of its own has `record-heading` (ADR 0126, B-362).
 */
export function textStyle(
  doc: EditorNode,
  pos: number,
  node: EditorNode,
  stylesheet: Stylesheet,
  records?: EditorRecords,
  own: StyleName | undefined = styleOf(node),
): StyleName | undefined {
  const $pos = doc.resolve(pos);
  switch (node.type.name) {
    case 'heading':
      if (own !== undefined) return own;
      return isRecordHeading(doc, pos, node, records)
        ? RECORD_HEADING_STYLE
        : defaultHeadingStyle(Number(node.attrs['level']));
    case CAPTION_NODE.above:
    case CAPTION_NODE.below:
      return CAPTION_STYLE;
    // A line of the fields of a record is drawn as a cell of a key-value table (ADR 0118).
    case RECORD_FIELD_NODE:
      return resolveTableStyle(stylesheet, RESERVED_TABLE_STYLE)?.cellStyle ?? BODY_STYLE;
    case 'paragraph': {
      const parent = $pos.parent.type.name;
      if (parent === 'listItem') return own ?? listStyleOf($pos.node($pos.depth - 1));
      if (cellPlace($pos) === 'cell') {
        // A paragraph of a cell has no style of its own: it takes the cell style of its table.
        const table = $pos.node(tableDepth($pos));
        const name = styleOf(table) ?? RESERVED_TABLE_STYLE;
        return resolveTableStyle(stylesheet, name)?.cellStyle ?? BODY_STYLE;
      }
      return own ?? BODY_STYLE;
    }
    default:
      return undefined;
  }
}

/** The marks of a block that a style can allow or refuse. Character styles are always allowed. */
export function variantMarksOf(node: EditorNode): ReadonlySet<VariantMark> {
  const found = new Set<VariantMark>();
  node.forEach((child) => {
    for (const mark of child.marks) {
      const name = VARIANT_MARKS.find((candidate) => candidate === mark.type.name);
      if (name !== undefined) found.add(name);
    }
  });
  return found;
}

const isStrong = (node: EditorNode): boolean =>
  node.marks.some((mark) => mark.type.name === 'strong');

/**
 * Where the lead-in of a block ends (ADR 0189): after the strong text at its start, which is the
 * start of the block when it has none. Undefined when the style has no lead-ins, and for a further
 * paragraph of a list item, which has none.
 */
export function leadInEnd(
  doc: EditorNode,
  pos: number,
  node: EditorNode,
  stylesheet: Stylesheet,
  records?: EditorRecords,
): number | undefined {
  const $pos = doc.resolve(pos);
  if ($pos.parent.type.name === 'listItem' && $pos.index() > 0) return undefined;
  const style = textStyle(doc, pos, node, stylesheet, records);
  if (style === undefined || !hasLeadIn(stylesheet, style)) return undefined;
  let end = pos + 1;
  for (const child of node.children) {
    if (!isStrong(child)) break;
    end += child.nodeSize;
  }
  return end;
}

/**
 * Whether a block may carry a mark from a position in it: its style offers the mark, or it is
 * strong text that is the lead-in or goes on from it.
 */
export function markAllowedAt(
  doc: EditorNode,
  pos: number,
  node: EditorNode,
  mark: VariantMark,
  from: number,
  stylesheet: Stylesheet,
  records?: EditorRecords,
): boolean {
  const style = textStyle(doc, pos, node, stylesheet, records);
  if (style === undefined) return false;
  if (markAllowed(stylesheet, style, mark)) return true;
  if (mark !== 'strong') return false;
  const end = leadInEnd(doc, pos, node, stylesheet, records);
  return end !== undefined && from <= end;
}

/** Whether a block has strong text after its lead-in, which ends at `end`. */
function strongAfter(node: EditorNode, pos: number, end: number): boolean {
  let found = false;
  node.forEach((child, offset) => {
    if (pos + 1 + offset >= end && isStrong(child)) found = true;
  });
  return found;
}

/**
 * How many blocks carry a mark that their style does not allow, by style and mark: in the whole
 * document, or in the top-level blocks from `from` to `to`, which must be their bounds.
 */
export function violations(
  doc: EditorNode,
  stylesheet: Stylesheet,
  records?: EditorRecords,
  from = 0,
  to = doc.content.size,
): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  const allowed = new Map<string, boolean>();
  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true;
    const style = textStyle(doc, pos, node, stylesheet, records);
    if (style === undefined) return false;
    for (const mark of variantMarksOf(node)) {
      const key = `${style}\u0000${mark}`;
      let ok = allowed.get(key);
      if (ok === undefined) {
        ok = markAllowed(stylesheet, style, mark);
        allowed.set(key, ok);
      }
      if (ok) continue;
      if (mark === 'strong') {
        const end = leadInEnd(doc, pos, node, stylesheet, records);
        if (end !== undefined && !strongAfter(node, pos, end)) continue;
      }
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return false;
  });
  return counts;
}

export interface Violation {
  readonly style: StyleName;
  readonly mark: VariantMark;
}

/**
 * The bounds of the top-level blocks of a document that touch the range from `from` to `to`, with
 * the blocks on either side of it when it falls between two.
 */
function topLevelBounds(doc: EditorNode, from: number, to: number): [number, number] {
  let start = to;
  let end = from;
  doc.forEach((node, offset) => {
    const nodeEnd = offset + node.nodeSize;
    if (nodeEnd < from || offset > to) return;
    start = Math.min(start, offset);
    end = Math.max(end, nodeEnd);
  });
  return [Math.min(start, from), Math.max(end, to)];
}

/**
 * What an edit adds to the marks that a style does not allow, so existing ones do not count. The
 * style of a block depends only on the top-level block it is in, so only the top-level blocks
 * that differ between the two documents are counted (B-242): a whole long document twice took
 * longer than the paint after a style button.
 */
export function introducedViolations(
  before: EditorNode,
  after: EditorNode,
  stylesheet: Stylesheet,
  records?: EditorRecords,
): readonly Violation[] {
  const start = before.content.findDiffStart(after.content);
  if (start === null) return [];
  const ends = before.content.findDiffEnd(after.content);
  let endA = ends?.a ?? before.content.size;
  let endB = ends?.b ?? after.content.size;
  // When the changed part repeats what is next to it, an end can come before the start; moved as
  // ProseMirror's view moves it, the two ranges still stand for the same place.
  if (endA < start) {
    endB += start - endA;
    endA = start;
  }
  if (endB < start) {
    endA += start - endB;
    endB = start;
  }
  const [fromA, toA] = topLevelBounds(before, start, endA);
  const [fromB, toB] = topLevelBounds(after, start, endB);
  const previous = violations(before, stylesheet, records, fromA, toA);
  const introduced: Violation[] = [];
  for (const [key, count] of violations(after, stylesheet, records, fromB, toB)) {
    if (count <= (previous.get(key) ?? 0)) continue;
    const [style = '', mark = ''] = key.split('\u0000');
    const name = VARIANT_MARKS.find((candidate) => candidate === mark);
    if (isStyleName(style) && name !== undefined) introduced.push({ style, mark: name });
  }
  return introduced;
}
