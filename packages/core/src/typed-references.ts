import { captionStyle, headingWords, numberCaptions } from './captions.js';
import type { Block, Document, Inline } from './document.js';
import type { NodeId } from './ids.js';
import { HEADING_KEY } from './document-types.js';
import { numberHeadings } from './heading-numbering.js';
import type { Stylesheet } from './stylesheet.js';

/**
 * Typed numbers and keys (ADR 0135, item 352): text such as "figure 3", "section 2.3" or "TB3"
 * that names a numbered block or a keyed row or record as plain text, not as a reference. The
 * editor offers a hint for each one that names a target, and the checks report a typed number
 * that names none.
 */

/** What typed text names: a figure, a table, a chapter, a section, or a row or record by its key. */
export type TypedReferenceKind = 'figure' | 'table' | 'chapter' | 'section' | 'key';

/** A piece of typed text that names a target. */
export interface TypedReference {
  readonly kind: TypedReferenceKind;
  /** Where it starts and ends in the text, the end after the number or key. */
  readonly from: number;
  readonly to: number;
  /** The length of the word and the space before the number; 0 for a key. */
  readonly word: number;
  /** The number or the key as typed: "3", "2.3", "TB3". */
  readonly value: string;
  /** Followed by "of", as in "figure 3 of the design notes": about another document. */
  readonly elsewhere: boolean;
}

/**
 * What typed text can name in a document: for each kind of number, the target of each number, and
 * the target of each key, as a reference writes it (`<id>`, or `<table id>/<key>`).
 */
export interface TypedTargets {
  readonly numbers: ReadonlyMap<Exclude<TypedReferenceKind, 'key'>, ReadonlyMap<string, NodeId>>;
  readonly keys: ReadonlyMap<string, string>;
}

/** The character that stands in for text that is not looked at: atoms, code and links. */
export const NOT_TEXT = '￼';

const NUMBER_KINDS = ['figure', 'table', 'chapter', 'section'] as const;

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The word for a kind, from the stylesheet: the caption label, or the word for headings. */
function wordOf(stylesheet: Stylesheet, kind: (typeof NUMBER_KINDS)[number]): string {
  return (
    kind === 'chapter' || kind === 'section'
      ? headingWords(stylesheet)[kind]
      : captionStyle(stylesheet, kind).label
  ).trim();
}

const ELSEWHERE = /^[ \u00a0]+of(?![\p{L}\p{N}_])/iu;

/**
 * The typed numbers and keys in a text, in order. A number follows the word of its kind and a
 * space, in any case; a heading's number has parts, "2.3", and a full stop after it ends the
 * sentence. A key is a word of the form of a key in a heading (ADR 0126) that is one of `keys`,
 * with its case as written. Text that is not to be looked at must be `NOT_TEXT` already.
 */
export function findTypedReferences(
  text: string,
  stylesheet: Stylesheet,
  keys: ReadonlySet<string> = new Set(),
): TypedReference[] {
  const found: TypedReference[] = [];
  const after = (end: number): boolean => ELSEWHERE.test(text.slice(end));
  for (const kind of NUMBER_KINDS) {
    const word = wordOf(stylesheet, kind);
    if (word === '') continue;
    const number = kind === 'chapter' || kind === 'section' ? '\\d+(?:\\.\\d+)*' : '\\d+';
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}_])(${escapeRegExp(word)}[ \\u00a0]+)(${number})(?![\\p{L}\\p{N}_]|\\.\\d)`,
      'giu',
    );
    for (const match of text.matchAll(pattern)) {
      const [, typedWord = '', value = ''] = match;
      const from = match.index;
      const to = from + typedWord.length + value.length;
      found.push({ kind, from, to, word: typedWord.length, value, elsewhere: after(to) });
    }
  }
  if (keys.size > 0) {
    for (const match of text.matchAll(/(?<![\p{L}\p{N}_-])[A-Za-z]+-?\d+(?![\p{L}\p{N}_]|-\w)/gu)) {
      const [value] = match;
      if (!HEADING_KEY.test(value) || !keys.has(value)) continue;
      const from = match.index;
      const to = from + value.length;
      if (found.some((other) => other.from < to && from < other.to)) continue;
      found.push({ kind: 'key', from, to, word: 0, value, elsewhere: false });
    }
  }
  return found.sort((a, b) => a.from - b.from);
}

/** The target a typed number or key names, or undefined when it names none. */
export function typedTarget(reference: TypedReference, targets: TypedTargets): string | undefined {
  if (reference.kind === 'key') return targets.keys.get(reference.value);
  return targets.numbers.get(reference.kind)?.get(reference.value);
}

/**
 * The numbers of a document that typed text can name: captioned figures and tables by their
 * number, level-1 headings as chapters and the others as sections by their heading number. Keys
 * are given, as the project knows them.
 */
export function typedTargets(
  document: Document,
  stylesheet: Stylesheet,
  keys: ReadonlyMap<string, string> = new Map(),
): TypedTargets {
  const figure = new Map<string, NodeId>();
  const table = new Map<string, NodeId>();
  const chapter = new Map<string, NodeId>();
  const section = new Map<string, NodeId>();
  const captions = numberCaptions(document, stylesheet).byIndex;
  const { labels } = numberHeadings(document, stylesheet);
  document.blocks.forEach((block, index) => {
    if (block.id === undefined) return;
    const caption = captions[index];
    if (caption !== undefined) {
      (caption.kind === 'figure' ? figure : table).set(String(caption.number), block.id);
    }
    const label = labels[index];
    if (label !== undefined && block.type === 'heading') {
      (block.level === 1 ? chapter : section).set(label, block.id);
    }
  });
  return {
    numbers: new Map([
      ['figure', figure],
      ['table', table],
      ['chapter', chapter],
      ['section', section],
    ]),
    keys,
  };
}

/** Inline content as the detector reads it: atoms, code and links stand in as `NOT_TEXT`. */
export function typedText(content: readonly Inline[]): string {
  return content
    .map((inline) => {
      if (inline.type !== 'text') return NOT_TEXT.repeat(Math.max(1, inline.label.length));
      const skipped = inline.marks.some((mark) => mark.type === 'code' || mark.type === 'link');
      return skipped ? NOT_TEXT.repeat(inline.text.length) : inline.text;
    })
    .join('');
}

/** The inline content of a block and the blocks in it that a typed reference can be in. */
export function typedTextsOf(block: Block): (readonly Inline[])[] {
  switch (block.type) {
    case 'paragraph':
    case 'heading':
      return [block.content];
    case 'list':
      return block.items.flatMap((item) => item.blocks.flatMap((child) => typedTextsOf(child)));
    case 'table':
      return [
        ...[...block.header, ...block.rows.flat()].flatMap((cell) =>
          cell.blocks.flatMap((child) => typedTextsOf(child)),
        ),
        ...(block.caption !== undefined ? [block.caption] : []),
      ];
    case 'figure':
      return block.caption !== undefined ? [block.caption] : [];
    default:
      return [];
  }
}
