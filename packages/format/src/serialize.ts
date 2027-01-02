import {
  CAPTION_STYLE,
  MERMAID_LANGUAGE,
  hasComments,
  hasNumberReference,
  holdsTerms,
  isDiagram,
  normalizeDocument,
  normalizeInlines,
  plainCellInlines,
  type Block,
  type Document,
  type ImageFigure,
  type Inline,
  type List,
  type Note,
  type Mark,
  type Table,
  type TableCell,
  hasPropertyReference,
  propertyAtom,
  withoutComments,
} from '@stanza/core';
import { formatAnnotation } from './annotation.js';
import { formatComment } from './author-comment.js';
import {
  DOCUMENT_FORMAT_VERSION,
  FIGURE_FORMAT_VERSION,
  FORMAT_VERSION,
  RECORDS_FORMAT_VERSION,
  serializeFrontMatter,
} from './front-matter.js';
import { normalizeHref, parseInlineText } from './parse.js';

type Context = 'paragraph' | 'heading' | 'cell';

/** The canonical text of a document. Parsing it again gives the same normalized document. */
export function serializeDocument(document: Document): string {
  const normalized = normalizeDocument(document);
  const lines = serializeFrontMatter(normalized.meta, documentFormatVersion(normalized));
  // The tables of a terms document are always a `keimeno-table` (ADR 0159).
  const tables: TableForm = holdsTerms(normalized.meta) ? 'blocks' : 'content';
  const comments = (texts: readonly string[] = []): string[] => texts.flatMap(formatComment);
  const body = [
    comments(normalized.comments),
    serializeBlocks(normalized.blocks, () => true, tables),
    comments(normalized.endComments),
  ];
  for (const part of body) if (part.length > 0) lines.push('', ...part);
  return `${lines.join('\n')}\n`;
}

/**
 * Format 4 for a document with an author comment (ADR 0192), format 3 for one with records under a heading (ADR 0176) or a reference that shows a
 * property (ADR 0178), format 2 for one with a figure
 * or a computed reference (ADR 0102), else format 1.
 */
export function documentFormatVersion(document: Document): number {
  if (hasComments(document)) return DOCUMENT_FORMAT_VERSION;
  const records = document.blocks.some(
    (block) => block.type === 'heading' && block.records !== undefined,
  );
  if (records || hasPropertyReference(document)) return RECORDS_FORMAT_VERSION;
  return document.blocks.some((block) => block.type === 'figure') || hasNumberReference(document)
    ? FIGURE_FORMAT_VERSION
    : FORMAT_VERSION;
}

/**
 * How a table is written: from its content, a pipe table when every cell is plain text (ADR 0048),
 * or always as a `keimeno-table`, as in a terms document (ADR 0159).
 */
type TableForm = 'content' | 'blocks';

/** The bullets that stand before the first block on its line, as in `- - ` before a list in a cell. */
type Bullets = string;

function serializeBlocks(
  blocks: readonly Block[],
  blankBetween: (previous: Block, next: Block) => boolean,
  tables: TableForm = 'content',
  bullets: Bullets = '',
): string[] {
  const lines: string[] = [];
  let alternate = false;
  blocks.forEach((block, index) => {
    const previous = blocks[index - 1];
    if (previous !== undefined && blankBetween(previous, block)) lines.push('');
    const adjacent =
      block.type === 'list' && previous?.type === 'list' && previous.kind === block.kind;
    const before = index === 0 && annotationLine(block).length === 0 ? bullets : '';
    // Adjacent lists of the same kind would merge into one, so every second one uses another marker.
    alternate = adjacent ? !alternate : endsRule(block, before);
    lines.push(...serializeBlock(block, alternate, tables, before));
  });
  return lines;
}

const startsEmpty = (list: List): boolean => list.items[0]?.blocks.length === 0;

/** Whether an empty first item would end a line of bullets, `- - -`, which is a break (B-515). */
function endsRule(block: Block, bullets: Bullets): boolean {
  return (
    block.type === 'list' &&
    block.kind === 'bulleted' &&
    startsEmpty(block) &&
    /^-{2,}$/.test(bullets)
  );
}

