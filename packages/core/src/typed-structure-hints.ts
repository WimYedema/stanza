/**
 * Hints for structure that was typed or pasted as plain text (ADR 0132): a section number in a
 * numbered heading (B-333), a caption next to a figure or table (B-347), and paragraphs that start
 * with list markers (B-351). Stanza draws the number, the label and the marker itself.
 */
import { captionStyle } from './captions.js';
import { inlineText, type Block } from './document.js';
import { numberHeadings } from './heading-numbering.js';
import type { Hint } from './hints.js';
import type { CaptionKind, Stylesheet } from './stylesheet.js';
import { VIEW_STANZA_KIND } from './views.js';

/** One paragraph of a run that becomes an item of a list. */
export interface TypedListItem {
  /** 0 for an item of the list itself, 1 for one of a list in it, and so on. */
  readonly depth: number;
  readonly kind: 'bulleted' | 'numbered';
  /** How many characters at the start of the paragraph are the indent and the marker. */
  readonly marker: number;
}

const SPACE = '[ \\t\\u00a0]';

/** A number of a section: `2.3`, `2.3.1`, `2.` or `2)`, or a bare number. */
const SECTION_NUMBER = new RegExp(`^(\\d{1,3}(?:\\.\\d{1,3})*)([.)]?)${SPACE}+(?=\\S)`, 'u');

/** A marker the author can type (ADR 0128), or a bullet that Word writes as text. */
const LIST_MARKER = new RegExp(
  `^(${SPACE}*)(?:([-*•·●○■□▪▫◦‣⁃])${SPACE}+|(o)\\t${SPACE}*|(\\d{1,3})[.)]${SPACE}+)(?=\\S)`,
  'u',
);

const textOf = (block: Block): string =>
  block.type === 'heading' || block.type === 'paragraph'
    ? block.content.map(inlineText).join('')
    : '';

/** The length of the typed number at the start of a heading that is numbered; 0 for none. */
function typedNumber(text: string, drawn: string): number {
  const match = SECTION_NUMBER.exec(text);
  if (match === null) return 0;
  const [typed, number = '', end] = match;
  // A bare whole number can be part of the title, as in "3 ways to start", unless it is the number
  // the heading has.
  if (!number.includes('.') && end === '' && number !== drawn) return 0;
  return typed.length;
}

/** The width of an indent, with a tab to the next multiple of four. */
function widthOf(indent: string): number {
  let width = 0;
  for (const char of indent) width += char === '\t' ? 4 - (width % 4) : 1;
  return width;
}

/** The items of the run of marked paragraphs that starts at a block; fewer than two is no list. */
function listAt(
  blocks: readonly Block[],
  start: number,
  only: (index: number) => boolean,
): readonly TypedListItem[] {
  const items: TypedListItem[] = [];
  /** The open lists, from the outside in. */
  const open: { indent: number; kind: TypedListItem['kind']; count: number }[] = [];
  for (let index = start; index < blocks.length && only(index); index += 1) {
    const block = blocks[index];
    if (block?.type !== 'paragraph' || block.style !== undefined) break;
    const match = LIST_MARKER.exec(textOf(block));
    if (match === null) break;
    const [marker, indentText = '', , , number] = match;
    const indent = widthOf(indentText);
    const kind = number === undefined ? 'bulleted' : 'numbered';
    let depth = open.length - 1;
    while (depth > 0 && indent < (open[depth]?.indent ?? 0)) depth -= 1;
    const at = open[depth];
    if (at === undefined || indent > at.indent) {
      // A list starts at 1: a run from another number goes on from a list elsewhere.
      if (number !== undefined && Number(number) !== 1) break;
      open.length = depth + 1;
      open.push({ indent, kind, count: 1 });
      depth += 1;
    } else {
      if (indent < at.indent || kind !== at.kind) break;
      if (number !== undefined && Number(number) !== at.count + 1) break;
      open.length = depth + 1;
      at.count += 1;
    }
    items.push({ depth, kind, marker: marker.length });
  }
  return items.length < 2 ? [] : items;
}

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** What a block that can have a caption is, when it has none. */
function uncaptioned(block: Block | undefined): CaptionKind | undefined {
  if (block?.type === 'figure') return block.caption === undefined ? 'figure' : undefined;
  if (block?.type === 'table' || (block?.type === 'stanza' && block.kind === VIEW_STANZA_KIND)) {
    return block.caption === undefined ? 'table' : undefined;
  }
  return undefined;
}

