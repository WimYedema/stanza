import { inlineText, type Block, type HeadingLevel } from './document.js';
import { numberHeadings } from './heading-numbering.js';
import { findLeadInHints } from './lead-in-hints.js';
import type { StyleName } from './style-name.js';
import type { Stylesheet } from './stylesheet.js';
import type { MetaPatch } from './title-hints.js';
import type { TypedReferenceKind } from './typed-references.js';
import { findTypedStructureHints, type TypedListItem } from './typed-structure-hints.js';

/**
 * Hints (ADR 0132): a guess at what the author meant by something done by hand, with the one
 * conversion that a style does instead, such as a short bold line that becomes a heading (item
 * 331). A hint is not a check: it has no level and no code of ADR 0110, and is never in a build.
 * The detectors read the top-level blocks of a document and the stylesheet, and nothing else.
 */

/** The kinds of hint, which a dismissal names. */
export type HintKind =
  | 'bold-line-heading'
  | 'create-records'
  | 'add-field'
  | 'typed-reference'
  // Title matter written by hand (ADR 0143).
  | 'typed-title'
  | 'typed-properties'
  | 'no-title-matter'
  // A table that reads as data (ADR 0145).
  | 'table-data'
  // Structure typed as plain text: a section number, a list, a caption.
  | 'typed-heading-number'
  | 'typed-list'
  | 'typed-caption'
  // A pasted line that was larger than the text around it (ADR 0187).
  | 'larger-line-heading'
  // Bold words before a text, in a stylesheet with a style for them (ADR 0189).
  | 'lead-in';

/** The actions of the Properties tab that a hint can open (ADR 0134). */
export type HintAction =
  'create-data-set' | 'add-field' | 'document-properties' | 'set-column-types';

/**
 * What using a hint does: change its blocks, such as into a heading, or open the Properties tab at
 * an action that needs input and writes `keimeno.yaml`, which the author confirms there (ADR 0134).
 */
export type HintConversion =
  | { readonly type: 'heading'; readonly level: HeadingLevel }
  | { readonly type: 'open'; readonly action: HintAction }
  /** Gives the block a paragraph style (B-349). */
  | { readonly type: 'style'; readonly style: StyleName }
  /** Takes the first characters of the block away: a number that is drawn already (B-333). */
  | { readonly type: 'remove-start'; readonly length: number }
  /** Each block becomes an item of one list, without its typed marker (B-351). */
  | { readonly type: 'list'; readonly items: readonly TypedListItem[] }
  /** The caption of the block before or after it, without the first characters (B-347). */
  | { readonly type: 'caption'; readonly of: 'before' | 'after'; readonly prefix: number }
  /**
   * Typed title matter that becomes properties of the document (ADR 0143): `patch` sets them, and the
   * blocks of the hint go when `remove`.
   */
  | { readonly type: 'properties'; readonly patch: MetaPatch; readonly remove: boolean }
  /**
   * Typed text that becomes a reference to `target` (ADR 0135): a number reference in place of
   * "figure 3", or of the number after the word of a heading (`word` long); a key a link.
   */
  | {
      readonly type: 'reference';
      readonly kind: TypedReferenceKind;
      readonly target: string;
      readonly word: number;
    };

export interface Hint {
  readonly kind: HintKind;
  /** The first and last top-level block of the hint; the same for a hint on one block. */
  readonly first: number;
  readonly last: number;
  /** What the button does, such as "Make heading 2.1". */
  readonly label: string;
  /** One sentence on why the hint is offered. */
  readonly why: string;
  readonly conversion: HintConversion;
}

/** A line longer than this is a sentence in bold, not a title. */
export const BOLD_LINE_MAX = 80;

/** A title does not end as a sentence or a clause does. */
const SENTENCE_END = /[.!?;,]$/;

/**
 * A paragraph of one short line that is bold throughout: the text of its title, or undefined. A
 * named style is the author's choice, so a paragraph with one gets no hint.
 */
function boldLine(block: Block): string | undefined {
  if (block.type !== 'paragraph' || block.style !== undefined) return undefined;
  if (block.content.length === 0) return undefined;
  if (!block.content.every((inline) => inline.marks.some((mark) => mark.type === 'strong'))) {
    return undefined;
  }
  const text = block.content.map(inlineText).join('').trim();
  if (text === '' || text.length > BOLD_LINE_MAX || /\n/.test(text)) return undefined;
  if (SENTENCE_END.test(text)) return undefined;
  return text;
}

