import {
  CAPTION_STYLE,
  MERMAID_LANGUAGE,
  VIEW_STANZA_KIND,
  captionKind,
  isDiagram,
  isNodeId,
  isStyleName,
  normalizeInlines,
  plainCell,
  plainCellInlines,
  type Block,
  type ColumnAlign,
  type ColumnFill,
  NOTE_KINDS,
  type CellBlock,
  type Note,
  type Diagnostic,
  type Document,
  type DocumentMeta,
  type Figure,
  type HeadingLevel,
  type Inline,
  type List,
  type ListItem,
  type ListItemBlock,
  type Mark,
  type TableCell,
  parsePropertyAtom,
  isScriptMark,
  withComments,
} from '@stanza/core';
import MarkdownIt, { type Token } from 'markdown-it';
import { parseAnnotation, type Annotation } from './annotation.js';
import { parseComment } from './author-comment.js';
import {
  DOCUMENT_FORMAT_VERSION,
  FORMAT_VERSION,
  parseFrontMatter,
  splitFrontMatter,
} from './front-matter.js';
import { LEGACY_FORMAT_CODE } from './legacy.js';
import { NEWER_FORMAT_CODE, newerFormatMessage } from './newer-format.js';

export interface ParseResult {
  readonly document: Document;
  readonly diagnostics: readonly Diagnostic[];
  /** The `keimeno-format` value found in the file, when there was one. */
  readonly formatVersion: number | undefined;
}

// Reference-style links are not part of the dialect, so `[text]` stays plain text.
const markdown = new MarkdownIt('commonmark', { html: true }).enable('table').disable('reference');

const HEADING_LEVELS: Record<string, HeadingLevel> = { h1: 1, h2: 2, h3: 3, h4: 4, h5: 5, h6: 6 };
const SPAN_OPEN = /^<span class="([^"]*)">$/;

interface State {
  readonly tokens: readonly Token[];
  pos: number;
  readonly diagnostics: Diagnostic[];
  /** Number of source lines before the Markdown body, for diagnostics. */
  readonly lineOffset: number;
  /** Author comments (ADR 0192) with no block to be above, for a body that can have them. */
  readonly comments?: { readonly first: string[]; readonly last: string[] };
}

function report(
  state: State,
  severity: Diagnostic['severity'],
  code: string,
  message: string,
  token?: Token,
): void {
  const line = (token?.map?.[0] ?? 0) + state.lineOffset + 1;
  state.diagnostics.push({ severity, code, message, line });
}

function isListItemBlock(block: Block): block is ListItemBlock {
  return block.type !== 'heading' && block.type !== 'figure';
}

const EMPTY_META: DocumentMeta = { fields: {} };

/** Reads a Stanza document. Anything that cannot be represented is reported, never dropped silently. */
export function parseDocument(source: string): ParseResult {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const diagnostics: Diagnostic[] = [];

  const { yaml, lineCount } = splitFrontMatter(lines);
  let meta = EMPTY_META;
  let formatVersion: number | undefined;
  if (yaml === undefined) {
    diagnostics.push({
      severity: 'error',
      code: 'front-matter-missing',
      message: 'The file must start with front matter containing "keimeno-format".',
      line: 1,
    });
  } else {
    const front = parseFrontMatter(yaml, diagnostics, 1);
    meta = front.meta;
    formatVersion = front.formatVersion;
    if (
      formatVersion === undefined &&
      !diagnostics.some((d) => d.code.startsWith('front-matter') || d.code === LEGACY_FORMAT_CODE)
    ) {
      diagnostics.push({
        severity: 'error',
        code: 'format-version-missing',
        message: 'Front matter must contain "keimeno-format".',
        line: 1,
      });
    }
  }
  if (formatVersion !== undefined && formatVersion < FORMAT_VERSION) {
    diagnostics.push({
      severity: 'error',
      code: 'format-version-unsupported',
      message: `There is no format ${String(formatVersion)}; the first is ${String(FORMAT_VERSION)}.`,
      line: 1,
    });
  }

  const body = lines.slice(lineCount).join('\n');
  const content = parseMarkdownBody(body, markdown, {}, lineCount, diagnostics);
  if (formatVersion !== undefined && formatVersion > DOCUMENT_FORMAT_VERSION) {
    // The blocks are kept, so that references to them are still found; what this version does not
    // know in them is no problem of the document (ADR 0209).
    const newer: Diagnostic = {
      severity: 'error',
      code: NEWER_FORMAT_CODE,
      message: newerFormatMessage(formatVersion, DOCUMENT_FORMAT_VERSION),
      line: 1,
    };
    return { document: { meta, ...content }, diagnostics: [newer], formatVersion };
  }
  return { document: { meta, ...content }, diagnostics, formatVersion };
}

/**
 * Reads the Markdown of a body into blocks and author comments, adding what it cannot represent to
 * `diagnostics`. The caller chooses the Markdown rules and gets the parser's environment back (ADR
 * 0060).
 */
