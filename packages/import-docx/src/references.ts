/**
 * The cross-references of a Word document (ADR 0220): which bookmark is on which block, which text a
 * field shows, and how they become links and number references once every block is known.
 */
import {
  inlineText,
  normalizeInlines,
  numberTargets,
  type Block,
  type CellBlock,
  type Inline,
  type ListItemBlock,
  type Mark,
  type NodeId,
  type Paragraph,
  type Stylesheet,
  type Table,
  type TableCell,
  type Text,
} from '@stanza/core';
import type { DiagnosticCode, Reporter } from './report.js';

/** What a host gives so that references can point at something: an ID needs random bytes. */
export interface ReferenceOptions {
  /** An ID that the project does not use yet, or undefined when none was found. */
  readonly newId: () => NodeId | undefined;
  /** It says which headings have a number for a reference to show. */
  readonly stylesheet: Stylesheet;
}

/** What a field or a link inside the document shows its text for. */
type WordReference =
  /** A cross-reference; `number` when it shows the number of a paragraph and nothing else. */
  | { readonly kind: 'reference'; readonly bookmark: string; readonly number: boolean }
  | { readonly kind: 'link'; readonly bookmark: string }
  /** The number of a caption. */
  | { readonly kind: 'sequence' }
  | { readonly kind: 'page' }
  | { readonly kind: 'field' };

/** What is reported when only the text of a reference is kept. */
const AS_TEXT: Readonly<Record<WordReference['kind'], DiagnosticCode>> = {
  reference: 'cross-reference',
  link: 'internal-link',
  sequence: 'field',
  page: 'page-reference',
  field: 'field',
};

/** The argument and the switches of a field: `REF _Ref1 \r \h`. */
function fieldParts(instruction: string): { words: string[]; switches: Set<string> } {
  const words: string[] = [];
  const switches = new Set<string>();
  for (const [, quoted, word] of instruction.matchAll(/"([^"]*)"|([^\s"]+)/g)) {
    if (word?.startsWith('\\') === true) switches.add(word.toLowerCase());
    else words.push(quoted ?? word ?? '');
  }
  return { words, switches };
}

/** What a field other than a table of contents or a link shows, or undefined for an empty one. */
function readInstruction(instruction: string): WordReference | undefined {
  const { words, switches } = fieldParts(instruction);
  const [name, argument] = words;
  if (name === undefined) return undefined;
  const reference = (bookmark: string): WordReference => ({
    kind: 'reference',
    bookmark,
    number: ['\\r', '\\n', '\\w'].some((s) => switches.has(s)) && !switches.has('\\p'),
  });
  // Word also takes the name of a bookmark alone as a reference to it.
  if (/^_Ref\d+$/i.test(name)) return reference(name);
  switch (name.toUpperCase()) {
    case 'REF':
      return argument === undefined ? { kind: 'field' } : reference(argument);
    case 'PAGEREF':
      return { kind: 'page' };
    case 'SEQ':
      return { kind: 'sequence' };
    default:
      return { kind: 'field' };
  }
}

/** The address that marks the text of a reference until its target is known; no Word link has it. */
const MARKER = 'word-reference:';

/** Collects the bookmarks and the references while the body is read. */
export class WordReferences {
  private readonly found: { readonly reference: WordReference; readonly place: string }[] = [];
  /** The block of each bookmark, by its name in lower case, since Word does not tell case apart. */
  private readonly blocks = new Map<string, Block>();
  /** The bookmarks that no block has taken yet. */
  private open: string[] = [];
  private bookmarks = 0;

  bookmark(name: string | undefined): void {
    this.bookmarks += 1;
    if (name !== undefined) this.open.push(name.toLowerCase());
  }

  /** The bookmarks met since the last block are on this one, or on none that is kept. */
  place(block?: Block): void {
    for (const name of this.open) {
      if (block !== undefined && !this.blocks.has(name)) this.blocks.set(name, block);
    }
    this.open = [];
  }

  /** Reads something whose bookmarks are not those of the paragraph around it, as a text box. */
  apart(read: () => void): void {
    const open = this.open;
    this.open = [];
    read();
    this.open = open;
  }

  /** The address that marks the text which the field shows. */
  field(instruction: string, place: string): string | undefined {
    const reference = readInstruction(instruction);
    return reference === undefined ? undefined : this.marker(reference, place);
  }

  /** The address that marks the text of a link to a bookmark. */
  link(bookmark: string, place: string): string {
    return this.marker({ kind: 'link', bookmark }, place);
  }

  /** The reference that a run is the text of. */
  of(inline: Inline): number | undefined {
    for (const mark of inline.marks) {
      if (mark.type === 'link' && mark.href.startsWith(MARKER)) {
        return Number(mark.href.slice(MARKER.length));
      }
    }
    return undefined;
  }

