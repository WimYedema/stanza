import {
  BODY_STYLE,
  CAPTION_STYLE,
  CODE_STYLE,
  DEFAULT_BREAK_STYLE,
  FIGURE_STYLE,
  LIST_STYLES,
  RESERVED_TABLE_STYLE,
  TOC_STANZA_KIND,
  captionStyle,
  defaultHeadingStyle,
  drawnText,
  shownNumberText,
  figureCaptionHeightPt,
  diagramLayout,
  figureLayout,
  isDiagram,
  inlineText,
  isNodeId,
  resolveParagraphStyle,
  parseReferenceLink,
  parseRowTarget,
  resolveLink,
  type LinkSchemes,
  resolveBreakStyle,
  resolveCellStyle,
  resolveNoteStyle,
  resolveTableStyle,
  rowLook,
  tableRowKinds,
  isSpaceToFill,
  DEFAULT_FILL_HEIGHT_PT,
  type Block,
  type ColumnAlign,
  type Break,
  type CodeBlock,
  type CaptionKind,
  type CaptionNumber,
  type NumberText,
  type CaptionNumbers,
  type Diagnostic,
  type DiagramFigure,
  type DiagramPicture,
  type ImageFigure,
  type Heading,
  type ImageAsset,
  type Inline,
  type LinkMark,
  type List,
  type ListItemBlock,
  type NodeId,
  type PageTemplate,
  type Note,
  type Paragraph as ParagraphBlock,
  type StyleName,
  type Stylesheet,
  type Table as TableBlock,
  type TableCell as TableCellBlock,
  labelColumn,
  labelShare,
  leadInRuns,
} from '@stanza/core';
import {
  AlignmentType,
  Bookmark,
  ExternalHyperlink,
  ImageRun,
  InternalHyperlink,
  Paragraph,
  ShadingType,
  Tab,
  Table,
  TableCell,
  TableLayoutType,
  TableOfContents,
  TableRow,
  VerticalMergeType,
  HeightRule,
  TextRun,
  WidthType,
  type ParagraphChild,
} from 'docx';
import { bookmarkName, rowBookmarkName, tocBookmarkName } from './bookmark-name.js';
import { colorHex } from './docx-props.js';
import { LIST_IDENTIFIERS, entryField } from './fields.js';
import { MAX_LIST_LEVEL, type ListNumbering } from './list-numbering.js';
import type { PageGeometry } from './page.js';
import type { RunContext, RunStyles } from './run-styles.js';
import { wordStyleId, wordStyleName } from './style-ids.js';
import type { GroupRowFormat, GroupRowStyles } from './group-rows.js';
import { noteFrameStyleId } from './table-styles.js';
import { buildToc } from './toc.js';

export interface BuildContext {
  readonly linkSchemes: LinkSchemes;
  readonly stylesheet: Stylesheet;
  readonly page: PageGeometry;
  /** The page template of the body, which sets the room a figure has. */
  readonly template: PageTemplate;
  /** The image of a figure by its `src`, as the project loaded it; undefined when it did not. */
  readonly figureImage: (src: string) => ImageAsset | undefined;
  /** The stored picture of a diagram by its ID (ADR 0104); undefined when there is none. */
  readonly diagramPicture: (id: NodeId) => DiagramPicture | undefined;
  readonly runs: RunStyles;
  readonly lists: ListNumbering;
  readonly groupRows: GroupRowStyles;
  /** The number of each top-level block, as `numberHeadings` gives them. */
  readonly headingLabels: readonly (string | undefined)[];
  /** The numbers of the captioned figures and tables (ADR 0102). */
  readonly captions: CaptionNumbers;
  /**
   * What a reference with computed text shows for each target with a number: "Figure 3", or "2.3"
   * for a numbered heading (ADRs 0102, 0133).
   */
  readonly numbers: ReadonlyMap<NodeId, NumberText>;
  /**
   * The kinds of caption that a list with page numbers lists, whose captions get the hidden entry
   * field the list is built from (ADR 0103).
   */
  readonly listed: ReadonlySet<CaptionKind>;
  /**
   * The blocks that a table of contents or a list with page numbers links to, which get a second
   * bookmark for its entries (ADR 0141).
   */
  readonly tocTargets: ReadonlySet<NodeId>;
  readonly diagnostics: Diagnostic[];
  /** The blocks of the other documents of the project that a reference may point at. */
  readonly otherTargets: ReadonlyMap<string, ReferenceFile>;
  /**
   * The rows of the tables of record types that a reference points at, by the table's ID: the key
   * of each row by its index (ADR 0121). Each gets a bookmark on its first cell.
   */
  readonly referredRows: ReadonlyMap<string, ReadonlyMap<number, string>>;
}

