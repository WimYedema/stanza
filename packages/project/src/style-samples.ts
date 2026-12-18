import {
  BODY_STYLE,
  CAPTION_STYLE,
  CODE_STYLE,
  LIST_STYLES,
  RESERVED_TABLE_STYLE,
  defaultHeadingStyle,
  inlineText,
  resolveTableStyle,
  type Block,
  type CellBlock,
  type Inline,
  type List,
  type ListItemBlock,
  type StyleName,
  type Stylesheet,
} from '@stanza/core';
import type { LoadedDocument } from './load.js';

/** A run in a character style, with a little of the text around it. */
export interface CharacterSample {
  readonly before: string;
  readonly run: string;
  readonly after: string;
}

/**
 * The text that the samples of the style editor show (ADR 0107): for each paragraph style the
 * first block that uses it, and for each character style the first run in it, so that a style is
 * seen on real content. A style that nothing uses directly or by default has none.
 */
export interface StyleSamples {
  readonly paragraphStyles: ReadonlyMap<StyleName, string>;
  readonly characterStyles: ReadonlyMap<StyleName, CharacterSample>;
}

/** The longest sample, in characters: about one line of the specimen. */
export const SAMPLE_LENGTH = 120;
/** The text kept on each side of a run in a character style. */
const AROUND = 40;

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** Text cut at a word to at most `length` characters, with an ellipsis where it was cut. */
function cut(text: string, length: number, from: 'end' | 'start' = 'end'): string {
  const line = oneLine(text);
  if (line.length <= length) return line;
  if (from === 'end') {
    const part = line.slice(0, length);
    const space = part.lastIndexOf(' ');
    return `${(space > length / 2 ? part.slice(0, space) : part).trimEnd()}…`;
  }
  const part = line.slice(line.length - length);
  const space = part.indexOf(' ');
  return `…${(space >= 0 && space < length / 2 ? part.slice(space + 1) : part).trimStart()}`;
}

const textOf = (inlines: readonly Inline[]): string => inlines.map(inlineText).join('');

/**
 * The samples from the documents of a project. The document named by `first`, the one the style
 * editor was opened from, is read before the others, which follow in their order.
 */