  at(index: number): { readonly reference: WordReference; readonly place: string } | undefined {
    return this.found[index];
  }

  blockOf(bookmark: string): Block | undefined {
    return this.blocks.get(bookmark.toLowerCase());
  }

  /** The names of the bookmarks that references lead to. */
  wanted(): ReadonlySet<string> {
    return new Set(
      this.found.flatMap(({ reference }) =>
        'bookmark' in reference ? [reference.bookmark.toLowerCase()] : [],
      ),
    );
  }

  /** How many bookmarks are left out, when `used` of them are targets. */
  leftOut(used: number): number {
    return Math.max(0, this.bookmarks - used);
  }

  private marker(reference: WordReference, place: string): string {
    this.found.push({ reference, place });
    return `${MARKER}${String(this.found.length - 1)}`;
  }
}

/** A Word caption beside a table: the paragraph, its label with the number, and its text. */
interface TableCaption {
  readonly paragraph: Paragraph;
  readonly label: string;
  readonly content: readonly Inline[];
}

/** The label of a table in the languages of Word, and the number of a chapter: "Table 2-". */
const TABLE_LABEL =
  /^\s*(?:tab|taul|таб|πίν|表|표|cuadro|quadro)\p{L}*\.?\s*(?:[\p{L}\d]{1,4}(?:\.\d+)*[-–—.:])?\s*$/iu;

const textOf = (content: readonly Inline[]): string => content.map(inlineText).join('');

/** The part of some runs between two places in their text. */
function slice(runs: readonly Text[], from: number, to = Infinity): Text[] {
  let start = 0;
  return runs.flatMap((run) => {
    const text = run.text.slice(Math.max(0, from - start), Math.max(0, to - start));
    start += run.text.length;
    return text === '' ? [] : [{ ...run, text }];
  });
}

/** The caption in a paragraph, when its label names a table and a `SEQ` field numbers it. */
function readCaption(block: Block, references: WordReferences): TableCaption | undefined {
  if (block.type !== 'paragraph') return undefined;
  const isNumber = (inline: Inline): boolean => {
    const index = references.of(inline);
    return index !== undefined && references.at(index)?.reference.kind === 'sequence';
  };
  const first = block.content.findIndex(isNumber);
  if (first < 0 || !TABLE_LABEL.test(textOf(block.content.slice(0, first)))) return undefined;
  const length = block.content.slice(first).findIndex((inline) => !isNumber(inline));
  const end = length < 0 ? block.content.length : first + length;
  const rest = block.content.slice(end);
  const separator = /^[\s.:|–—-]*/u.exec(textOf(rest))?.[0].length ?? 0;
  const content = slice(
    rest.filter((inline) => inline.type === 'text'),
    separator,
  );
  // A table has a number only when its caption has text.
  if (textOf(content).trim() === '') return undefined;
  return { paragraph: block, label: textOf(block.content.slice(0, end)).trim(), content };
}

/**
 * The caption of each table, from the paragraph next to it. Between two tables it goes with the
 * side that the other captions of the document are on, and above the table when none says.
 */
function captionsOf(
  blocks: readonly Block[],
  references: WordReferences,
): ReadonlyMap<Table, TableCaption> {
  const tableAt = (index: number): Table | undefined => {
    const block = blocks[index];
    return block?.type === 'table' ? block : undefined;
  };
  const found = blocks.flatMap((block, index) => {
    const caption = readCaption(block, references);
    return caption === undefined
      ? []
      : [{ caption, before: tableAt(index - 1), after: tableAt(index + 1) }];
  });
  const above = found.filter((c) => c.before === undefined && c.after !== undefined).length;
  const below = found.filter((c) => c.before !== undefined && c.after === undefined).length;
  const captions = new Map<Table, TableCaption>();
  for (const { caption, before, after } of found) {
    const sides = below > above ? [before, after] : [after, before];
    const table = sides.find((side) => side !== undefined && !captions.has(side));
    if (table !== undefined) captions.set(table, caption);
  }
  return captions;
}

/** A block with the content of its paragraphs, cells and caption changed. */
function mapContent<T extends Block | ListItemBlock | CellBlock>(
  block: T,
  map: (content: readonly Inline[]) => readonly Inline[],
): T {
  const cell = (value: TableCell): TableCell => ({
    blocks: value.blocks.map((child) => mapContent(child, map)),
  });
  switch (block.type) {
    case 'heading':
    case 'paragraph':
      return { ...block, content: map(block.content) };
    case 'list':
      return {
        ...block,
        items: block.items.map((item) => ({
          blocks: item.blocks.map((child) => mapContent(child, map)),
        })),
      };
    case 'table':
      return {
        ...block,
        header: block.header.map(cell),
        rows: block.rows.map((row) => row.map(cell)),
        ...(block.caption === undefined ? {} : { caption: map(block.caption) }),
      };
    default:
      return block;
  }
}