/** Where a block of another document is: the DOCX file of its document, relative to this one. */
export interface ReferenceFile {
  readonly href: string;
  /** False when that document is not built, so the file will not be there. */
  readonly built: boolean;
}

interface ListPosition {
  readonly reference: string;
  readonly level: number;
  readonly instance: number;
}

/** The text of a run, with tab characters written as Word tabs. */
function textChildren(text: string): (string | Tab)[] {
  return text.split('\t').flatMap((part, index) => (index === 0 ? [part] : [new Tab(), part]));
}

function linkOf(inline: Inline | undefined): LinkMark | undefined {
  return inline?.marks.find((mark): mark is LinkMark => mark.type === 'link');
}

function inlineChildren(
  content: readonly Inline[],
  style: StyleName,
  context: BuildContext,
  runContext?: RunContext,
  takesLeadIn = true,
): ParagraphChild[] {
  const children: ParagraphChild[] = [];
  // The strong text at the start is the lead-in, in a style that has them (ADR 0189).
  const leadIn = takesLeadIn ? leadInRuns(content) : 0;
  let index = 0;
  while (index < content.length) {
    const atom = content[index];
    if (atom?.type === 'number') {
      // "Figure 3" or "2.3" as a link to the bookmark of its target (ADRs 0102, 0133, 0009). The
      // checks have seen that the target is in this document and has a number.
      // In lower case inside a sentence, from the text before it (ADR 0136).
      const found = context.numbers.get(atom.target);
      const number =
        found === undefined
          ? atom.label
          : shownNumberText(found, drawnText(content.slice(0, index), context.numbers));
      const marks = atom.marks.filter((mark) => mark.type !== 'link' && mark.type !== 'code');
      children.push(
        new InternalHyperlink({
          anchor: bookmarkName(atom.target),
          children: [
            new TextRun({
              children: textChildren(number),
              ...context.runs.format(style, marks, runContext, index < leadIn),
            }),
          ],
        }),
      );
      index += 1;
      continue;
    }
    const link = linkOf(atom);
    const reference = link === undefined ? undefined : parseReferenceLink(link.href);
    const target = reference?.target;
    // Consecutive runs that share a link target belong to one hyperlink.
    let end = index + 1;
    while (link !== undefined && linkOf(content[end])?.href === link.href) end += 1;
    const runs = content.slice(index, end).map(
      (inline, offset) =>
        new TextRun({
          children: textChildren(inlineText(inline)),
          ...context.runs.format(style, inline.marks, runContext, index + offset < leadIn),
        }),
    );
    if (link === undefined) children.push(...runs);
    else if (target !== undefined && (isNodeId(target) || parseRowTarget(target) !== undefined)) {
      // A row is a bookmark of its own, in the document of its table (ADR 0121).
      const row = parseRowTarget(target);
      const anchor =
        row === undefined ? bookmarkName(target as NodeId) : rowBookmarkName(row.table, row.key);
      const other = context.otherTargets.get(row?.table ?? target);
      if (other === undefined) {
        // The validation has seen that the block is there, and every block with an ID has a bookmark.
        children.push(new InternalHyperlink({ anchor, children: runs }));
      } else {
        if (!other.built) {
          const text = content.slice(index, end).map(inlineText).join('');
          context.diagnostics.push({
            severity: 'warning',
            code: 'reference-to-unbuilt-document',
            message: `The reference "${text}" points at a document that is not built, so its link has no file to go to.`,
          });
        }
        children.push(new ExternalHyperlink({ link: `${other.href}#${anchor}`, children: runs }));
      }
    } else if (reference !== undefined && reference.file !== '') {
      const file = context.otherTargets.get(link.href);
      if (file === undefined) {
        context.diagnostics.push({
          severity: 'error',
          code: 'missing-linked-document',
          message: `The link "${link.href}" has no resolved document output.`,
        });
      } else {
        if (!file.built)
          context.diagnostics.push({
            severity: 'warning',
            code: 'reference-to-unbuilt-document',
            message: `The link "${link.href}" points at a document that is not built.`,
          });
        children.push(new ExternalHyperlink({ link: file.href, children: runs }));
      }
    } else {
      const target = resolveLink(link.href, context.linkSchemes);
      if (!target.ok)
        context.diagnostics.push({ severity: 'error', code: target.code, message: target.message });
      else children.push(new ExternalHyperlink({ link: target.href, children: runs }));
    }
    index = end;
  }
  return children;
}

