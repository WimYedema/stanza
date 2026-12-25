/**
 * The lines of a paste that are larger than the text around them (B-376, ADR 0187). The paste is
 * cleaned of sizes before the document reads it (ADR 0023), so they are read here first, and only
 * the hint "Make heading" learns of them: nothing of a size reaches the document.
 */

/** A line is larger when it is this many times the size of most of the text, or more. */
const LARGER = 1.15;

const HEADINGS = 'h1,h2,h3,h4,h5,h6';
const BLOCKS = new Set(`p,div,${HEADINGS},ul,ol,li,table,pre`.split(','));
/** Text in these is not text of the paste. */
const NOT_TEXT = 'script,style,title,template';

/** What a paste says about its larger lines. */
export interface LargerLines {
  /** The text of each line, and the place of its size among the larger sizes: 1 for the largest. */
  readonly ranks: ReadonlyMap<string, number>;
  /** Whether the paste has headings of its own, which then say the levels. */
  readonly headings: boolean;
}

/** Whether an element holds blocks. Compared by name: Word puts an `o:p` in each paragraph. */
const holdsBlocks = (element: Element): boolean =>
  Array.from(element.getElementsByTagName('*')).some((each) =>
    BLOCKS.has(each.tagName.toLowerCase()),
  );

/** The text of a line as it is looked up, whatever its white space. */
export const lineText = (text: string): string => text.replace(/\s+/gu, ' ').trim();

/** A font size in points; undefined for a size relative to another one, which says too little. */
function points(value: string | undefined): number | undefined {
  const parts = /^\s*(\d+(?:\.\d+)?)\s*(pt|px)\s*(?:!important\s*)?$/i.exec(value ?? '');
  if (parts?.[1] === undefined) return undefined;
  return Number(parts[1]) * (parts[2]?.toLowerCase() === 'px' ? 0.75 : 1);
}

const SIZE = /(?:^|;)\s*font-size\s*:\s*([^;]+)/i;

/** The sizes that the style sheet of a paste gives to `p`, `.class` and `p.class`, as Word does. */
function sheetSizes(source: Document): ReadonlyMap<string, number> {
  const sizes = new Map<string, number>();
  for (const sheet of Array.from(source.querySelectorAll('style'))) {
    const css = sheet.textContent.replace(/<!--|-->|\/\*[\s\S]*?\*\//g, '');
    for (const [, selectors = '', body = ''] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const size = points(SIZE.exec(body)?.[1]);
      if (size === undefined) continue;
      for (const selector of selectors.split(',')) sizes.set(selector.trim().toLowerCase(), size);
    }
  }
  return sizes;
}

/** Finds the larger lines among the paragraphs of pasted HTML, outside tables and lists. */
export function largerLines(html: string): LargerLines {
  const source = new DOMParser().parseFromString(html, 'text/html');
  const sheet = sheetSizes(source);

  const sizeAt = (start: Element | null): number | undefined => {
    for (let element = start; element !== null; element = element.parentElement) {
      const own = points(SIZE.exec(element.getAttribute('style') ?? '')?.[1]);
      if (own !== undefined) return own;
      const tag = element.tagName.toLowerCase();
      for (const name of Array.from(element.classList, (each) => each.toLowerCase())) {
        const size = sheet.get(`${tag}.${name}`) ?? sheet.get(`.${name}`);
        if (size !== undefined) return size;
      }
      const size = sheet.get(tag);
      if (size !== undefined) return size;
    }
    return undefined;
  };

  /** How many characters of a block have each size. */
  const sizesOf = (block: Element): Map<number | undefined, number> => {
    const counts = new Map<number | undefined, number>();
    const walker = source.createTreeWalker(block, 4 /* NodeFilter.SHOW_TEXT */);
    for (let text = walker.nextNode(); text !== null; text = walker.nextNode()) {
      const parent = text.parentElement;
      const length = lineText(text.textContent ?? '').length;
      if (length === 0 || parent?.closest(NOT_TEXT) != null) continue;
      const size = sizeAt(parent);
      counts.set(size, (counts.get(size) ?? 0) + length);
    }
    return counts;
  };

  const all = new Map<number | undefined, number>();
  const lines: { readonly text: string; readonly size: number }[] = [];
  for (const block of Array.from(source.body.querySelectorAll('p,div,li,pre'))) {
    if (holdsBlocks(block)) continue;
    const sizes = sizesOf(block);
    for (const [size, count] of sizes) all.set(size, (all.get(size) ?? 0) + count);
    const [only] = sizes.keys();
    if (sizes.size !== 1 || only === undefined || block.closest('li,table,pre') !== null) continue;
    lines.push({ text: lineText(block.textContent), size: only });
  }

  // The size of most of the text; without one, nothing says that a line is larger.
  const [most] = [...all].sort((a, b) => b[1] - a[1])[0] ?? [];
  const larger = most === undefined ? [] : lines.filter(({ size }) => size >= most * LARGER);
  const order = [...new Set(larger.map(({ size }) => size))].sort((a, b) => b - a);
  return {
    ranks: new Map(larger.map(({ text, size }) => [text, order.indexOf(size) + 1])),
    headings: source.body.querySelector(HEADINGS) !== null,
  };
}