export function parseMarkdownBody(
  body: string,
  md: InstanceType<typeof MarkdownIt>,
  env: Record<string, unknown>,
  lineOffset: number,
  diagnostics: Diagnostic[],
): Omit<Document, 'meta'> {
  const comments: NonNullable<State['comments']> = { first: [], last: [] };
  const state: State = { tokens: md.parse(body, env), pos: 0, diagnostics, lineOffset, comments };
  const blocks = parseBlocks(state, undefined, true);
  return {
    ...(comments.first.length > 0 ? { comments: comments.first } : {}),
    blocks,
    ...(comments.last.length > 0 ? { endComments: comments.last } : {}),
  };
}

/** The same for a value, such as the text of a cell, which has no author comments. */
function parseMarkdownBlocks(
  body: string,
  md: InstanceType<typeof MarkdownIt>,
  env: Record<string, unknown>,
  lineOffset: number,
  diagnostics: Diagnostic[],
): Block[] {
  const state: State = { tokens: md.parse(body, env), pos: 0, diagnostics, lineOffset };
  return parseBlocks(state, undefined, true);
}

/**
 * The line on which each top-level block starts, counted from 1 in the whole file, in the order of
 * the blocks that `parseDocument` gives. The annotation line before a block belongs to the block,
 * and so does the caption after a figure or table (ADR 0102). It is for finding the block of a
 * line, for example from a link that names one (ADR 0063).
 */
export function blockStartLines(source: string): number[] {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const { lineCount } = splitFrontMatter(text.split('\n'));
  const starts: number[] = [];
  let annotated: number | undefined;
  // The author comment that the next block starts at (ADR 0192).
  let commented: number | undefined;
  let caption = false;
  // Whether the block before can take a caption, and has none yet (ADR 0102).
  let captionable = false;
  // Whether the annotation before marks the written rows of a view, and the block before is a
  // view without them (ADR 0120).
  let written = false;
  let view = false;
  const tokens = markdown.parse(text.split('\n').slice(lineCount).join('\n'), {});
  for (const [index, token] of tokens.entries()) {
    if (token.level !== 0 || token.nesting === -1 || token.map === null) continue;
    const line = token.map[0] + lineCount + 1;
    if (token.type === 'html_block') {
      const parsed = parseAnnotation(token.content, line);
      if (parsed !== undefined) {
        annotated = line;
        caption = parsed.annotation.style === CAPTION_STYLE;
        written = parsed.annotation.written === true;
      } else if (parseComment(token.content) !== undefined) commented ??= line;
    } else if (
      token.type !== 'hr' &&
      // A block quote is no block, but a note is one (ADR 0157).
      (token.type !== 'blockquote_open' || isAlert(tokens[index + 2]))
    ) {
      const table =
        token.type === 'table_open' ||
        (token.type === 'fence' && token.info.trim().startsWith('keimeno-table'));
      // The caption of a figure or table belongs to it, as `parseDocument` reads it, and so do
      // the written rows of a view.
      if (caption && captionable && token.type === 'paragraph_open') captionable = false;
      else if (written && view && table) view = false;
      else {
        // A comment above the first block is about the document.
        const first = starts.length === 0 ? undefined : commented;
        starts.push(first ?? annotated ?? line);
        captionable =
          token.type === 'table_open' ||
          (token.type === 'fence' &&
            (token.info.trim().startsWith('keimeno-table') ||
              fenceLanguage(token) === `keimeno-${VIEW_STANZA_KIND}` ||
              fenceLanguage(token) === MERMAID_LANGUAGE)) ||
          (token.type === 'paragraph_open' && loneImage(tokens[index + 1]) !== undefined);
        view = token.type === 'fence' && fenceLanguage(token) === `keimeno-${VIEW_STANZA_KIND}`;
      }
      annotated = undefined;
      commented = undefined;
      caption = false;
      written = false;
    }
  }
  return starts;
}

/**
 * The Markdown of a rich-text value (ADR 0108) as the blocks of a table cell: its paragraphs and
 * lists, as a cell of a `keimeno-table` holds them (ADR 0048). Anything else is left out.
 */
export function parseCellMarkdown(text: string): CellBlock[] {
  const blocks = parseMarkdownBlocks(text.replace(/\r\n?/g, '\n'), markdown, {}, 0, []);
  return blocks.filter(
    (block): block is CellBlock => block.type === 'paragraph' || block.type === 'list',
  );
}

/**
 * The Markdown of a rich-text value (ADR 0108) as its paragraphs and lists, or why it is not one.
 * `parseCellMarkdown` leaves out what does not belong; this is for a new value, which must not
 * lose anything.
 */