function paragraphOf(
  style: StyleName,
  ids: readonly NodeId[],
  children: ParagraphChild[],
  context: BuildContext,
  numbering?: ListPosition,
): Paragraph {
  return new Paragraph({
    style: wordStyleId(style),
    children: inBookmarks(ids, children, context),
    ...(numbering !== undefined ? { numbering: { ...numbering, custom: true } } : {}),
  });
}

/** The first ID is the outermost bookmark. */
function inBookmarks(
  ids: readonly NodeId[],
  children: ParagraphChild[],
  context: BuildContext,
): ParagraphChild[] {
  return inNamedBookmarks(blockBookmarks(ids, context), children);
}

/** The bookmarks of blocks: each its own, and the one of the entries that list it (ADR 0141). */
function blockBookmarks(ids: readonly NodeId[], context: BuildContext): string[] {
  return ids.flatMap((id) =>
    context.tocTargets.has(id) ? [bookmarkName(id), tocBookmarkName(id)] : [bookmarkName(id)],
  );
}

/** The first name is the outermost bookmark. */
function inNamedBookmarks(names: readonly string[], children: ParagraphChild[]): ParagraphChild[] {
  return names.reduceRight<ParagraphChild[]>(
    (inner, name) => [new Bookmark({ id: name, children: inner })],
    children,
  );
}

const idsOf = (block: { readonly id?: NodeId }): NodeId[] =>
  block.id === undefined ? [] : [block.id];

function textBlock(
  block: Heading | ParagraphBlock,
  label: string | undefined,
  context: BuildContext,
): Paragraph {
  const style =
    block.style ?? (block.type === 'heading' ? defaultHeadingStyle(block.level) : BODY_STYLE);
  const content = inlineChildren(block.content, style, context);
  // The number is literal text, not a Word field, and the heading's style formats it.
  const children = label === undefined ? content : [new TextRun(`${label} `), ...content];
  return paragraphOf(style, idsOf(block), children, context);
}

/** Pixels at 96 per inch, which the library takes for the size of an image. */
const pixels = (pt: number): number => (pt * 96) / 72;

/**
 * The caption of a figure or a table (ADR 0102): a paragraph of the style `caption` with the label
 * and the number as text, not a field, then the text of the caption. Its lines stay together.
 */
function captionParagraph(
  caption: readonly Inline[],
  number: CaptionNumber,
  keepWithNext: boolean,
  context: BuildContext,
): Paragraph {
  const entry = context.listed.has(number.kind)
    ? entryField(number.prefix + drawnText(caption, context.numbers), LIST_IDENTIFIERS[number.kind])
    : [];
  return new Paragraph({
    style: wordStyleId(CAPTION_STYLE),
    keepLines: true,
    ...(keepWithNext ? { keepNext: true } : {}),
    children: [
      new TextRun(number.prefix),
      ...inlineChildren(caption, CAPTION_STYLE, context),
      ...entry,
    ],
  });
}

/**
 * A block with its caption above or below it, as the stylesheet says (ADR 0102). What comes first
 * keeps with the next, so that Word keeps the block and its caption on one page (spike 219).
 */
function withCaption(
  block: (keepWithNext: boolean) => Child,
  caption: readonly Inline[] | undefined,
  number: CaptionNumber | undefined,
  context: BuildContext,
): Child[] {
  if (caption === undefined || number === undefined) return [block(false)];
  const above = captionStyle(context.stylesheet, number.kind).position === 'above';
  return above
    ? [captionParagraph(caption, number, true, context), block(false)]
    : [block(true), below(captionParagraph(caption, number, false, context))];
}

/**
 * The image paragraph of a figure (ADR 0102): its style, the bookmark of its ID, and the picture
 * inline at the size of `figureLayout`. An image that was not loaded is reported, since the
 * project reads the images and the exporter cannot.
 */
function figureParagraph(
  block: ImageFigure,
  context: BuildContext,
  number: CaptionNumber | undefined,
): Child[] {
  const asset = context.figureImage(block.src);
  if (asset === undefined) {
    context.diagnostics.push({
      severity: 'error',
      code: 'image-not-found',
      message: `The image "${block.src}" was not loaded with the document.`,
      ...(block.id !== undefined ? { nodeId: block.id } : {}),
    });
    return [];
  }
  const style = block.style ?? FIGURE_STYLE;
  const caption = number === undefined ? undefined : block.caption;
  const layout = figureLayout(
    block,
    asset,
    context.template,
    resolveParagraphStyle(context.stylesheet, style),
    figureCaptionHeightPt(
      caption,
      number?.prefix ?? '',
      context.template,
      context.stylesheet,
      context.numbers,
    ),
  );
  const name = block.src.slice(block.src.lastIndexOf('/') + 1);
  const picture = new ImageRun({
    type: asset.format === 'png' ? 'png' : 'jpg',
    data: asset.bytes,
    transformation: { width: pixels(layout.widthPt), height: pixels(layout.heightPt) },
    altText: { name, description: block.decorative === true ? '' : block.alt, title: '' },
  });
  return withCaption(
    (keepNext) =>
      new Paragraph({
        style: wordStyleId(style),
        children: inBookmarks(idsOf(block), [picture], context),
        ...(keepNext ? { keepNext: true } : {}),
      }),
    caption,
    number,
    context,
  );
}

