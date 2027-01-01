/**
 * Typing that the host does not have yet, joined with a text that came from it meanwhile (B-509):
 * the lines each of them changed, when those are not the same lines.
 */

/** The lines that turn `base` into `text`: those from `start` to `end` of the base become `lines`. */
interface Changed {
  readonly start: number;
  readonly end: number;
  readonly lines: readonly string[];
}

function changedLines(base: readonly string[], text: readonly string[]): Changed {
  const shortest = Math.min(base.length, text.length);
  let start = 0;
  while (start < shortest && base[start] === text[start]) start += 1;
  let same = 0;
  while (same < shortest - start && base[base.length - 1 - same] === text[text.length - 1 - same]) {
    same += 1;
  }
  return { start, end: base.length - same, lines: text.slice(start, text.length - same) };
}

/**
 * The text with both the changes of `ours` and those of `theirs` to `base`, or undefined when they
 * touch the same lines or lines next to each other, so that neither can be kept whole.
 */
export function mergedText(base: string, ours: string, theirs: string): string | undefined {
  const lines = base.split('\n');
  const mine = changedLines(lines, ours.split('\n'));
  const other = changedLines(lines, theirs.split('\n'));
  const [first, last] = mine.start <= other.start ? [mine, other] : [other, mine];
  if (first.end >= last.start) return undefined;
  return [
    ...lines.slice(0, first.start),
    ...first.lines,
    ...lines.slice(first.end, last.start),
    ...last.lines,
    ...lines.slice(last.end),
  ].join('\n');
}