export function parseRichText(
  text: string,
):
  | { readonly ok: true; readonly blocks: readonly CellBlock[] }
  | { readonly ok: false; readonly message: string } {
  const diagnostics: Diagnostic[] = [];
  const blocks = parseMarkdownBlocks(text.replace(/\r\n?/g, '\n'), markdown, {}, 0, diagnostics);
  const [problem] = diagnostics;
  if (problem !== undefined) return { ok: false, message: problem.message };
  const other = blocks.find((block) => block.type !== 'paragraph' && block.type !== 'list');
  return other === undefined
    ? { ok: true, blocks: blocks as CellBlock[] }
    : { ok: false, message: `it holds paragraphs and lists, not a ${other.type}.` };
}

function parseBlocks(state: State, closeType: string | undefined, allowHeading: boolean): Block[] {
  const blocks: Block[] = [];
  let pending: { annotation: Annotation; token: Token } | undefined;
  // The author comments since the last block (ADR 0192): they belong to the next one.
  let comments: string[] = [];
  const add = (block: Block): void => {
    if (blocks.length > 0) blocks.push(withComments(block, comments));
    else {
      state.comments?.first.push(...comments);
      blocks.push(block);
    }
    comments = [];
  };
  /** What belongs to the block before takes its comments along, which the normal form puts there. */
  const addToLast = (block: Block): void => {
    const about = blocks.length === 1 ? [] : [...(block.comments ?? []), ...comments];
    if (blocks.length === 1) state.comments?.first.push(...comments);
    blocks[blocks.length - 1] = about.length === 0 ? block : { ...block, comments: about };
    comments = [];
  };

  const emit = (block: Block): void => {
    // A table marked `written` is the rows of the view before it (ADR 0120), not a block.
    if (pending?.annotation.written === true) {
      const { token } = pending;
      pending = undefined;
      const view = blocks.at(-1);
      if (
        block.type === 'table' &&
        view?.type === 'stanza' &&
        view.kind === VIEW_STANZA_KIND &&
        view.written === undefined &&
        view.caption === undefined
      ) {
        addToLast({ ...view, written: block });
        return;
      }
      report(
        state,
        'error',
        'written-table-alone',
        'A table marked "written" holds the rows of a view, right after its keimeno-view block.',
        token,
      );
      add(block);
      return;
    }
    const annotated = pending === undefined ? block : annotate(state, block, pending);
    // At the top level, a paragraph of the style `caption` after a figure, a table or a view is
    // its caption (ADRs 0102, 0111).
    const previous = blocks.at(-1);
    if (
      allowHeading &&
      annotated.type === 'paragraph' &&
      annotated.style === CAPTION_STYLE &&
      previous !== undefined &&
      captionKind(previous) !== undefined &&
      (previous as { readonly caption?: readonly Inline[] }).caption === undefined
    ) {
      if (annotated.id !== undefined) {
        report(
          state,
          'warning',
          'caption-id-unsupported',
          'A caption has no ID of its own; it is referred to by its figure or table.',
          pending?.token,
        );
      }
      addToLast({ ...previous, caption: annotated.content } as Block);
    } else add(annotated);
    pending = undefined;
  };

  for (;;) {
    const token = state.tokens[state.pos];
    if (token === undefined) break;
    if (token.nesting === -1) {
      state.pos += 1;
      if (token.type === closeType) break;
      continue;
    }

    switch (token.type) {
      case 'html_block': {
        state.pos += 1;
        const parsed = parseAnnotation(token.content, (token.map?.[0] ?? 0) + state.lineOffset + 1);
        const comment =
          parsed === undefined && allowHeading && state.comments !== undefined
            ? parseComment(token.content)
            : undefined;
        if (comment !== undefined) comments.push(comment);
        else if (parsed === undefined) {
          report(state, 'warning', 'html-unsupported', 'HTML blocks are not supported.', token);
        } else {
          state.diagnostics.push(...parsed.diagnostics);
          if (pending !== undefined) {
            report(state, 'warning', 'annotation-unused', 'Annotation without a block.', token);
          }
          pending = { annotation: parsed.annotation, token };
        }
        break;
      }
      case 'heading_open': {
        const content = inlineRuns(state, state.tokens[state.pos + 1], token);
        state.pos += 3;
        if (allowHeading) {
          emit({ type: 'heading', level: HEADING_LEVELS[token.tag] ?? 1, content });
        } else {
          report(state, 'warning', 'heading-in-list', 'Headings are not allowed here.', token);
          emit({ type: 'paragraph', content });
        }
        break;
      }
      case 'paragraph_open': {
        const inline = state.tokens[state.pos + 1];
        const image = loneImage(inline);
        if (image !== undefined && allowHeading) {
          state.pos += 3;
          emit(figureOf(state, image, token));
          break;
        }
        if (image !== undefined) {
          report(
            state,
            'warning',
            'figure-not-top-level',
            'A figure must be at the top level of the document; the alt text is kept.',
            token,
          );
        }
        const content = inlineRuns(state, inline, token, image !== undefined);
        state.pos += 3;
        emit({ type: 'paragraph', content });
        break;
      }
      case 'bullet_list_open':
      case 'ordered_list_open':
        emit(parseList(state, token));
        break;
      case 'table_open':
        emit(parseTable(state));
        break;
      case 'fence':
        state.pos += 1;
        emit(
          allowHeading && fenceLanguage(token) === MERMAID_LANGUAGE
            ? diagramOf(state, token)
            : fenceBlock(state, token),
        );
        break;
      case 'code_block':
        state.pos += 1;
        emit({ type: 'code', text: token.content.replace(/\n$/, '') });
        break;
      case 'blockquote_open': {
        // A GitHub alert at the top level is a note (ADR 0157).
        const note = allowHeading ? parseNote(state) : undefined;
        if (note !== undefined) {
          emit(note.note);
          blocks.push(...note.after);
          break;
        }
        state.pos += 1;
        report(
          state,
          'warning',
          'blockquote-unsupported',
          'Block quotes are not supported; the content is kept as ordinary blocks.',
          token,
        );
        blocks.push(...parseBlocks(state, 'blockquote_close', allowHeading));
        break;
      }
      case 'hr':
        // A break between two parts (ADR 0117), from any thematic break.
        state.pos += 1;
        emit({ type: 'break' });
        break;
      default:
        report(state, 'error', 'unsupported-block', `Unsupported block "${token.type}".`, token);
        skipContainer(state);
    }
  }

  if (pending !== undefined) {
    report(state, 'warning', 'annotation-unused', 'Annotation without a block.', pending.token);
  }
  // Those after the last block are at the end; without a block they are about the document.
  if (blocks.length > 0) state.comments?.last.push(...comments);
  else state.comments?.first.push(...comments);
  return blocks;
}

