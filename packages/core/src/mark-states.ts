import { CODE_STYLE } from './default-styles.js';
import { FIGURE_STYLE } from './figure.js';
import type { StyleName } from './style-name.js';
import { styleLineage } from './style-resolution.js';
import { VARIANT_MARKS, type Stylesheet, type VariantMark } from './stylesheet.js';

/**
 * What a paragraph style says about a mark, with its bases (ADR 0107). The nearest style of the
 * chain that mentions the mark decides, as resolution does (ADR 0006):
 *
 * - `declared`: offered, with a variant declared in `from`;
 * - `left-off`: switched off on purpose with `false` in `from`;
 * - `undeclared`: no style of the chain mentions it. This is a gap; `start` is the first style of
 *   the chain, the root, where a declaration would reach every style in between.
 *
 * Only `declared` lets an author use the mark: resolution treats the other two the same.
 */
export type MarkState =
  | { readonly state: 'declared'; readonly from: StyleName }
  | { readonly state: 'left-off'; readonly from: StyleName }
  | { readonly state: 'undeclared'; readonly start: StyleName };

/** The state of a mark in a paragraph style. An unknown style is undeclared from itself. */
export function markState(stylesheet: Stylesheet, style: StyleName, mark: VariantMark): MarkState {
  const lineage = styleLineage(stylesheet.paragraphStyles, style);
  for (const { name, style: each } of lineage) {
    const declared = each.variants[mark];
    if (declared === null) return { state: 'left-off', from: name };
    if (declared !== undefined) return { state: 'declared', from: name };
  }
  return { state: 'undeclared', start: lineage.at(-1)?.name ?? style };
}

/**
 * The paragraph styles whose blocks can hold marks, in the order of the stylesheet: all but
 * `code` and `figure` and the styles based on them, whose blocks take none (ADR 0026).
 */
export function stylesTakingMarks(stylesheet: Stylesheet): readonly StyleName[] {
  return [...stylesheet.paragraphStyles.keys()].filter(
    (name) =>
      !styleLineage(stylesheet.paragraphStyles, name).some(
        (each) => each.name === CODE_STYLE || each.name === FIGURE_STYLE,
      ),
  );
}

/** A mark that no style of a style's chain mentions: a gap of the marks grid (ADR 0107). */
export interface MarkGap {
  readonly style: StyleName;
  readonly mark: VariantMark;
  /** The first style of the chain, where the gap starts. */
  readonly start: StyleName;
}

/** Every gap, style by style and mark by mark, in the order of the grid. */
export function markGaps(stylesheet: Stylesheet): readonly MarkGap[] {
  const gaps: MarkGap[] = [];
  for (const style of stylesTakingMarks(stylesheet)) {
    for (const mark of VARIANT_MARKS) {
      const state = markState(stylesheet, style, mark);
      if (state.state === 'undeclared') gaps.push({ style, mark, start: state.start });
    }
  }
  return gaps;
}