/** The runs without the mark of their reference, as a link to a block when one is given. */
const linked = (runs: readonly Text[], id?: NodeId): Text[] =>
  runs.map((run) => ({
    ...run,
    marks: run.marks.flatMap((mark): Mark[] =>
      mark.type !== 'link' ? [mark] : id === undefined ? [] : [{ type: 'link', href: `#${id}` }],
    ),
  }));

/**
 * The blocks with the captions of their tables in place and every reference resolved: to a link or
 * a number reference where its bookmark is on a heading or on the caption of a table, else to its
 * text, with a line in the report. Without options no block gets an ID, so all stay text.
 */
export function resolveReferences(
  blocks: readonly Block[],
  references: WordReferences,
  report: Reporter,
  options?: ReferenceOptions,
): Block[] {
  const captions = captionsOf(blocks, references);
  const taken = new Map<Block, Table>([...captions].map(([table, c]) => [c.paragraph, table]));

  // The blocks that references lead to get their IDs first, so that the numbers can be looked up.
  const ids = new Map<Block, NodeId>();
  const targets = new Map<string, Block>();
  for (const bookmark of references.wanted()) {
    const on = references.blockOf(bookmark);
    if (on === undefined) continue;
    const target = on.type === 'heading' ? on : taken.get(on);
    if (target === undefined) continue;
    const id = ids.get(target) ?? options?.newId();
    if (id === undefined) continue;
    ids.set(target, id);
    targets.set(bookmark, target);
  }
  report.add('bookmark', undefined, references.leftOut(targets.size));

  const placed = blocks.flatMap((block): Block[] => {
    if (taken.has(block)) return [];
    const id = ids.get(block);
    const caption = block.type === 'table' ? captions.get(block) : undefined;
    return [
      {
        ...block,
        ...(id === undefined ? {} : { id }),
        ...(caption === undefined ? {} : { caption: caption.content }),
      },
    ];
  });
  const numbers =
    options === undefined
      ? new Map<NodeId, never>()
      : numberTargets({ meta: { fields: {} }, blocks: placed }, options.stylesheet);

  const reported = new Set<number>();
  const resolve = (index: number, runs: readonly Text[]): readonly Inline[] => {
    const entry = references.at(index);
    if (entry === undefined) return linked(runs);
    const { reference, place } = entry;
    const say = (code: DiagnosticCode): void => {
      if (!reported.has(index)) report.add(code, place);
      reported.add(index);
    };
    const target =
      'bookmark' in reference ? targets.get(reference.bookmark.toLowerCase()) : undefined;
    const id = target === undefined ? undefined : ids.get(target);
    if (target === undefined || id === undefined) {
      say(AS_TEXT[reference.kind]);
      return linked(runs);
    }
    if (reference.kind !== 'reference') return linked(runs, id);

    const text = textOf(runs);
    /** The reference in place of a part of the text, with the words around it as they are. */
    const numbered = (from: number, to: number): Inline[] => [
      ...linked(slice(runs, 0, from)),
      {
        type: 'number',
        target: id,
        label: target.type === 'heading' ? 'number' : 'table',
        marks: linked(slice(runs, from, to))[0]?.marks ?? [],
      },
      ...linked(slice(runs, to)),
    ];
    const withNumber = numbers.has(id);
    if (target.type === 'table') {
      const label = captions.get(target)?.label ?? '';
      const from = text.length - text.trimStart().length;
      const shown = text.slice(from, from + label.length);
      const next = text.charAt(from + label.length);
      if (withNumber && shown.toLowerCase() === label.toLowerCase() && !/\d/.test(next)) {
        return numbered(from, from + label.length);
      }
      if (/^\s*[\d.-]+\s*$/.test(text)) say('reference-number');
      return linked(runs, id);
    }
    if (!reference.number) return linked(runs, id);
    // The number is the last word: a heading may be numbered as "Chapter 2".
    const number = /\S+(?=\s*$)/.exec(text);
    if (withNumber && number !== null) {
      return numbered(number.index, number.index + number[0].length);
    }
    say('reference-number');
    return linked(runs, id);
  };

  const content = (inlines: readonly Inline[]): readonly Inline[] => {
    const result: Inline[] = [];
    for (let at = 0; at < inlines.length;) {
      const inline = inlines[at] as Inline;
      const index = references.of(inline);
      if (index === undefined) {
        result.push(inline);
        at += 1;
        continue;
      }
      const runs: Text[] = [];
      for (let next = inlines[at]; next?.type === 'text'; next = inlines[at]) {
        if (references.of(next) !== index) break;
        runs.push(next);
        at += 1;
      }
      result.push(...resolve(index, runs));
    }
    return normalizeInlines(result);
  };
  return placed.map((block) => mapContent(block, content));
}