function skipContainer(state: State): void {
  let depth = 0;
  do {
    depth += state.tokens[state.pos]?.nesting ?? 0;
    state.pos += 1;
  } while (depth > 0 && state.pos < state.tokens.length);
}

function identify<T extends Block>(block: T, annotation: Annotation): T {
  return {
    ...block,
    ...(annotation.id !== undefined ? { id: annotation.id } : {}),
    ...(annotation.style !== undefined ? { style: annotation.style } : {}),
    ...(annotation.suppress !== undefined ? { suppress: annotation.suppress } : {}),
  };
}

/** The image of a paragraph that holds one image and nothing else (ADR 0102). */
function loneImage(inline: Token | undefined): Token | undefined {
  const children = (inline?.children ?? []).filter(
    (child) => !(child.type === 'text' && child.content.trim() === ''),
  );
  const [only] = children;
  // A reference whose text Stanza computes is not a figure, even alone in a paragraph.
  return children.length === 1 && only?.type === 'image' && computedTarget(only) === undefined
    ? only
    : undefined;
}

/** The prefix of the target of an atom whose value Stanza computes (ADR 0081, ADR 0102). */
const STANZA_ATOM = 'keimeno:';
const NUMBER_ATOM = 'keimeno:number:';

/** The target of an image that is an atom: what follows `keimeno:`; undefined for an image. */
function computedTarget(image: Token): string | undefined {
  const src = String(image.attrGet('src') ?? '');
  return src.startsWith(STANZA_ATOM) ? src : undefined;
}

/**
 * The address of a link or an image as reading it from a file gives it: `"`, `|`, `\\` and the like
 * are percent-encoded (B-517).
 */
export const normalizeHref = (href: string): string => markdown.normalizeLink(href);

/** The alt text of an image as plain text, as Markdown renders it. */
function altText(image: Token): string {
  const text = (tokens: readonly Token[]): string =>
    tokens
      .map((child) => {
        if (child.type === 'image') return text(child.children ?? []);
        if (child.type === 'softbreak' || child.type === 'hardbreak') return ' ';
        return child.type === 'text' ||
          child.type === 'text_special' ||
          child.type === 'code_inline'
          ? child.content
          : '';
      })
      .join('');
  return text(image.children ?? []);
}

/** The first word of a fence's info string: its language or `keimeno-` kind. */
const fenceLanguage = (token: Token): string => token.info.trim().split(/\s+/)[0] ?? '';

/**
 * A top-level ` ```mermaid ` fence (ADR 0104): a figure drawn from its source, kept exactly. Its
 * alt text comes from the annotation, since a fence has no brackets for it.
 */
function diagramOf(state: State, token: Token): Figure {
  if (token.info.trim() !== MERMAID_LANGUAGE) {
    report(
      state,
      'warning',
      'fence-info-ignored',
      `Ignored "${token.info.trim().slice(MERMAID_LANGUAGE.length).trim()}" after the fence language.`,
      token,
    );
  }
  return { type: 'figure', mermaid: token.content.replace(/\n$/, ''), alt: '' };
}

function figureOf(state: State, image: Token, block: Token): Figure {
  if (image.attrGet('title') !== null) {
    report(state, 'warning', 'image-title-unsupported', 'Image titles are not supported.', block);
  }
  return { type: 'figure', src: String(image.attrGet('src') ?? ''), alt: altText(image) };
}