/**
 * The picture paragraph of a diagram (ADR 0104): as a figure's, with the stored SVG and its PNG
 * for Word processors that cannot draw SVG, at the size of `diagramLayout`.
 */
function diagramParagraph(
  block: DiagramFigure,
  context: BuildContext,
  number: CaptionNumber | undefined,
): Child[] {
  const picture = block.id === undefined ? undefined : context.diagramPicture(block.id);
  if (picture === undefined) {
    context.diagnostics.push({
      severity: 'error',
      code: 'diagram-missing',
      message: 'The picture of the diagram was not loaded with the document.',
      ...(block.id !== undefined ? { nodeId: block.id } : {}),
    });
    return [];
  }
  const style = block.style ?? FIGURE_STYLE;
  const caption = number === undefined ? undefined : block.caption;
  const layout = diagramLayout(
    block,
    picture,
    context.template,
    resolveParagraphStyle(context.stylesheet, style),
    figureCaptionHeightPt(
      caption,
      number?.prefix ?? '',
      context.template,
      context.stylesheet,
      context.numbers,
    ),
  );
  const transformation = { width: pixels(layout.widthPt), height: pixels(layout.heightPt) };
  const run = new ImageRun({
    type: 'svg',
    data: picture.svg,
    fallback: { type: 'png', data: picture.png.bytes },
    transformation,
    altText: {
      name: `${block.id ?? 'diagram'}.svg`,
      description: block.decorative === true ? '' : block.alt,
      title: '',
    },
  });
  return withCaption(
    (keepNext) =>
      new Paragraph({
        style: wordStyleId(style),
        children: inBookmarks(idsOf(block), [run], context),
        ...(keepNext ? { keepNext: true } : {}),
      }),
    caption,
    number,
    context,
  );
}

interface ItemPosition {
  readonly listStyle: StyleName;
  readonly level: number;
}

/** A paragraph that continues a list item: the style indented under the text of the item. */
function inItem(
  style: StyleName,
  ids: readonly NodeId[],
  children: ParagraphChild[],
  item: ItemPosition,
  context: BuildContext,
): Paragraph {
  return new Paragraph({
    style: context.lists.continuationStyle(style, item.listStyle, item.level),
    children: inBookmarks(ids, children, context),
  });
}

function codeBlock(block: CodeBlock, context: BuildContext, item?: ItemPosition): Paragraph {
  const style = block.style ?? CODE_STYLE;
  const runs = block.text
    .split('\n')
    .map(
      (line, index) =>
        new TextRun({ children: textChildren(line), ...(index > 0 ? { break: 1 } : {}) }),
    );
  return item === undefined
    ? paragraphOf(style, idsOf(block), runs, context)
    : inItem(style, idsOf(block), runs, item, context);
}

/**
 * A break (ADR 0117): an empty paragraph in its break style, which gives its line and its rule,
 * with the style's text in it, such as ⁂.
 */
function breakParagraph(block: Break, context: BuildContext, item?: ItemPosition): Paragraph {
  const style = block.style ?? DEFAULT_BREAK_STYLE;
  const text = resolveBreakStyle(context.stylesheet, style)?.text;
  const runs = text === undefined ? [] : [new TextRun({ children: textChildren(text) })];
  return item === undefined
    ? paragraphOf(style, idsOf(block), runs, context)
    : inItem(style, idsOf(block), runs, item, context);
}

function unsupported(block: Block | ListItemBlock, path: string, context: BuildContext): void {
  context.diagnostics.push({
    severity: 'error',
    code: 'docx-unsupported-block',
    message: `The DOCX export does not support ${block.type} blocks${path.includes('.items[') ? ' in list items' : ''} yet.`,
    path,
    ...(block.id !== undefined ? { nodeId: block.id } : {}),
  });
}

interface Parent {
  readonly reference: string;
  readonly instance: number;
}

/**
 * Maps a list to numbered paragraphs. Nested lists use the next level, and share the Word list of
 * their parent when they have the same kind of marker. The ID of the list goes on its first paragraph.
 */