/**
 * Inside a list item a nested list follows its paragraph directly; other blocks are separated. So
 * is a list whose first item is empty: a `-` under text makes a heading of it, and a `1.` is text.
 */
function itemBlank(previous: Block, next: Block): boolean {
  return !(
    previous.type === 'paragraph' &&
    next.type === 'list' &&
    !(startsEmpty(next) && annotationLine(next).length === 0)
  );
}

function annotationLine(block: Block): string[] {
  const line = formatAnnotation({
    ...(block.id !== undefined ? { id: block.id } : {}),
    ...(block.style !== undefined ? { style: block.style } : {}),
    ...(block.type === 'table' && block.widths !== undefined ? { widths: block.widths } : {}),
    ...(block.type === 'table' && block.align !== undefined ? { align: block.align } : {}),
    ...(block.type === 'table' && block.fill !== undefined ? { fill: block.fill } : {}),
    ...(block.type === 'table' && block.groupRows !== undefined ? { groupRows: true } : {}),
    ...(block.type === 'table' && block.footerRow !== undefined ? { footerRow: true } : {}),
    ...(block.type === 'table' && block.recordType !== undefined
      ? { recordType: block.recordType }
      : {}),
    ...(block.type === 'table' && block.set !== undefined ? { set: block.set } : {}),
    ...(block.type === 'heading' && block.records !== undefined
      ? {
          records: block.records.type,
          ...(block.records.set !== undefined ? { set: block.records.set } : {}),
          ...(block.records.body !== undefined ? { body: block.records.body } : {}),
          ...(block.records.title !== undefined ? { title: block.records.title } : {}),
        }
      : {}),
    ...(block.type === 'table' && block.form !== undefined ? { form: block.form } : {}),
    ...(block.type === 'figure' && block.size !== undefined ? { size: block.size } : {}),
    ...(block.type === 'figure' && block.decorative !== undefined
      ? { decorative: block.decorative }
      : {}),
    // A diagram has no brackets for its alt text, so it is in the annotation (ADR 0104).
    ...(block.type === 'figure' && isDiagram(block) && block.alt !== '' ? { alt: block.alt } : {}),
    ...(block.suppress !== undefined && block.suppress.length > 0
      ? { suppress: block.suppress }
      : {}),
  });
  return line === undefined ? [] : [line];
}

function serializeBlock(
  block: Block,
  alternateMarker: boolean,
  tables: TableForm,
  bullets: Bullets,
): string[] {
  return [
    ...(block.comments ?? []).flatMap(formatComment),
    ...annotationLine(block),
    ...serializeBlockContent(block, alternateMarker, tables, bullets),
    ...writtenLines(block),
    ...captionLines(block),
  ];
}

/** The rows of a view, written under it as a table marked `written` (ADR 0120). */
function writtenLines(block: Block): string[] {
  if (block.type !== 'stanza' || block.written === undefined) return [];
  return [
    '',
    formatAnnotation({ written: true }) ?? '',
    ...serializeBlockContent(block.written, false),
  ];
}

/**
 * The caption of a figure, a table or a view: the paragraph of the style `caption` after it (ADRs
 * 0102, 0111).
 */
function captionLines(block: Block): string[] {
  if (
    (block.type !== 'figure' && block.type !== 'table' && block.type !== 'stanza') ||
    block.caption === undefined
  ) {
    return [];
  }
  return [
    '',
    formatAnnotation({ style: CAPTION_STYLE }) ?? '',
    serializeInlines(block.caption, 'paragraph'),
  ];
}

