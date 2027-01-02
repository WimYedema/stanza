import {
  BUILT_IN_PAGE_TEMPLATE,
  PAGE_TEMPLATE_FIELD,
  TOC_STANZA_KIND,
  collectCaptionEntries,
  collectTocEntries,
  numberCaptions,
  numberTargets,
  numberHeadings,
  DEFAULT_REVIEW_PROTECTION,
  readTocOptions,
  resolvePageTemplate,
  validateDocument,
  resolveFigurePath,
  validateStylesheet,
  withBuiltInStyles,
  type CaptionKind,
  type Diagnostic,
  type Document as StanzaDocument,
  type DiagramPicture,
  type ImageAsset,
  type NodeId,
  type Stylesheet,
  type LinkSchemes,
  type ReviewProtection,
  type SourceStamp,
} from '@stanza/core';
import { Document, Packer } from 'docx';
import { buildBlocks, type BuildContext, type ReferenceFile } from './content.js';
import { buildCover, buildTitleBlock } from './cover.js';
import { footerOf, headerOf } from './header-footer.js';
import { ListNumbering } from './list-numbering.js';
import { pageGeometry, type PageGeometry } from './page.js';
import { finishPackage } from './package.js';
import { RunStyles } from './run-styles.js';
import { finishedStamp, stampProperties } from './stamp.js';
import { wordStyleId } from './style-ids.js';
import { GroupRowStyles } from './group-rows.js';
import { checkStyleIds, declaredStyles, pageBreakStyles, usedBreakStyles } from './styles.js';
import { tableStylesXml } from './table-styles.js';

export interface ExportOptions {
  readonly linkSchemes?: LinkSchemes;
  /** Written into the package, so the same inputs give the same bytes. */
  readonly timestamp: Date;
  /**
   * The blocks of the other documents of the project, by ID, with the DOCX file of the document
   * that holds each. A reference to one of them is a link to that file (ADR 0073). Without it the
   * document stands alone, and a reference must point at a block of its own.
   * File-only Stanza links are keyed by their complete source href instead of an ID.
   */
  readonly otherTargets?: ReadonlyMap<string, ReferenceFile>;
  /**
   * The rows of the tables of record types that a reference of the project points at, by the
   * table's ID: the key of each row by its index (ADR 0121). Each gets a bookmark; without it no
   * row has one.
   */
  readonly referredRows?: ReadonlyMap<string, ReadonlyMap<number, string>>;
  /**
   * The source of the document and its revision, stamped into the package so that a pull of review
   * comments finds the reviewed version (ADR 0084). Without it the package has no stamp.
   */
  readonly source?: SourceStamp;
  /**
   * How the package is protected (ADR 0085): `none`, the default (ADR 0210), leaves it open, so that
   * Word for the web can comment on it; `comments` lets a reviewer only comment (ADR 0030).
   */
  readonly protection?: ReviewProtection;
  /**
   * The images that covers show, by their path in the project (ADR 0089). The project reads them;
   * a cover image that is not here is an error.
   */
  readonly images?: ReadonlyMap<string, ImageAsset>;
  /**
   * The path of the document in the project, with `/` separators, against which the images of its
   * figures are found in `images` (ADR 0102). Absent means a document at the project root.
   */
  readonly documentPath?: string;
  /**
   * The stored pictures of the diagrams by diagram ID (ADR 0104). The project finds and reads them;
   * a diagram whose picture is not here is an error.
   */
  readonly diagrams?: ReadonlyMap<NodeId, DiagramPicture>;
  /**
   * Whether what was found stops the export. The default is any error; a project passes its check
   * levels and its baseline, so that an error it accepts does not stop it (ADR 0110, B-392).
   */
  readonly stops?: (found: readonly Diagnostic[]) => boolean;
}

export interface ExportResult {
  /** Undefined when there were errors. */
  readonly bytes: Uint8Array | undefined;
  readonly diagnostics: readonly Diagnostic[];
}