function buildList(
  list: List,
  level: number,
  parent: Parent | undefined,
  path: string,
  context: BuildContext,
): (Paragraph | Table)[] {
  if (level > MAX_LIST_LEVEL) {
    context.diagnostics.push({
      severity: 'error',
      code: 'docx-list-too-deep',
      message: `Word supports ${String(MAX_LIST_LEVEL + 1)} list levels.`,
      path,
      ...(list.id !== undefined ? { nodeId: list.id } : {}),
    });
    return [];
  }
  const style = list.style ?? LIST_STYLES[list.kind];
  const reference = context.lists.reference(style, list.kind);
  const instance = parent?.reference === reference ? parent.instance : context.lists.newInstance();
  const position: ListPosition = { reference, level, instance };
  const paragraphs: (Paragraph | Table)[] = [];
  let pending = idsOf(list);

  list.items.forEach((item, itemIndex) => {
    const itemPath = `${path}.items[${String(itemIndex)}]`;
    const first = item.blocks[0];
    let next = 0;
    if (first?.type === 'paragraph') {
      const firstStyle = first.style ?? style;
      const children = inlineChildren(first.content, firstStyle, context);
      paragraphs.push(
        paragraphOf(firstStyle, [...pending, ...idsOf(first)], children, context, position),
      );
      pending = [];
      next = 1;
    } else {
      // An item that is empty or starts with something other than text still has its marker.
      paragraphs.push(paragraphOf(style, pending, [], context, position));
      pending = [];
    }
    const here: ItemPosition = { listStyle: style, level };
    item.blocks.forEach((block, blockIndex) => {
      if (blockIndex < next) return;
      const blockPath = `${itemPath}.blocks[${String(blockIndex)}]`;
      switch (block.type) {
        case 'paragraph':
          paragraphs.push(continuation(block, here, context));
          break;
        case 'code':
          paragraphs.push(codeBlock(block, context, here));
          break;
        case 'break':
          paragraphs.push(breakParagraph(block, context, here));
          break;
        case 'table':
          paragraphs.push(
            buildTable(block, context, blockPath, context.lists.textIndent(style, level)),
          );
          break;
        case 'list':
          paragraphs.push(
            ...buildList(block, level + 1, { reference, instance }, blockPath, context),
          );
          break;
        case 'stanza':
          unsupported(block, blockPath, context);
          break;
      }
    });
  });
  return paragraphs;
}

/** A further paragraph of a list item, indented under the item's text without a marker. */
function continuation(block: ParagraphBlock, item: ItemPosition, context: BuildContext): Paragraph {
  const style = block.style ?? item.listStyle;
  // Only the first paragraph of an item has a lead-in (ADR 0189).
  const children = inlineChildren(block.content, style, context, undefined, false);
  return inItem(style, idsOf(block), children, item, context);
}

/** `weight / total` as a percentage with two decimals, the form Word reads for relative widths. */
function percent(weight: number, total: number): `${number}%` {
  return `${String(Math.round((weight / total) * 10000) / 100)}%` as `${number}%`;
}

/** The alignment of a paragraph of a cell, for the alignment of its column (ADR 0154). */
const CELL_ALIGNMENTS = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
} as const;

/** What the row or the group of a cell does to it (ADR 0184): a group row, or a part of a merged cell. */
interface CellPlace {
  /** Whether the row is kept on the page of the next one. */
  readonly keepNext?: boolean;
  /** The number of columns that the cell of a group row goes across. */
  readonly across?: number;
  readonly format?: GroupRowFormat;
  readonly merge?: 'start' | 'continue';
}