function annotate(
  state: State,
  block: Block,
  pending: { annotation: Annotation; token: Token },
): Block {
  const { token } = pending;
  const { recordType, set, form, records, body, title, ...rest } = pending.annotation;
  const annotated = annotateBlock(state, block, { annotation: rest, token });
  if (records !== undefined || body !== undefined || title !== undefined) {
    // What a heading says of the headings below it (ADR 0176).
    if (annotated.type !== 'heading' || records === undefined) {
      report(
        state,
        'warning',
        'records-not-heading',
        records === undefined
          ? 'body="…" and title="…" name the fields for the text and the title of records; give the heading records="…" too.'
          : 'records="…" makes the headings below a heading records, so it applies to headings only.',
        token,
      );
      return annotated;
    }
    return {
      ...annotated,
      records: {
        type: records,
        ...(set !== undefined ? { set } : {}),
        ...(body !== undefined ? { body } : {}),
        ...(title !== undefined ? { title } : {}),
      },
    };
  }
  if (recordType === undefined && form === undefined && set === undefined) return annotated;
  if (annotated.type !== 'table') {
    report(state, 'warning', 'type-not-table', 'A record type applies to tables only.', token);
    return annotated;
  }
  // A set is of the rows of a typed table (ADR 0151).
  if (set !== undefined && recordType === undefined) {
    report(
      state,
      'warning',
      'set-without-type',
      `set="${set}" names the set of the rows of a typed table; give the table type="…" too.`,
      token,
    );
  }
  return {
    ...annotated,
    ...(recordType !== undefined ? { recordType } : {}),
    ...(recordType !== undefined && set !== undefined ? { set } : {}),
    ...(form !== undefined ? { form } : {}),
  };
}

function annotateBlock(
  state: State,
  block: Block,
  pending: { annotation: Annotation; token: Token },
): Block {
  const { token } = pending;
  const { size, decorative, alt, ...annotation } = pending.annotation;
  if (block.type === 'figure') {
    if (annotation.widths !== undefined) {
      report(state, 'warning', 'widths-not-table', 'Widths apply to tables only.', token);
    }
    const diagram = isDiagram(block);
    if (alt !== undefined && !diagram) {
      report(
        state,
        'warning',
        'alt-not-diagram',
        'The alt text of an image is the text in its brackets; "alt" is for diagrams.',
        token,
      );
    }
    return {
      ...identify(block, annotation),
      ...(size !== undefined ? { size } : {}),
      ...(decorative !== undefined ? { decorative } : {}),
      ...(alt !== undefined && diagram ? { alt } : {}),
    };
  }
  if (size !== undefined || decorative !== undefined || alt !== undefined) {
    report(
      state,
      'warning',
      'annotation-not-figure',
      'Size, decorative and alt apply to figures only.',
      token,
    );
  }
  const aligned = withMarkedRows(
    state,
    withFill(state, withAlign(state, block, annotation.align, token), annotation.fill, token),
    annotation,
    token,
  );
  if (annotation.widths === undefined) return identify(aligned, annotation);
  if (aligned.type !== 'table') {
    report(state, 'warning', 'widths-not-table', 'Widths apply to tables only.', token);
    return identify(aligned, annotation);
  }
  if (annotation.widths.length !== aligned.header.length) {
    report(
      state,
      'warning',
      'widths-mismatch',
      'The number of widths differs from the number of columns.',
      token,
    );
    return identify(aligned, annotation);
  }
  return { ...identify(aligned, annotation), widths: annotation.widths };
}

/**
 * A table with the alignment of its annotation (ADR 0154), which comes before the markers of its
 * delimiter row; a block that is no table, or a count that is not the count of columns, is
 * reported and the alignment left out.
 */
function withAlign(
  state: State,
  block: Block,
  align: readonly ColumnAlign[] | undefined,
  token: Token,
): Block {
  if (align === undefined) return block;
  if (block.type !== 'table') {
    report(state, 'warning', 'align-not-table', 'Align applies to tables only.', token);
    return block;
  }
  if (align.length !== block.header.length) {
    report(
      state,
      'warning',
      'align-mismatch',
      'The number of words of align differs from the number of columns.',
      token,
    );
    return block;
  }
  return { ...block, align };
}

/**
 * A table with the columns its annotation leaves to fill in by hand (ADR 0172); a block that is no
 * table, or a count that is not the count of columns, is reported and the words left out.
 */
function withFill(
  state: State,
  block: Block,
  fill: readonly ColumnFill[] | undefined,
  token: Token,
): Block {
  if (fill === undefined) return block;
  if (block.type !== 'table') {
    report(state, 'warning', 'fill-not-table', 'Fill applies to tables only.', token);
    return block;
  }
  if (fill.length !== block.header.length) {
    report(
      state,
      'warning',
      'fill-mismatch',
      'The number of words of fill differs from the number of columns.',
      token,
    );
    return block;
  }
  return fill.every((each) => each === 'none') ? block : { ...block, fill };
}