/** The figure or table that a typed caption belongs to, and the length of its label. */
function captionAt(
  blocks: readonly Block[],
  index: number,
  stylesheet: Stylesheet,
):
  | { readonly side: 'before' | 'after'; readonly prefix: number; readonly kind: CaptionKind }
  | undefined {
  const block = blocks[index];
  if (block?.type !== 'paragraph' || block.style !== undefined) return undefined;
  const text = textOf(block);
  if (text.includes('\n')) return undefined;
  for (const kind of ['figure', 'table'] as const) {
    const { label, position } = captionStyle(stylesheet, kind);
    const words = [label, ...(kind === 'figure' ? ['Figure', 'Fig.'] : ['Table'])]
      .filter((word) => word !== '')
      .map(escaped)
      .join('|');
    // The mark after the number tells a caption from a sentence such as "Figure 3 shows".
    const match = new RegExp(
      `^${SPACE}*(?:${words})${SPACE}*\\d+(?:[.-]\\d+)*(?:${SPACE}*[:.]|${SPACE}+[–—-])${SPACE}+(?=\\S)`,
      'iu',
    ).exec(text);
    if (match === null) continue;
    // Between two of them, it belongs to the one it would be drawn at.
    const sides =
      position === 'above' ? (['after', 'before'] as const) : (['before', 'after'] as const);
    const side = sides.find(
      (each) => uncaptioned(blocks[each === 'after' ? index + 1 : index - 1]) === kind,
    );
    if (side !== undefined) return { side, prefix: match[0].length, kind };
  }
  return undefined;
}

/**
 * The hints for typed structure on the blocks that `only` accepts. `isRecord` says which headings
 * are records, whose number is a key and not a section number (ADR 0126).
 */
export function findTypedStructureHints(
  blocks: readonly Block[],
  stylesheet: Stylesheet,
  only: (index: number) => boolean = () => true,
  isRecord: (index: number) => boolean = () => false,
): Hint[] {
  const hints: Hint[] = [];
  const { labels } = numberHeadings({ meta: { fields: {} }, blocks }, stylesheet);
  let after = 0;
  blocks.forEach((block, index) => {
    if (index < after || !only(index)) return;
    if (block.type === 'heading') {
      const drawn = labels[index];
      const length = drawn === undefined || isRecord(index) ? 0 : typedNumber(textOf(block), drawn);
      if (drawn === undefined || length === 0) return;
      hints.push({
        kind: 'typed-heading-number',
        first: index,
        last: index,
        label: 'Remove number',
        why: `This heading is numbered already, as ${drawn}. The typed number would stand next to it, and go stale when a section moves.`,
        conversion: { type: 'remove-start', length },
      });
      return;
    }
    const items = listAt(blocks, index, only);
    if (items.length > 0) {
      after = index + items.length;
      hints.push({
        kind: 'typed-list',
        first: index,
        last: after - 1,
        label: 'Make list',
        why: 'These paragraphs start with typed list markers. As a list, its markers, numbers and indents come from the list style.',
        conversion: { type: 'list', items },
      });
      return;
    }
    const caption = captionAt(blocks, index, stylesheet);
    if (caption === undefined) return;
    const { kind, side, prefix } = caption;
    hints.push({
      kind: 'typed-caption',
      first: index,
      last: index,
      label: 'Make caption',
      why: `As the caption of the ${kind} ${side === 'after' ? 'below' : 'above'}, it numbers itself, references can show its number, and it is in the list of ${kind}s.`,
      conversion: { type: 'caption', of: side, prefix },
    });
  });
  return hints;
}