function tableCell(
  cell: TableCellBlock,
  style: StyleName,
  bookmarks: readonly string[],
  width: `${number}%` | undefined,
  context: BuildContext,
  path: string,
  runContext?: RunContext,
  align: ColumnAlign = 'default',
  { across, format, merge, keepNext }: CellPlace = {},
): TableCell {
  // The alignment of the column (ADR 0154) is the paragraphs' own; their lists keep their style's.
  const aligned = {
    ...(align === 'default' ? {} : { alignment: CELL_ALIGNMENTS[align] }),
    ...(keepNext === true ? { keepNext } : {}),
  };
  // The look of the value (ADR 0181): Word has no styles for cells, so its color is the cell's own.
  const look =
    cell.style === undefined ? undefined : resolveCellStyle(context.stylesheet, cell.style);
  const fill =
    look?.background === undefined
      ? format?.fill
      : colorHex(context.stylesheet.tokens, look.background);
  const paragraphStyle = format?.paragraph ?? wordStyleId(style);
  const inLook = (content: readonly Inline[]): readonly Inline[] => {
    const name = look?.textStyle;
    return name === undefined
      ? content
      : content.map((run) =>
          run.type !== 'text' || run.marks.some((mark) => mark.type === 'style')
            ? run
            : { ...run, marks: [...run.marks, { type: 'style', name }] },
        );
  };
  const paragraphs = cell.blocks.flatMap((block, index): Paragraph[] => {
    if (block.type === 'list') {
      // The lists of a cell are numbered like any other, from the stylesheet's list styles.
      return buildList(block, 0, undefined, `${path}.blocks[${String(index)}]`, context).filter(
        (child): child is Paragraph => child instanceof Paragraph,
      );
    }
    const children = inNamedBookmarks(
      index === 0 ? bookmarks : [],
      inlineChildren(inLook(block.content), style, context, format?.runs ?? runContext),
    );
    return [new Paragraph({ style: paragraphStyle, ...aligned, children })];
  });
  // Word needs a paragraph in every cell.
  if (paragraphs.length === 0) {
    paragraphs.push(
      new Paragraph({
        style: paragraphStyle,
        ...aligned,
        children: inNamedBookmarks(bookmarks, []),
      }),
    );
  }
  return new TableCell({
    ...(width !== undefined ? { width: { size: width, type: WidthType.PERCENTAGE } } : {}),
    ...(fill !== undefined
      ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: fill.replace(/^#/, '') } }
      : {}),
    ...(across !== undefined ? { columnSpan: across } : {}),
    ...(merge !== undefined
      ? {
          verticalMerge: merge === 'start' ? VerticalMergeType.RESTART : VerticalMergeType.CONTINUE,
        }
      : {}),
    children: paragraphs,
  });
}

/**
 * A table as it is drawn. A form (ADR 0113) has its first field in the header row of the file, and
 * is drawn as a key-value view is: every row a body row, the labels a header column.
 */
function drawnTable(table: TableBlock): TableBlock {
  if (table.form === undefined) return table;
  return { ...table, header: [], rows: [table.header, ...table.rows], headerColumn: true };
}

/** The widths of a table of labels and values (ADR 0182), or none for another table. */
function labelWidths(
  table: TableBlock,
  style: StyleName,
  tablePt: number,
  { stylesheet }: BuildContext,
): readonly [number, number] | undefined {
  if (table.headerColumn !== true || table.rows[0]?.length !== 2) return undefined;
  const labels =
    table.labels ??
    table.rows.map(([label]) =>
      (label?.blocks ?? [])
        .map((block) => (block.type === 'paragraph' ? block.content.map(inlineText).join('') : ''))
        .join(' '),
    );
  const share = labelShare(labelColumn(stylesheet, style, labels), tablePt);
  return [share, 1 - share];
}

/**
 * Maps a table. The style's header-row text and background come from its first-row formatting;
 * header cells format their marks against a base that includes the header text properties. A
 * table in a list item is indented under the item's text, and narrowed to stay in the margin.
 */
function buildTable(
  written: TableBlock,
  context: BuildContext,
  path: string,
  indentTwips = 0,
): Table {
  const table = drawnTable(written);
  const styleName = table.style ?? RESERVED_TABLE_STYLE;
  const tablePt = (context.page.textWidthTwips - indentTwips) / 20;
  const resolved = resolveTableStyle(context.stylesheet, styleName);
  const cellStyle = resolved?.cellStyle ?? BODY_STYLE;
  const header = resolved?.headerRow;
  const runContext: RunContext | undefined =
    header === undefined
      ? undefined
      : {
          id: `${wordStyleId(styleName)}Header`,
          name: `${wordStyleName(styleName, context.stylesheet.tableStyles.get(styleName)?.label)} Header`,
          base: header.text,
        };
  const widths = table.widths ?? labelWidths(table, styleName, tablePt, context);
  const total = widths?.reduce((sum, weight) => sum + weight, 0);
  const width = (column: number): `${number}%` | undefined => {
    const weight = widths?.[column];
    return weight === undefined || total === undefined ? undefined : percent(weight, total);
  };

  const hasHeader = header !== undefined && table.header.length > 0;
  const headerRow = new TableRow({
    ...(header?.repeat === true ? { tableHeader: true } : {}),
    cantSplit: true,
    children: table.header.map((cell, column) =>
      tableCell(
        cell,
        cellStyle,
        column === 0 ? blockBookmarks(idsOf(table), context) : [],
        width(column),
        context,
        `${path}.header[${String(column)}]`,
        runContext,
        table.align?.[column],
        // A header that repeats is never alone on a page; another is kept with its first row (B-491).
        { keepNext: header?.repeat !== true && table.rows.length > 0 },
      ),
    ),
  });
  // A table without a header row carries its IDs in its first cell; a row that a reference
  // points at carries its own bookmark there (ADR 0121).
  const referred = table.id === undefined ? undefined : context.referredRows.get(table.id);
  const rowBookmarks = (rowIndex: number): string[] => {
    const own =
      rowIndex === 0 && table.header.length === 0 ? blockBookmarks(idsOf(table), context) : [];
    const key = table.form === undefined ? referred?.get(rowIndex) : undefined;
    return key === undefined || table.id === undefined
      ? own
      : [...own, rowBookmarkName(table.id, key)];
  };
  // A row with space to fill in by hand is at least as tall as the style's fill height (ADR 0172).
  const fillHeight = Math.round((resolved?.fillHeightPt ?? DEFAULT_FILL_HEIGHT_PT) * 20);
  const toFill = (row: readonly TableCellBlock[]): boolean =>
    table.form === undefined && row.some((cell, column) => isSpaceToFill(table, cell, column));
  const { groups } = table;
  const starts = new Set(groups?.starts);
  const kinds = tableRowKinds(table);
  const groupFormat = kinds.includes('group')
    ? context.groupRows.format(styleName, cellStyle)
    : undefined;
  const hasFooter = kinds.includes('footer');
  // The look of the footer row is in the table style; marks in it are worked out against it.
  const footerContext: RunContext = {
    id: `${wordStyleId(styleName)}Footer`,
    name: `${wordStyleName(styleName, context.stylesheet.tableStyles.get(styleName)?.label)} Footer`,
    base: rowLook(resolved, 'footerRow').text,
  };
  const groupRow = (row: readonly TableCellBlock[], rowIndex: number): TableRow =>
    new TableRow({
      cantSplit: true,
      children: row
        .slice(0, 1)
        .map((cell) =>
          tableCell(
            cell,
            cellStyle,
            rowBookmarks(rowIndex),
            undefined,
            context,
            `${path}.rows[${String(rowIndex)}][0]`,
            undefined,
            'default',
            { across: row.length, ...(groupFormat !== undefined ? { format: groupFormat } : {}) },
          ),
        ),
    });
  const rows = table.rows.map((row, rowIndex) =>
    kinds[rowIndex] === 'group'
      ? groupRow(row, rowIndex)
      : new TableRow({
          cantSplit: true,
          ...(toFill(row) ? { height: { value: fillHeight, rule: HeightRule.ATLEAST } } : {}),
          children: row.map((cell, column) =>
            tableCell(
              cell,
              cellStyle,
              column === 0 ? rowBookmarks(rowIndex) : [],
              width(column),
              context,
              `${path}.rows[${String(rowIndex)}][${String(column)}]`,
              kinds[rowIndex] === 'footer'
                ? footerContext
                : column === 0 && table.headerColumn === true
                  ? runContext
                  : undefined,
              table.align?.[column],
              groups?.as === 'cells' && column === 0
                ? { merge: starts.has(rowIndex) ? 'start' : 'continue' }
                : {},
            ),
          ),
        }),
  );
  const built = new Table({
    style: wordStyleId(styleName),
    tableLook: {
      firstRow: hasHeader,
      lastRow: hasFooter,
      firstColumn: table.headerColumn === true && header !== undefined,
      noHBand: resolved?.bandedRows === undefined,
      noVBand: true,
    },
    layout: TableLayoutType.AUTOFIT,
    width:
      indentTwips > 0
        ? {
            size: percent(context.page.textWidthTwips - indentTwips, context.page.textWidthTwips),
            type: WidthType.PERCENTAGE,
          }
        : { size: 100, type: WidthType.PERCENTAGE },
    ...(indentTwips > 0 ? { indent: { size: indentTwips, type: WidthType.DXA } } : {}),
    rows: table.header.length === 0 ? rows : [headerRow, ...rows],
  });
  if (resolved?.spaceAfterPt !== undefined) spaceAfter.set(built, resolved.spaceAfterPt);
  return built;
}

/** The space after each built table whose style sets one (ADR 0149). */
const spaceAfter = new WeakMap<Table, number>();
/** The captions that stand below their block, which the space after a table goes under. */
const captionsBelow = new WeakSet<Paragraph>();

/**
 * Word has no space after a table (ADR 0149): the paragraph after a table, or after its caption
 * below it, gets it as its space before, or the space before of its own style when that is larger.
 */
function giveSpaceAfterTables(children: readonly Child[], context: BuildContext): Child[] {
  const result = [...children];
  const styles = new Map(
    [...context.stylesheet.paragraphStyles.keys()].map((name) => [wordStyleId(name), name]),
  );
  result.forEach((child, index) => {
    const space = child instanceof Table ? spaceAfter.get(child) : undefined;
    if (space === undefined) return;
    const below = result[index + 1];
    const at = below instanceof Paragraph && captionsBelow.has(below) ? index + 2 : index + 1;
    const next = result[at];
    if (!(next instanceof Paragraph)) return;
    const name = next.options.style === undefined ? undefined : styles.get(next.options.style);
    const own =
      name === undefined
        ? undefined
        : resolveParagraphStyle(context.stylesheet, name)?.paragraph.spaceBeforePt;
    const before = Math.max(space, own ?? 0);
    result[at] = new Paragraph({
      ...next.options,
      spacing: { ...next.options.spacing, before: Math.round(before * 20) },
    });
  });
  return result;
}

/** Word joins two tables that touch, and wants a paragraph after a table at the end. */
function separateTables(children: readonly Child[]): Child[] {
  const spacer = (): Paragraph => new Paragraph({ style: wordStyleId(BODY_STYLE) });
  const result: Child[] = [];
  for (const child of children) {
    if (child instanceof Table && result.at(-1) instanceof Table) result.push(spacer());
    result.push(child);
  }
  if (result.at(-1) instanceof Table) result.push(spacer());
  return result;
}

/** Marks a caption as standing below its block. */
function below(caption: Paragraph): Paragraph {
  captionsBelow.add(caption);
  return caption;
}

/** What a document body is made of. */
export type Child = Paragraph | Table | TableOfContents;

/** Maps the blocks of a document. Blocks that cannot be mapped yet are reported and left out. */
/**
 * A note (ADR 0157) as a table of one cell in the frame style of its note style, as the spike in
 * Word found best: the border and the background frame the whole note. The row is kept whole, and
 * the table has no caption, so it is no table to the lists and the references. The label heads
 * it, in the note style's character style or strong, then its paragraphs in the note style's
 * paragraph style and its lists.
 */
function noteTable(note: Note, path: string, context: BuildContext): Table {
  const style = resolveNoteStyle(context.stylesheet, note.kind, note.style);
  const paragraphStyle = style.paragraphStyle ?? BODY_STYLE;
  const label: ParagraphBlock = {
    type: 'paragraph',
    style: paragraphStyle,
    ...(note.id !== undefined ? { id: note.id } : {}),
    content: [
      {
        type: 'text',
        text: style.label,
        marks: [
          style.labelStyle === undefined
            ? { type: 'strong' }
            : { type: 'style', name: style.labelStyle },
        ],
      },
    ],
  };
  const children = [
    textBlock(label, undefined, context),
    ...note.blocks.flatMap((block, index): (Paragraph | Table)[] =>
      block.type === 'paragraph'
        ? [textBlock({ ...block, style: block.style ?? paragraphStyle }, undefined, context)]
        : buildList(block, 0, undefined, `${path}.blocks[${String(index)}]`, context),
    ),
  ];
  const built = new Table({
    style: noteFrameStyleId(style.name),
    tableLook: { firstRow: false, lastRow: false, noHBand: true, noVBand: true },
    layout: TableLayoutType.AUTOFIT,
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        cantSplit: true,
        children: [new TableCell({ width: { size: 100, type: WidthType.PERCENTAGE }, children })],
      }),
    ],
  });
  if (style.spaceAfterPt !== undefined) spaceAfter.set(built, style.spaceAfterPt);
  return built;
}