/** A larger line may be longer than a bold one, up to about two lines on the page. */
export const LARGER_LINE_MAX = 200;

/** Whether a paragraph that was larger than its text where it came from reads as a title. */
function largerLine(block: Block): boolean {
  if (block.type !== 'paragraph' || block.style !== undefined) return false;
  const text = block.content.map(inlineText).join('').trim();
  return text !== '' && text.length <= LARGER_LINE_MAX && !/\n|[.;,]$/.test(text);
}

/** A table reads as data with this many rows or more, under a header row (ADR 0145). */
export const DATA_TABLE_ROWS = 3;

/**
 * Whether a block is a table without a type that reads as data: a header row and enough rows.
 * A table of two columns may be a form, one record with a row per field (ADR 0113), so it gets
 * no hint; its column menus still make it data.
 */
function readsAsData(block: Block): boolean {
  return (
    block.type === 'table' &&
    block.recordType === undefined &&
    block.form === undefined &&
    block.header.length > 2 &&
    block.rows.length >= DATA_TABLE_ROWS
  );
}

/** The level of a new heading at a block: one below the nearest heading above, or 1. */
function levelAt(blocks: readonly Block[], index: number): HeadingLevel {
  for (let above = index - 1; above >= 0; above -= 1) {
    const block = blocks[above];
    if (block?.type === 'heading') return Math.min(block.level + 1, 6) as HeadingLevel;
  }
  return 1;
}

/** The number the block would get as a heading of this level, when that level is numbered. */
function numberAt(
  blocks: readonly Block[],
  index: number,
  level: HeadingLevel,
  stylesheet: Stylesheet,
): string | undefined {
  const upTo = blocks.slice(0, index + 1).map((block, at): Block => {
    if (at !== index) return block;
    return { type: 'heading', level, content: [] };
  });
  const labels = numberHeadings({ meta: { fields: {} }, blocks: upTo }, stylesheet).labels;
  return labels[index];
}

/**
 * The hints of the blocks that `only` accepts, in the order of the document; all blocks when it
 * is left out. Blocks that are not looked at may be stand-ins, as long as the headings above a
 * block are there with their levels and styles, and the figures and tables with their captions.
 * `isRecord` says which headings are records, and `largerAt` which paragraphs were larger than the
 * text around them where they were copied, with the level their size gives (ADR 0187).
 */
export function findHints(
  blocks: readonly Block[],
  stylesheet: Stylesheet,
  only: (index: number) => boolean = () => true,
  isRecord: (index: number) => boolean = () => false,
  largerAt: (index: number) => { readonly level?: HeadingLevel } | undefined = () => undefined,
): Hint[] {
  const structure = findTypedStructureHints(blocks, stylesheet, only, isRecord);
  const typed = [
    ...structure,
    ...findLeadInHints(
      blocks,
      stylesheet,
      (index) => only(index) && !structure.some((h) => index >= h.first && index <= h.last),
    ),
  ];
  // A bold caption, item or lead-in is not a title as well.
  const taken = (index: number): boolean =>
    typed.some((hint) => index >= hint.first && index <= hint.last);
  const hints: Hint[] = [];
  blocks.forEach((block, index) => {
    if (only(index) && readsAsData(block)) {
      hints.push({
        kind: 'table-data',
        first: index,
        last: index,
        label: 'Set column types…',
        why: 'This table reads as a list of items. With column types, each row is checked, + Row fills in the next, and its rows can be linked to.',
        conversion: { type: 'open', action: 'set-column-types' },
      });
    }
    if (!only(index) || taken(index)) return;
    const larger = largerLine(block) ? largerAt(index) : undefined;
    if (larger === undefined && boldLine(block) === undefined) return;
    const level = larger?.level ?? levelAt(blocks, index);
    const number = numberAt(blocks, index, level, stylesheet);
    hints.push({
      kind: larger === undefined ? 'bold-line-heading' : 'larger-line-heading',
      first: index,
      last: index,
      label:
        number === undefined ? `Make heading (level ${String(level)})` : `Make heading ${number}`,
      why: `${larger === undefined ? 'A short line in bold' : 'A line larger than the text around it'} reads as a title. As a heading it is in the outline and the table of contents, and it looks like the other headings.`,
      conversion: { type: 'heading', level },
    });
  });
  return [...hints, ...typed].sort((a, b) => a.first - b.first);
}