function serializeBlockContent(
  block: Block,
  alternateMarker: boolean,
  tables: TableForm = 'content',
  bullets: Bullets = '',
): string[] {
  switch (block.type) {
    case 'heading':
      return [`${'#'.repeat(block.level)} ${serializeInlines(block.content, 'heading')}`.trimEnd()];
    case 'paragraph':
      return [serializeInlines(block.content, 'paragraph')];
    case 'figure':
      return isDiagram(block) ? fence(block.mermaid, MERMAID_LANGUAGE) : [serializeFigure(block)];
    case 'list':
      return serializeList(block, alternateMarker, bullets);
    case 'table':
      return serializeTable(block, tables);
    case 'code':
      return fence(block.text, block.language ?? '');
    case 'stanza':
      return fence(block.text, `keimeno-${block.kind}`);
    case 'break':
      // A break between parts (ADR 0117), written one way whichever way it was read.
      return ['***'];
    case 'note':
      return serializeNote(block);
  }
}

/**
 * A note as a GitHub alert (ADR 0157): `> [!WARNING]`, then its paragraphs and lists, each line
 * with `> ` before it, and a line of `>` alone between them.
 */
function serializeNote(note: Note): string[] {
  const content = serializeBlocks(note.blocks, itemBlank);
  const [first] = note.blocks;
  // The first line stands directly under the kind, where an empty item is no list, and a line of
  // `=` makes a heading of the kind.
  if (first?.type === 'list' && itemBlank({ type: 'paragraph', content: [] }, first)) {
    content.unshift('');
  } else if (/^=+$/.test(content[0] ?? '')) {
    content[0] = `\\${content[0] ?? ''}`;
  }
  return [
    `> [!${note.kind.toUpperCase()}]`,
    ...content.map((line) => (line === '' ? '>' : `> ${line}`)),
  ];
}

/** `![alt](src)`: the alt text is plain text, so every character that Markdown reads is escaped. */
function serializeFigure(figure: ImageFigure): string {
  return `![${escapeText(figure.alt, 'paragraph', false, true)}](${destination(normalizeHref(figure.src))})`;
}

function serializeList(list: List, alternateMarker: boolean, bullets: Bullets): string[] {
  const loose = list.items.some((item) =>
    item.blocks.some((block, index) => {
      const previous = item.blocks[index - 1];
      return previous !== undefined && itemBlank(previous, block);
    }),
  );
  const marker =
    list.kind === 'bulleted' ? (alternateMarker ? '*' : '-') : alternateMarker ? '1)' : '1.';
  const indent = ' '.repeat(marker.length + 1);
  const lines: string[] = [];
  list.items.forEach((item, index) => {
    if (index > 0 && loose) lines.push('');
    const before = `${index === 0 ? bullets : ''}${marker}`;
    const content = serializeBlocks(item.blocks, itemBlank, 'content', before);
    if (content.length === 0) {
      lines.push(marker);
      return;
    }
    content.forEach((line, lineIndex) => {
      if (lineIndex === 0) lines.push(`${marker} ${line}`);
      else lines.push(line === '' ? '' : indent + line);
    });
  });
  return lines;
}

const isPlain = (table: Table): boolean =>
  [table.header, ...table.rows].every((row) =>
    row.every((cell) => plainCellInlines(cell) !== undefined),
  );

/**
 * A pipe table when every cell is plain text, which GitHub shows as a table; otherwise a
 * `keimeno-table` block (ADR 0048). The form follows from the content alone.
 */
function serializeTable(table: Table, form: TableForm): string[] {
  return form === 'content' && isPlain(table)
    ? serializePipeTable(table)
    : serializeStanzaTable(table);
}

function serializePipeTable(table: Table): string[] {
  const row = (cells: readonly TableCell[]): string =>
    `| ${cells.map((cell) => serializeInlines(plainCellInlines(cell) ?? [], 'cell')).join(' | ')} |`;
  return [
    row(table.header),
    `| ${table.header.map(() => '---').join(' | ')} |`,
    ...table.rows.map(row),
  ];
}

/** The Markdown of what a cell holds, as a `keimeno-table` writes it without its indentation. */
export function serializeCellMarkdown(cell: TableCell): string {
  return serializeBlocks(cell.blocks.map(withoutComments), itemBlank).join('\n');
}