export function buildBlocks(blocks: readonly Block[], context: BuildContext): Child[] {
  const paragraphs: Child[] = [];
  blocks.forEach((block, index) => {
    const path = `blocks[${String(index)}]`;
    switch (block.type) {
      case 'heading':
      case 'paragraph':
        paragraphs.push(textBlock(block, context.headingLabels[index], context));
        break;
      case 'figure':
        paragraphs.push(
          ...(isDiagram(block)
            ? diagramParagraph(block, context, context.captions.byIndex[index])
            : figureParagraph(block, context, context.captions.byIndex[index])),
        );
        break;
      case 'code':
        paragraphs.push(codeBlock(block, context));
        break;
      case 'break':
        paragraphs.push(breakParagraph(block, context));
        break;
      case 'list':
        paragraphs.push(...buildList(block, 0, undefined, path, context));
        break;
      case 'table':
        paragraphs.push(
          ...withCaption(
            () => buildTable(block, context, path),
            block.caption,
            context.captions.byIndex[index],
            context,
          ),
        );
        break;
      case 'stanza':
        if (block.kind === TOC_STANZA_KIND) paragraphs.push(...buildToc(block, blocks, context));
        else unsupported(block, path, context);
        break;
      case 'note':
        paragraphs.push(noteTable(block, path, context));
        break;
    }
  });
  return giveSpaceAfterTables(separateTables(paragraphs), context);
}