/** A table with the group rows and the footer row its annotation says it has (ADR 0184). */
function withMarkedRows(
  state: State,
  block: Block,
  { groupRows, footerRow }: Annotation,
  token: Token,
): Block {
  if (groupRows === undefined && footerRow === undefined) return block;
  if (block.type !== 'table') {
    report(
      state,
      'warning',
      'marked-rows-not-table',
      'Group rows and a footer row apply to tables only.',
      token,
    );
    return block;
  }
  return {
    ...block,
    ...(groupRows !== undefined ? { groupRows } : {}),
    ...(footerRow !== undefined ? { footerRow } : {}),
  };
}

function parseList(state: State, open: Token): Block {
  const kind = open.type === 'bullet_list_open' ? 'bulleted' : 'numbered';
  const start = open.attrGet('start');
  if (start !== null && Number(start) !== 1) {
    report(
      state,
      'warning',
      'list-start-unsupported',
      'List start numbers are not supported.',
      open,
    );
  }
  state.pos += 1;
  const items: ListItem[] = [];
  while (state.tokens[state.pos]?.type === 'list_item_open') {
    state.pos += 1;
    items.push({ blocks: parseBlocks(state, 'list_item_close', false).filter(isListItemBlock) });
  }
  state.pos += 1; // the list's closing token
  return { type: 'list', kind, items };
}

function parseTable(state: State): Block {
  state.pos += 1;
  const header: TableCell[][] = [];
  const rows: TableCell[][] = [];
  let inHead = false;
  let current: TableCell[] | undefined;
  const markers: ColumnAlign[] = [];

  while (state.pos < state.tokens.length) {
    const token = state.tokens[state.pos];
    state.pos += 1;
    if (token === undefined || token.type === 'table_close') break;
    switch (token.type) {
      case 'thead_open':
        inHead = true;
        break;
      case 'thead_close':
        inHead = false;
        break;
      case 'tr_open':
        current = [];
        break;
      case 'tr_close':
        if (current !== undefined) (inHead ? header : rows).push(current);
        current = undefined;
        break;
      case 'th_open':
      case 'td_open':
        if (inHead) markers.push(markerOf(String(token.attrGet('style') ?? '')));
        current?.push(plainCell(inlineRuns(state, state.tokens[state.pos], token)));
        state.pos += 2; // the inline token and the cell's closing token
        break;
    }
  }

  const columns = header[0]?.length ?? 0;
  // The Markdown parser already drops cells beyond the header, as GitHub does.
  const fit = (row: TableCell[]): TableCell[] =>
    Array.from({ length: columns }, (_, i) => row[i] ?? plainCell([]));
  // The markers of the delimiter row (`---:`) are read into the alignment, which the formatter
  // writes in the annotation (ADR 0154).
  const align = markers.length === columns && markers.some((each) => each !== 'default');
  return {
    type: 'table',
    header: fit(header[0] ?? []),
    rows: rows.map(fit),
    ...(align ? { align: markers } : {}),
  };
}

function fenceBlock(state: State, token: Token): Block {
  const [first = '', ...rest] = token.info.trim().split(/\s+/);
  const text = token.content.replace(/\n$/, '');
  if (rest.length > 0) {
    report(
      state,
      'warning',
      'fence-info-ignored',
      `Ignored "${rest.join(' ')}" after the fence language.`,
      token,
    );
  }
  if (first === 'keimeno-table') return parseStanzaTable(state, token, text);
  if (first.startsWith('keimeno-')) {
    const kind = first.slice('keimeno-'.length);
    if (kind === '')
      report(state, 'error', 'keimeno-block-kind-missing', 'A keimeno block needs a kind.', token);
    return { type: 'stanza', kind, text };
  }
  return first === '' ? { type: 'code', text } : { type: 'code', language: first, text };
}

const isPlainBulletList = (block: Block | undefined): block is List =>
  block?.type === 'list' &&
  block.kind === 'bulleted' &&
  block.id === undefined &&
  block.style === undefined;

function cellOf(state: State, fence: Token, blocks: readonly ListItemBlock[]): TableCell {
  // A break has no meaning in a cell (ADR 0117): it is left out, with a warning.
  if (blocks.some((block) => block.type === 'break')) {
    report(
      state,
      'warning',
      'break-in-cell',
      'A table cell has no breaks; the break is left out.',
      fence,
    );
  }
  const others = blocks.filter((block) => block.type !== 'break');
  const kept = others.filter(
    (block): block is CellBlock => block.type === 'paragraph' || block.type === 'list',
  );
  if (kept.length < others.length) {
    report(
      state,
      'error',
      'table-cell-block',
      'A table cell holds paragraphs and lists only.',
      fence,
    );
  }
  return { blocks: kept };
}

/**
 * The body of a `keimeno-table` (ADR 0048): a bullet list of rows, each a bullet list of cells, each
 * cell holding blocks. The first row is the header. The levels count by position, so a list in a
 * cell does not clash with the rows and cells. Rows of different length are left for the checks of
 * the document to report.
 */