const hasErrors = (diagnostics: readonly Diagnostic[]): boolean =>
  diagnostics.some((diagnostic) => diagnostic.severity === 'error');

/** The size and margins of a section, as the library wants them. */
function sectionPage(page: PageGeometry) {
  return {
    size: { width: page.widthTwips, height: page.heightTwips },
    margin: {
      top: page.marginTopTwips,
      right: page.marginRightTwips,
      bottom: page.marginBottomTwips,
      left: page.marginLeftTwips,
      header: page.headerTwips,
      footer: page.footerTwips,
    },
  };
}

/**
 * The kinds of caption that a list of figures or tables with page numbers lists (ADR 0103): only
 * their captions get the hidden entry fields.
 */
function listedKinds(document: StanzaDocument, stylesheet: Stylesheet): ReadonlySet<CaptionKind> {
  const kinds = new Set<CaptionKind>();
  if (!stylesheet.tableOfContents.pageNumbers) return kinds;
  for (const block of document.blocks) {
    if (block.type !== 'stanza' || block.kind !== TOC_STANZA_KIND) continue;
    const { of } = readTocOptions(block.text).options;
    if (of !== undefined) kinds.add(of);
  }
  return kinds;
}

/**
 * The blocks that the entries of a table of contents or a list with page numbers link to. Word
 * rebuilds such a list on open and deletes the bookmarks its old entries linked to, so each of
 * these blocks gets a second bookmark for the entries (ADR 0141).
 */
function tocTargets(document: StanzaDocument, stylesheet: Stylesheet): ReadonlySet<NodeId> {
  const targets = new Set<NodeId>();
  if (!stylesheet.tableOfContents.pageNumbers) return targets;
  const labels = numberHeadings(document, stylesheet).labels;
  const numbers = numberTargets(document, stylesheet);
  for (const block of document.blocks) {
    if (block.type !== 'stanza' || block.kind !== TOC_STANZA_KIND) continue;
    const { depth, of } = readTocOptions(block.text).options;
    const entries =
      of === undefined
        ? collectTocEntries(document.blocks, labels, depth, numbers)
        : collectCaptionEntries(document, stylesheet, of);
    for (const entry of entries) if (entry.id !== undefined) targets.add(entry.id);
  }
  return targets;
}

