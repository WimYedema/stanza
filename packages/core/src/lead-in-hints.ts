/**
 * The hint that offers a style with a lead-in (ADR 0189, B-349), for a list whose items start with
 * words in bold, and for a paragraph in bold with an indented one below it. It offers only what the
 * stylesheet has: without a style that declares `lead-in` there is no hint.
 */
import { BODY_STYLE, LIST_STYLES } from './default-styles.js';
import { inlineText, type Block, type Inline, type List } from './document.js';
import type { Hint } from './hints.js';
import { hasLeadIn, leadInRuns } from './lead-in.js';
import type { StyleName } from './style-name.js';
import { isVariantMark, resolveParagraphStyle, styleLineage } from './style-resolution.js';
import type { Stylesheet } from './stylesheet.js';

const LISTS: readonly StyleName[] = Object.values(LIST_STYLES);

/** The list style at the root of a style: bulleted, numbered, or undefined for a paragraph style. */
const listRootOf = (stylesheet: Stylesheet, style: StyleName): StyleName | undefined =>
  styleLineage(stylesheet.paragraphStyles, style)
    .map((each) => each.name)
    .find((name) => LISTS.includes(name));

/** Whether an item starts with words in bold that a period or a colon ends, or that are a line. */
function startsWithLeadIn(blocks: readonly Block[]): boolean {
  const [first, below] = blocks;
  if (first?.type !== 'paragraph') return false;
  const runs = leadInRuns(first.content);
  if (runs === 0) return false;
  if (runs === first.content.length) return below?.type === 'paragraph';
  // `**Pumps**: two` is written as often as `**Pumps:** two`.
  const bold = first.content.slice(0, runs).map(inlineText).join('').trimEnd();
  const rest = first.content.slice(runs).map(inlineText).join('');
  return /[.:]$/.test(bold) || rest.startsWith(':');
}

/** Whether a style takes all the marks of a text, with its strong start as the lead-in. */
function takes(
  stylesheet: Stylesheet,
  style: StyleName,
  content: readonly Inline[],
  first: boolean,
): boolean {
  const variants = resolveParagraphStyle(stylesheet, style)?.variants;
  if (variants === undefined) return false;
  const leadIn = first ? leadInRuns(content) : 0;
  return content.every((run, index) =>
    run.marks.every(
      (mark) =>
        !isVariantMark(mark.type) ||
        variants[mark.type] !== undefined ||
        (mark.type === 'strong' && index < leadIn),
    ),
  );
}

const listTakes = (stylesheet: Stylesheet, style: StyleName, list: List): boolean =>
  list.items.every((item) =>
    item.blocks.every(
      (block, index) =>
        block.type !== 'paragraph' ||
        block.style !== undefined ||
        takes(stylesheet, style, block.content, index === 0),
    ),
  );

/** A named style is the author's choice, so a block with one gets no hint. */
function stylesFor(
  blocks: readonly Block[],
  index: number,
  stylesheet: Stylesheet,
  leadIns: readonly StyleName[],
): readonly StyleName[] {
  const block = blocks[index];
  if (block === undefined || block.style !== undefined) return [];
  if (block.type === 'list') {
    const own = LIST_STYLES[block.kind];
    const found = block.items.filter((item) => startsWithLeadIn(item.blocks)).length;
    if (block.items.length < 2 || found * 2 <= block.items.length) return [];
    if (hasLeadIn(stylesheet, own)) return [];
    return leadIns.filter(
      (style) => listRootOf(stylesheet, style) === own && listTakes(stylesheet, style, block),
    );
  }
  if (block.type !== 'paragraph' || block.content.length === 0) return [];
  if (leadInRuns(block.content) < block.content.length) return [];
  const below = blocks[index + 1];
  if (below?.type !== 'paragraph' || below.style === undefined) return [];
  const indent = (style: StyleName): number =>
    resolveParagraphStyle(stylesheet, style)?.paragraph.indentLeftPt ?? 0;
  if (indent(below.style) <= indent(BODY_STYLE) || hasLeadIn(stylesheet, BODY_STYLE)) return [];
  return leadIns.filter(
    (style) =>
      listRootOf(stylesheet, style) === undefined && takes(stylesheet, style, block.content, true),
  );
}

/** The hints of the blocks that `only` accepts, one for a block, which names every style. */
export function findLeadInHints(
  blocks: readonly Block[],
  stylesheet: Stylesheet,
  only: (index: number) => boolean,
): Hint[] {
  const leadIns = [...stylesheet.paragraphStyles.keys()].filter((name) =>
    hasLeadIn(stylesheet, name),
  );
  if (leadIns.length === 0) return [];
  const shown = (style: StyleName): string =>
    `"${stylesheet.paragraphStyles.get(style)?.label ?? style}"`;
  return blocks.flatMap((block, index): Hint[] => {
    if (!only(index)) return [];
    const [style, ...others] = stylesFor(blocks, index, stylesheet, leadIns);
    if (style === undefined) return [];
    const what =
      block.type === 'list'
        ? 'Most items start with words in bold'
        : 'These words in bold stand above an indented text';
    return [
      {
        kind: 'lead-in',
        first: index,
        last: index,
        label: `Use the style ${shown(style)}`,
        why: `${what}. ${shown(style)} gives them a look of their own, the same in every place.${
          others.length === 0 ? '' : ` Other styles that do: ${others.map(shown).join(', ')}.`
        }`,
        conversion: { type: 'style', style },
      },
    ];
  });
}
