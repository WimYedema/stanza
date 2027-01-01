import {
  TABLE_OF_FIGURES_STYLE,
  collectCaptionEntries,
  collectTocEntries,
  readTocOptions,
  tocStyleName,
  type Block,
  type CaptionKind,
  type StanzaBlock,
  type TocEntry,
} from '@stanza/core';
import {
  InternalHyperlink,
  LeaderType,
  Paragraph,
  Tab,
  TabStopType,
  TableOfContents,
  TextRun,
  type ParagraphChild,
} from 'docx';
import { bookmarkName, tocBookmarkName } from './bookmark-name.js';
import type { BuildContext } from './content.js';
import { LIST_IDENTIFIERS, listFieldEnd, listFieldStart } from './fields.js';
import { wordStyleId } from './style-ids.js';

/**
 * A list of figures or of tables (ADR 0103): one entry for each caption of the kind, as the
 * caption is drawn, linked to its block, in the style `table-of-figures`. With page numbers the
 * entries are the cached result of a Word field over the hidden entry fields of the captions,
 * marked for update, with a right tab for the number; without, plain linked paragraphs.
 */
function buildCaptionList(
  kind: CaptionKind,
  blocks: readonly Block[],
  context: BuildContext,
): Paragraph[] {
  const entries = collectCaptionEntries({ meta: { fields: {} }, blocks }, context.stylesheet, kind);
  // A list with nothing to list was warned about, and writes nothing.
  if (entries.length === 0) return [];
  const pageNumbers = context.stylesheet.tableOfContents.pageNumbers;
  const last = entries.length - 1;
  return entries.map((entry, index) => {
    // With page numbers, a tab leads to the number that Word fills in.
    const text: ParagraphChild[] = [
      new TextRun({ children: pageNumbers ? [entry.text, new Tab()] : [entry.text] }),
    ];
    const linked =
      entry.id === undefined
        ? text
        : [
            new InternalHyperlink({
              // Word rebuilds a list with page numbers, and deletes the bookmarks it linked to.
              anchor: pageNumbers ? tocBookmarkName(entry.id) : bookmarkName(entry.id),
              children: text,
            }),
          ];
    return new Paragraph({
      style: wordStyleId(TABLE_OF_FIGURES_STYLE),
      ...(pageNumbers
        ? {
            tabStops: [
              {
                type: TabStopType.RIGHT,
                position: context.page.textWidthTwips,
                leader: LeaderType.DOT,
              },
            ],
          }
        : {}),
      children: [
        ...(pageNumbers && index === 0 ? listFieldStart(LIST_IDENTIFIERS[kind]) : []),
        ...linked,
        ...(pageNumbers && index === last ? listFieldEnd() : []),
      ],
    });
  });
}

/** Entries as plain linked paragraphs: no field, no tabs, no page numbers, and no prompt. */
function plainEntries(entries: readonly TocEntry[]): Paragraph[] {
  return entries.map((entry) => {
    const text = new TextRun(entry.text);
    const children: ParagraphChild[] =
      entry.id === undefined
        ? [text]
        : [new InternalHyperlink({ anchor: bookmarkName(entry.id), children: [text] })];
    return new Paragraph({ style: wordStyleId(tocStyleName(entry.level)), children });
  });
}

/**
 * A table of contents. With page numbers it is a Word table-of-contents field marked for update,
 * so Word asks once on open and then fills in the page numbers; the cached entries are visible and
 * linked before that, with an empty page number. Without page numbers it is plain text.
 */
export function buildToc(
  block: StanzaBlock,
  blocks: readonly Block[],
  context: BuildContext,
): (Paragraph | TableOfContents)[] {
  const { depth, of } = readTocOptions(block.text).options;
  if (of !== undefined) return buildCaptionList(of, blocks, context);
  const entries = collectTocEntries(blocks, context.headingLabels, depth, context.numbers);
  // A table of contents without headings has nothing to show, and was warned about.
  if (entries.length === 0) return [];
  if (!context.stylesheet.tableOfContents.pageNumbers) return plainEntries(entries);
  return [
    new TableOfContents('Contents', {
      hyperlink: true,
      headingStyleRange: `1-${String(depth)}`,
      useAppliedParagraphOutlineLevel: true,
      beginDirty: true,
      cachedEntries: entries.map((entry) => ({
        title: entry.text,
        level: entry.level,
        ...(entry.id !== undefined ? { href: tocBookmarkName(entry.id) } : {}),
      })),
    }),
  ];
}
