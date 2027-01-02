import { RECORD_HEADING_STYLE } from './default-styles.js';
import type { Diagnostic } from './diagnostic.js';
import type { Block } from './document.js';
import type { NodeId } from './ids.js';
import { drawnText, type NumberText } from './captions.js';
import type { CaptionKind, Stylesheet } from './stylesheet.js';
import { isStyleName, type StyleName } from './style-name.js';

/** The kind of the `keimeno-toc` block (ADR 0018). */
export const TOC_STANZA_KIND = 'toc';

export const DEFAULT_TOC_DEPTH = 3;
export const MAX_TOC_DEPTH = 6;

/** The paragraph style of the entries of a level: `toc-1` to `toc-6`. */
export function tocStyleName(level: number): StyleName {
  const name = `toc-${String(level)}`;
  if (!isStyleName(name)) throw new Error(`Invalid table of contents level ${String(level)}.`);
  return name;
}

/** The levels of headings down to `depth` whose entries have no style in the stylesheet. */
export function levelsWithoutTocStyle(stylesheet: Stylesheet, depth: number): readonly number[] {
  return Array.from({ length: depth }, (_, index) => index + 1).filter(
    (level) => !stylesheet.paragraphStyles.has(tocStyleName(level)),
  );
}

export interface TocOptions {
  readonly depth: number;
  /** A list of figures or of tables in place of headings (ADR 0103). */
  readonly of?: CaptionKind;
  /** The glossary of the document, `of: terms`: the terms it uses (ADR 0158). */
  readonly terms?: true;
}

/**
 * Reads the body of a `keimeno-toc` block: empty, a line `depth: N` with N from 1 to 6, or a line
 * `of: figures` or `of: tables` for a list of figures or tables (ADR 0103), or `of: terms` for the
 * glossary (ADR 0158), which take no depth.
 * The options are returned with the default depth wherever a problem was found.
 */
export function readTocOptions(text: string): {
  readonly options: TocOptions;
  readonly diagnostics: readonly Diagnostic[];
} {
  const diagnostics: Diagnostic[] = [];
  const problem = (message: string): void => {
    diagnostics.push({ severity: 'error', code: 'invalid-toc-options', message });
  };
  let depth: number | undefined;
  let of: CaptionKind | undefined;
  let terms = false;
  let ofGiven = false;
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') continue;
    const match = /^([a-z-]+)\s*:\s*(.*)$/.exec(trimmed);
    if (match?.[1] === 'of') {
      const value = (match[2] ?? '').trim();
      if (ofGiven) problem('"of" is given twice.');
      else if (value === 'figures' || value === 'tables') {
        of = value === 'figures' ? 'figure' : 'table';
      } else if (value === 'terms') terms = true;
      else problem('"of" is "figures", "tables" or "terms".');
      ofGiven = true;
    } else if (match?.[1] !== 'depth') {
      problem(
        `Unknown line "${trimmed}". The options are "depth: N", and "of: figures", "of: tables" or "of: terms".`,
      );
    } else if (depth !== undefined) {
      problem('The depth is given twice.');
    } else if (!/^[1-6]$/.test(match[2] ?? '')) {
      problem(`The depth must be a whole number from 1 to ${String(MAX_TOC_DEPTH)}.`);
    } else {
      depth = Number(match[2]);
    }
  }
  if (ofGiven && depth !== undefined) {
    problem('A list of figures, tables or terms has no depth; give "of" or "depth", not both.');
  }
  return {
    options: {
      depth: depth ?? DEFAULT_TOC_DEPTH,
      ...(of !== undefined ? { of } : {}),
      ...(terms ? { terms: true as const } : {}),
    },
    diagnostics,
  };
}

export interface TocEntry {
  readonly level: number;
  /** The literal heading number, a space, and the plain text of the heading. */
  readonly text: string;
  /** The ID of the heading, which the entry links to; absent when the heading has none. */
  readonly id: NodeId | undefined;
}

/**
 * The entries of a table of contents: the top-level headings down to `depth`, in order. `labels`
 * are the heading numbers of the document, as `numberHeadings` gives them.
 */
export function collectTocEntries(
  blocks: readonly Block[],
  labels: readonly (string | undefined)[],
  depth: number,
  numbers: ReadonlyMap<NodeId, NumberText> = new Map(),
): readonly TocEntry[] {
  const entries: TocEntry[] = [];
  blocks.forEach((block, index) => {
    if (block.type !== 'heading' || block.level > depth) return;
    // A list of records is not a part of the document (ADR 0126).
    if (block.style === RECORD_HEADING_STYLE) return;
    const label = labels[index];
    const text = drawnText(block.content, numbers);
    entries.push({
      level: block.level,
      text: label === undefined ? text : `${label} ${text}`,
      id: block.id,
    });
  });
  return entries;
}