/** Rows are the items of the outer list and cells the items of the list in each row. */
function serializeStanzaTable(table: Table): string[] {
  const lines: string[] = [];
  for (const row of [table.header, ...table.rows]) {
    if (row.length === 0) lines.push('-');
    row.forEach((cell, index) => {
      const marker = index === 0 ? '- -' : '  -';
      const before = index === 0 ? '--' : '-';
      const content = serializeBlocks(cell.blocks, itemBlank, 'content', before);
      if (content.length === 0) lines.push(marker);
      content.forEach((line, lineIndex) => {
        if (lineIndex === 0) lines.push(`${marker} ${line}`);
        else lines.push(line === '' ? '' : `    ${line}`);
      });
    });
  }
  return fence(lines.join('\n'), 'keimeno-table');
}

function fence(text: string, info: string): string[] {
  const runs = [...text.matchAll(/`+/g)].map((match) => match[0].length);
  const length = Math.max(3, ...runs.map((n) => n + 1));
  const marker = '`'.repeat(length);
  return [`${marker}${info}`, ...(text === '' ? [] : text.split('\n')), marker];
}

function sameMark(a: Mark, b: Mark): boolean {
  if (a.type !== b.type) return false;
  if (a.type === 'link' && b.type === 'link') return a.href === b.href;
  if (a.type === 'style' && b.type === 'style') return a.name === b.name;
  return true;
}

/** A normalized address as the destination of a link, where `&amp;` would be read as `&`. */
function destination(href: string): string {
  const text = href.replace(/&/g, (char, at: number) =>
    ENTITY.test(href.slice(at)) ? `\\${char}` : char,
  );
  return href !== '' && !/[()]/.test(href) ? text : `<${text}>`;
}

/** The links of a text with their addresses as the next read gives them (B-517). */
const withNormalHrefs = (runs: readonly Inline[]): readonly Inline[] =>
  runs.map((run) => ({
    ...run,
    marks: run.marks.map((mark) =>
      mark.type === 'link' ? { ...mark, href: normalizeHref(mark.href) } : mark,
    ),
  }));

function opener(mark: Mark, html: boolean): string {
  switch (mark.type) {
    case 'link':
      return '[';
    case 'style':
      return `<span class="${mark.name}">`;
    case 'strong':
      return html ? '<strong>' : '**';
    case 'emphasis':
      return html ? '<em>' : '*';
    case 'subscript':
      return '<sub>';
    case 'superscript':
      return '<sup>';
    case 'code':
      return '';
  }
}

function closer(mark: Mark, html: boolean): string {
  switch (mark.type) {
    case 'link':
      return `](${destination(mark.href)})`;
    case 'style':
      return '</span>';
    case 'strong':
      return html ? '</strong>' : '**';
    case 'emphasis':
      return html ? '</em>' : '*';
    case 'subscript':
      return '</sub>';
    case 'superscript':
      return '</sup>';
    case 'code':
      return '';
  }
}

/** What a reference with computed text names, after `keimeno:` (ADRs 0102, 0178). */
const atomOf = (run: Exclude<Inline, { type: 'text' }>): string =>
  run.type === 'number' ? `number:${run.target}` : propertyAtom(run);

function sameRuns(a: readonly Inline[], b: readonly Inline[]): boolean {
  return (
    a.length === b.length &&
    a.every((run, index) => {
      const other = b[index];
      return (
        other !== undefined &&
        (run.type === 'text'
          ? other.type === 'text' && run.text === other.text
          : other.type !== 'text' && atomOf(run) === atomOf(other) && run.label === other.label) &&
        run.marks.length === other.marks.length &&
        run.marks.every((mark, i) => {
          const counterpart = other.marks[i];
          return counterpart !== undefined && sameMark(mark, counterpart);
        })
      );
    })
  );
}

/**
 * Strong and emphasis use `*` delimiters, which only work next to the right kind of character.
 * When the result would not read back as the same runs, the block uses `<strong>` and `<em>`.
 */
export function serializeInlines(runs: readonly Inline[], context: Context): string {
  const normalized = normalizeInlines(withNormalHrefs(runs));
  const candidate = renderInlines(normalized, context, false);
  const emphasised = normalized.some((run) =>
    run.marks.some((mark) => mark.type === 'strong' || mark.type === 'emphasis'),
  );
  if (!emphasised) return candidate;
  const parsed = parseInlineText(candidate, context);
  return parsed !== undefined && sameRuns(parsed, normalized)
    ? candidate
    : renderInlines(normalized, context, true);
}

function renderInlines(runs: readonly Inline[], context: Context, html: boolean): string {
  let out = '';
  const stack: Mark[] = [];

  for (const run of runs) {
    const outer = run.marks.filter((mark) => mark.type !== 'code');
    let common = 0;
    for (; common < stack.length && common < outer.length; common += 1) {
      const open = stack[common];
      const wanted = outer[common];
      if (open === undefined || wanted === undefined || !sameMark(open, wanted)) break;
    }
    while (stack.length > common) {
      const mark = stack.pop();
      if (mark !== undefined) out += closer(mark, html);
    }
    for (const mark of outer.slice(common)) {
      // `![` would start an image (B-516).
      if (mark.type === 'link' && out.endsWith('!')) out = `${out.slice(0, -1)}\\!`;
      out += opener(mark, html);
      stack.push(mark);
    }
    if (run.type !== 'text') {
      // `![label](keimeno:number:id)`, in the notation of ADR 0081 (ADR 0102).
      out += `![${escapeText(run.label, context, false, true)}](keimeno:${atomOf(run)})`;
      continue;
    }
    out += run.marks.some((mark) => mark.type === 'code')
      ? codeSpan(run.text, context)
      : escapeText(
          run.text,
          context,
          out === '',
          run.marks.some((mark) => mark.type === 'link'),
        );
  }
  while (stack.length > 0) {
    const mark = stack.pop();
    if (mark !== undefined) out += closer(mark, html);
  }

  // A trailing run of `#` after a space would be read as the closing sequence of a heading.
  return context === 'heading' ? out.replace(/(^|\s)(#+)$/, '$1\\$2') : out;
}

function codeSpan(text: string, context: Context): string {
  const lengths = new Set([...text.matchAll(/`+/g)].map((match) => match[0].length));
  let size = 1;
  while (lengths.has(size)) size += 1;
  const ticks = '`'.repeat(size);
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  const body = context === 'cell' ? text.replace(/\|/g, '\\|') : text;
  return `${ticks}${pad}${body}${pad}${ticks}`;
}

const ENTITY = /^&(#\d+|#[xX][0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]*);/;

function isAlphanumeric(char: string): boolean {
  return /[\p{L}\p{N}]/u.test(char);
}

/** Indices of characters that would start a block construct at the beginning of a line. */
function lineStartEscapes(text: string): Set<number> {
  const indices = new Set<number>();
  // A leading `[ ]` or `[x]` is a task-list marker on GitHub.
  if (/^[#>+~-]/.test(text) || /^\[[ xX]\](\s|$)/.test(text)) indices.add(0);
  const ordered = /^(\d+)[.)]/.exec(text);
  if (ordered?.[1] !== undefined) indices.add(ordered[1].length);
  return indices;
}

/** Reference links are not supported, so `]` matters only before `(`, where it would end a link. */
function escapeText(text: string, context: Context, atStart: boolean, inLink: boolean): string {
  const startEscapes =
    atStart && context === 'paragraph' ? lineStartEscapes(text) : new Set<number>();
  let result = '';
  for (let i = 0; i < text.length; i += 1) {
    const char = text.charAt(i);
    const escape =
      startEscapes.has(i) ||
      '\\`*<'.includes(char) ||
      (inLink && '[]'.includes(char)) ||
      (char === ']' && text.charAt(i + 1) === '(') ||
      (char === '_' &&
        !(isAlphanumeric(text.charAt(i - 1)) && isAlphanumeric(text.charAt(i + 1)))) ||
      (char === '&' && ENTITY.test(text.slice(i))) ||
      (char === '|' && context === 'cell');
    result += escape ? `\\${char}` : char;
  }
  return result;
}
