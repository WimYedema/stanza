/**
 * The lead-in of a block (ADR 0189): the strong text at its start, which a style that declares the
 * variant `lead-in` draws in a look of its own. The file holds plain bold.
 */
import type { Inline } from './document.js';
import type { StyleName } from './style-name.js';
import { resolveParagraphStyle } from './style-resolution.js';
import { LEAD_IN, type Stylesheet } from './stylesheet.js';

/** Whether a paragraph style has lead-ins: it or one of its bases declares the variant. */
export function hasLeadIn(stylesheet: Stylesheet, style: StyleName): boolean {
  return resolveParagraphStyle(stylesheet, style)?.variants[LEAD_IN] !== undefined;
}

/** How many runs at the start of a block are strong: its lead-in, in a style that has them. */
export function leadInRuns(content: readonly Inline[]): number {
  const end = content.findIndex((run) => !run.marks.some((mark) => mark.type === 'strong'));
  return end === -1 ? content.length : end;
}