export function styleSamples(
  documents: readonly LoadedDocument[],
  stylesheet: Stylesheet,
  first?: string,
): StyleSamples {
  const paragraphs = new Map<StyleName, string>();
  const characters = new Map<StyleName, CharacterSample>();

  const paragraph = (style: StyleName, text: string): void => {
    const line = oneLine(text);
    if (line === '' || paragraphs.has(style)) return;
    paragraphs.set(style, cut(line, SAMPLE_LENGTH));
  };

  const runs = (inlines: readonly Inline[]): void => {
    inlines.forEach((inline, index) => {
      for (const mark of inline.marks) {
        if (mark.type !== 'style' || characters.has(mark.name)) continue;
        // A run is the inlines next to each other that have the style.
        let end = index;
        while (inlines[end + 1]?.marks.some((m) => m.type === 'style' && m.name === mark.name)) {
          end += 1;
        }
        let start = index;
        while (inlines[start - 1]?.marks.some((m) => m.type === 'style' && m.name === mark.name)) {
          start -= 1;
        }
        const run = oneLine(textOf(inlines.slice(start, end + 1)));
        if (run === '') continue;
        const before = textOf(inlines.slice(0, start)).replace(/^\s+/, '');
        const after = textOf(inlines.slice(end + 1)).replace(/\s+$/, '');
        characters.set(mark.name, {
          before: before === '' ? '' : cut(before, AROUND, 'start').replace(/\S$/, '$& '),
          run: cut(run, SAMPLE_LENGTH - 2 * AROUND),
          after: after === '' ? '' : cut(after, AROUND).replace(/^\S/, ' $&'),
        });
      }
    });
  };

  const content = (style: StyleName, inlines: readonly Inline[]): void => {
    paragraph(style, textOf(inlines));
    runs(inlines);
  };

  const list = (block: List, inCell: boolean): void => {
    const style = (inCell ? undefined : block.style) ?? LIST_STYLES[block.kind];
    for (const item of block.items) {
      for (const child of item.blocks) {
        if (child.type === 'paragraph') {
          content(inCell || child.style === undefined ? style : child.style, child.content);
        } else if (child.type === 'list') {
          list(child, inCell);
        } else {
          visit(child);
        }
      }
    }
  };

  const cell = (block: CellBlock, style: StyleName): void => {
    if (block.type === 'paragraph') content(style, block.content);
    else list(block, true);
  };

  const visit = (block: Block | ListItemBlock): void => {
    switch (block.type) {
      case 'heading':
        content(block.style ?? defaultHeadingStyle(block.level), block.content);
        return;
      case 'paragraph':
        content(block.style ?? BODY_STYLE, block.content);
        return;
      case 'list':
        list(block, false);
        return;
      case 'code':
        paragraph(block.style ?? CODE_STYLE, block.text.split('\n')[0] ?? '');
        return;
      case 'table': {
        const style = block.style ?? RESERVED_TABLE_STYLE;
        const cellStyle = resolveTableStyle(stylesheet, style)?.cellStyle ?? BODY_STYLE;
        for (const row of [block.header, ...block.rows]) {
          for (const { blocks } of row) for (const inner of blocks) cell(inner, cellStyle);
        }
        if (block.caption !== undefined) content(CAPTION_STYLE, block.caption);
        return;
      }
      case 'figure':
        if (block.caption !== undefined) content(CAPTION_STYLE, block.caption);
        return;
      case 'stanza':
        return;
    }
  };

  const ordered = [
    ...documents.filter((each) => each.path === first),
    ...documents.filter((each) => each.path !== first),
  ];
  for (const { document } of ordered) for (const block of document.blocks) visit(block);
  return { paragraphStyles: paragraphs, characterStyles: characters };
}

/** The first inline text of a list: that of its first paragraph, however deep. */
function listText(list: List): string {
  for (const item of list.items) {
    for (const child of item.blocks) {
      const text = child.type === 'paragraph' ? textOf(child.content) : blockText(child);
      if (oneLine(text) !== '') return text;
    }
  }
  return '';
}

/** The text of a block as the list of uses shows it (ADR 0107). */
function blockText(block: Block | ListItemBlock | CellBlock): string {
  switch (block.type) {
    case 'heading':
    case 'paragraph':
      return textOf(block.content);
    case 'list':
      return listText(block);
    case 'table': {
      if (block.caption !== undefined) return textOf(block.caption);
      const first = block.header[0]?.blocks[0] ?? block.rows[0]?.[0]?.blocks[0];
      return first === undefined ? 'Table' : blockText(first);
    }
    case 'code':
      return block.text.split('\n')[0] ?? '';
    case 'figure':
      return block.caption !== undefined ? textOf(block.caption) : block.alt || 'Figure';
    case 'stanza':
      return 'Contents';
    case 'break':
      return 'Break';
    case 'note':
      return block.blocks[0] === undefined ? 'Note' : blockText(block.blocks[0]);
  }
}

/**
 * The text of the block at a path of the usage index, such as `blocks[2].items[0].blocks[1]`, on
 * one line and cut as a sample is, or an empty text when the path leads nowhere.
 */
export function useText(document: { readonly blocks: readonly Block[] }, path: string): string {
  let blocks: readonly (Block | ListItemBlock)[] = document.blocks;
  let block: Block | ListItemBlock | undefined;
  for (const [, items, index] of path.matchAll(/(?:items\[(\d+)\]\.)?blocks\[(\d+)\]/g)) {
    if (items !== undefined) {
      if (block?.type !== 'list') return '';
      blocks = block.items[Number(items)]?.blocks ?? [];
    }
    block = blocks[Number(index)];
    if (block === undefined) return '';
  }
  return block === undefined ? '' : cut(blockText(block), SAMPLE_LENGTH);
}