function parseStanzaTable(state: State, fence: Token, text: string): Block {
  const body: State = {
    tokens: markdown.parse(text, {}),
    pos: 0,
    diagnostics: state.diagnostics,
    lineOffset: state.lineOffset + (fence.map?.[0] ?? 0) + 1,
  };
  const invalid = (message: string): Block => {
    report(state, 'error', 'invalid-table-body', message, fence);
    return { type: 'table', header: [], rows: [] };
  };
  const [rowList, ...others] = parseBlocks(body, undefined, false);
  if (!isPlainBulletList(rowList) || others.length > 0) {
    return invalid(
      'The body of a keimeno-table must be one bullet list of rows, as in "- - first cell".',
    );
  }
  const rows: TableCell[][] = [];
  for (const [index, row] of rowList.items.entries()) {
    const [cells, ...more] = row.blocks;
    if (!isPlainBulletList(cells) || more.length > 0) {
      return invalid(
        `Row ${String(index + 1)} of a keimeno-table must be a bullet list of cells, as in "- - first cell".`,
      );
    }
    rows.push(cells.items.map((item) => cellOf(state, fence, item.blocks)));
  }
  const [header = [], ...rest] = rows;
  return { type: 'table', header, rows: rest };
}

function inlineRuns(
  state: State,
  token: Token | undefined,
  block: Token,
  imageReported = false,
): readonly Inline[] {
  const runs: Inline[] = [];
  const marks: Mark[] = [];
  const add = (text: string, extra?: Mark): void => {
    runs.push({ type: 'text', text, marks: extra === undefined ? [...marks] : [...marks, extra] });
  };
  const pop = (type: Mark['type']): void => {
    const index = marks.map((m) => m.type).lastIndexOf(type);
    if (index !== -1) marks.splice(index, 1);
  };

  for (const child of token?.children ?? []) {
    switch (child.type) {
      case 'text':
      case 'text_special':
        add(child.content);
        break;
      case 'code_inline':
        add(child.content, { type: 'code' });
        break;
      case 'softbreak':
        add(' ');
        break;
      case 'hardbreak':
        report(
          state,
          'warning',
          'hard-break-unsupported',
          'Hard line breaks are not supported; replaced by a space.',
          block,
        );
        add(' ');
        break;
      case 'strong_open':
        marks.push({ type: 'strong' });
        break;
      case 'em_open':
        marks.push({ type: 'emphasis' });
        break;
      case 'strong_close':
        pop('strong');
        break;
      case 'em_close':
        pop('emphasis');
        break;
      case 'link_open':
        marks.push({ type: 'link', href: String(child.attrGet('href') ?? '') });
        if (child.attrGet('title') !== null) {
          report(
            state,
            'warning',
            'link-title-unsupported',
            'Link titles are not supported.',
            block,
          );
        }
        break;
      case 'link_close':
        pop('link');
        break;
      case 'image': {
        const atom = computedTarget(child);
        const id = atom?.startsWith(NUMBER_ATOM) === true ? atom.slice(NUMBER_ATOM.length) : '';
        if (atom !== undefined && isNodeId(id)) {
          // The number of a figure or table (ADR 0102); the label only names it.
          runs.push({ type: 'number', target: id, label: altText(child), marks: [...marks] });
          break;
        }
        const shown =
          atom === undefined ? undefined : parsePropertyAtom(atom.slice(STANZA_ATOM.length));
        if (shown !== undefined) {
          // A property of this document or of a target (ADR 0178); the label only names it.
          runs.push({ type: 'property', ...shown, label: altText(child), marks: [...marks] });
          break;
        }
        if (atom !== undefined) {
          report(
            state,
            'warning',
            'computed-value-unsupported',
            `"${atom}" is not a value Stanza computes yet; the text in brackets is kept.`,
            block,
          );
          add(altText(child));
          break;
        }
        if (!imageReported) {
          report(
            state,
            'warning',
            'image-unsupported',
            'An image within text is not supported; the alt text is kept. A figure is an image alone in a paragraph.',
            block,
          );
        }
        add(altText(child));
        break;
      }
      case 'html_inline':
        inlineHtml(state, child, block, marks);
        break;
      default:
        report(
          state,
          'warning',
          'unsupported-inline',
          `Unsupported inline "${child.type}".`,
          block,
        );
    }
  }
  return normalizeInlines(runs);
}

/**
 * `<strong>` and `<em>` are how the serializer writes emphasis that `*` delimiters cannot express;
 * `<sub>` and `<sup>` are the one form of subscript and superscript (ADR 0213).
 */
const MARK_TAGS: Record<string, { open: Mark; type: Mark['type'] } | undefined> = {
  '<strong>': { open: { type: 'strong' }, type: 'strong' },
  '<em>': { open: { type: 'emphasis' }, type: 'emphasis' },
  '<sub>': { open: { type: 'subscript' }, type: 'subscript' },
  '<sup>': { open: { type: 'superscript' }, type: 'superscript' },
};
const CLOSING_TAGS: Record<string, Mark['type'] | undefined> = {
  '</span>': 'style',
  '</strong>': 'strong',
  '</em>': 'emphasis',
  '</sub>': 'subscript',
  '</sup>': 'superscript',
};