/** Writes a validated document as a DOCX package with named styles. */
export async function exportDocx(
  document: StanzaDocument,
  declaredStylesheet: Stylesheet,
  options: ExportOptions,
): Promise<ExportResult> {
  // The `figure` style may be left out of the stylesheet, and is then built in (ADR 0102).
  const stylesheet = withBuiltInStyles(declaredStylesheet);
  const stops = options.stops ?? hasErrors;
  const diagnostics: Diagnostic[] = [...validateStylesheet(stylesheet)];
  const otherTargets = options.otherTargets ?? new Map<string, ReferenceFile>();
  if (!hasErrors(diagnostics)) {
    const checks =
      options.otherTargets === undefined ? {} : { projectIds: new Set(otherTargets.keys()) };
    diagnostics.push(
      ...validateDocument(document, stylesheet, {
        ...checks,
        ...(options.linkSchemes !== undefined ? { linkSchemes: options.linkSchemes } : {}),
      }),
    );
  }
  if (!hasErrors(diagnostics)) diagnostics.push(...checkStyleIds(stylesheet));
  if (stops(diagnostics)) return { bytes: undefined, diagnostics };

  const breaks = usedBreakStyles(document.blocks);
  const declared = declaredStyles(stylesheet, breaks);
  const ids = new Set(
    [
      ...stylesheet.paragraphStyles.keys(),
      ...stylesheet.characterStyles.keys(),
      ...stylesheet.tableStyles.keys(),
      ...(stylesheet.breakStyles?.keys() ?? []),
      ...breaks,
    ].map(wordStyleId),
  );
  const selected = document.meta.fields[PAGE_TEMPLATE_FIELD];
  const template =
    resolvePageTemplate(
      stylesheet,
      typeof selected === 'string' && selected !== '' ? selected : undefined,
    ) ?? BUILT_IN_PAGE_TEMPLATE;
  const page = pageGeometry(template);
  const images = options.images ?? new Map<string, ImageAsset>();
  const documentPath = options.documentPath ?? 'document.k.md';
  const context: BuildContext = {
    stylesheet,
    page,
    template,
    figureImage: (src) => {
      const path = resolveFigurePath(documentPath, src);
      return path === undefined ? undefined : images.get(path);
    },
    diagramPicture: (id) => options.diagrams?.get(id),
    runs: new RunStyles(stylesheet, ids, diagnostics),
    groupRows: new GroupRowStyles(stylesheet, ids, diagnostics),
    lists: new ListNumbering(stylesheet, ids, diagnostics),
    headingLabels: numberHeadings(document, stylesheet).labels,
    captions: numberCaptions(document, stylesheet),
    numbers: numberTargets(document, stylesheet),
    listed: listedKinds(document, stylesheet),
    tocTargets: tocTargets(document, stylesheet),
    diagnostics,
    otherTargets,
    referredRows: options.referredRows ?? new Map(),
    linkSchemes: options.linkSchemes ?? {},
  };
  // The title block comes first in the body, before its content and its table of contents.
  const children = [
    ...buildTitleBlock(template, document.meta, images, context),
    ...buildBlocks(document.blocks, context),
  ];
  const cover = buildCover(template, document.meta, images, context);
  const hasCover = cover !== undefined;
  if (stops(diagnostics)) return { bytes: undefined, diagnostics };

  const { title, authors } = document.meta;
  const counting = { hasCover };
  const parts = { images, context };
  const header = headerOf(template.header, document.meta, page, counting, parts);
  const footer = footerOf(template.footer, document.meta, page, counting, parts);
  const pageProperties = sectionPage(page);
  const stamp = options.source === undefined ? undefined : finishedStamp(options.source);
  const file = new Document({
    ...(title !== undefined ? { title } : {}),
    // The authors, or nothing: without them, the docx library writes "Un-named" (B-213).
    creator: (authors ?? []).join('; '),
    lastModifiedBy: (authors ?? []).join('; '),
    ...(options.source !== undefined && stamp !== undefined
      ? { customProperties: stampProperties(options.source, stamp) }
      : {}),
    externalStyles: tableStylesXml(
      stylesheet,
      document.blocks.flatMap((block) =>
        block.type === 'note'
          ? [{ kind: block.kind, ...(block.style !== undefined ? { style: block.style } : {}) }]
          : [],
      ),
    ),
    styles: {
      paragraphStyles: [
        ...declared.paragraphStyles,
        ...context.lists.styles(),
        ...context.groupRows.styles(),
      ],
      characterStyles: [...declared.characterStyles, ...context.runs.styles()],
    },
    ...(context.lists.config().length > 0 ? { numbering: { config: context.lists.config() } } : {}),
    sections: [
      ...(cover !== undefined
        ? [{ properties: { page: sectionPage(cover.page) }, children: [...cover.children] }]
        : []),
      {
        properties: {
          // The cover is not counted.
          page: { ...pageProperties, ...(hasCover ? { pageNumbers: { start: 1 } } : {}) },
        },
        ...(header !== undefined ? { headers: { default: header } } : {}),
        ...(footer !== undefined ? { footers: { default: footer } } : {}),
        children,
      },
    ],
  });
  const packed = new Uint8Array(await Packer.toArrayBuffer(file));
  return {
    bytes: finishPackage(packed, {
      timestamp: options.timestamp,
      pageBreaks: pageBreakStyles(stylesheet),
      textWidthTwips: page.textWidthTwips,
      protection: options.protection ?? DEFAULT_REVIEW_PROTECTION,
      ...(stamp !== undefined ? { source: stamp } : {}),
      ...(cover?.rows === true ? { coverRows: true } : {}),
    }),
    diagnostics,
  };
}