function inlineHtml(state: State, child: Token, block: Token, marks: Mark[]): void {
  const open = SPAN_OPEN.exec(child.content)?.[1];
  const tag = MARK_TAGS[child.content];
  const closing = CLOSING_TAGS[child.content];
  if (open !== undefined && isStyleName(open)) {
    marks.push({ type: 'style', name: open });
  } else if (
    tag !== undefined &&
    isScriptMark(tag.type) &&
    marks.some((mark) => isScriptMark(mark.type) && mark.type !== tag.type)
  ) {
    report(
      state,
      'warning',
      'nested-script',
      `Text is subscript or superscript, not one inside the other; the inner ${child.content} is dropped.`,
      block,
    );
  } else if (tag !== undefined) {
    marks.push(tag.open);
  } else if (closing !== undefined) {
    const index = marks.map((m) => m.type).lastIndexOf(closing);
    if (index !== -1) marks.splice(index, 1);
  } else {
    report(
      state,
      'warning',
      'inline-html-unsupported',
      `Unsupported inline HTML ${child.content}.`,
      block,
    );
  }
}

/**
 * Reads the inline content of one block written in the given context. The serializer uses this to
 * check that what it wrote reads back unchanged.
 */
export function parseInlineText(
  text: string,
  context: 'paragraph' | 'heading' | 'cell',
): readonly Inline[] | undefined {
  const source =
    context === 'heading' ? `# ${text}` : context === 'cell' ? `| h |\n| --- |\n| ${text} |` : text;
  const state: State = {
    tokens: markdown.parse(source, {}),
    pos: 0,
    diagnostics: [],
    lineOffset: 0,
  };
  const block = parseBlocks(state, undefined, true)[0];
  if (block?.type === 'heading' || block?.type === 'paragraph') return block.content;
  return block?.type === 'table' && block.rows[0]?.[0] !== undefined
    ? plainCellInlines(block.rows[0][0])
    : undefined;
}

/** The alignment that markdown-it gives a cell of a pipe table, as `text-align:right`. */
function markerOf(style: string | null): ColumnAlign {
  const found = /text-align:\s*(left|center|right)/u.exec(style ?? '')?.[1];
  return found === 'left' || found === 'center' || found === 'right' ? found : 'default';
}

/** The first line of a GitHub alert, `[!WARNING]`, and what follows it on the next lines. */
const ALERT = /^\[!([A-Za-z]+)\][ \t]*(?:\n|$)/u;

/** Whether the inline token of a block quote's first paragraph starts with an alert's kind. */
function isAlert(inline: Token | undefined): boolean {
  if (inline?.type !== 'inline') return false;
  const kind = ALERT.exec(inline.content)?.[1]?.toLowerCase();
  return NOTE_KINDS.some((each) => each === kind);
}

/**
 * A block quote whose first line is `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or
 * `[!CAUTION]`, at `state.pos`, as a note (ADR 0157): its paragraphs and lists, with the marker
 * taken off. Any other block in it is reported and kept after the note, so nothing is lost. Not a
 * note: undefined, and nothing is read.
 */
function parseNote(state: State): { note: Note; after: Block[] } | undefined {
  const open = state.tokens[state.pos];
  const paragraph = state.tokens[state.pos + 1];
  const inline = state.tokens[state.pos + 2];
  if (paragraph?.type !== 'paragraph_open' || inline?.type !== 'inline' || open === undefined) {
    return undefined;
  }
  const found = ALERT.exec(inline.content);
  const kind = NOTE_KINDS.find((each) => each === found?.[1]?.toLowerCase());
  if (found === null || kind === undefined) return undefined;
  // The marker goes from the paragraph: its text, and the line break after it.
  inline.content = inline.content.slice(found[0].length);
  const children = [...(inline.children ?? [])];
  const first = children[0];
  if (first?.type === 'text' && ALERT.test(first.content)) {
    first.content = first.content.replace(/^\[![A-Za-z]+\][ \t]*/u, '');
    if (first.content === '') children.shift();
    if (children[0]?.type === 'softbreak' || children[0]?.type === 'hardbreak') children.shift();
  }
  inline.children = children;
  state.pos += 1;
  const inner = parseBlocks(state, 'blockquote_close', false);
  const blocks: CellBlock[] = [];
  const after: Block[] = [];
  for (const block of inner) {
    if (block.type === 'paragraph' && block.content.length === 0) continue;
    if (block.type === 'paragraph' || block.type === 'list') blocks.push(block);
    else after.push(block);
  }
  if (after.length > 0) {
    report(
      state,
      'warning',
      'note-content',
      'A note holds paragraphs and lists; the other blocks in it are put after it.',
      open,
    );
  }
  return { note: { type: 'note', kind, blocks }, after };
}
