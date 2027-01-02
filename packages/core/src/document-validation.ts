import type { Diagnostic, Fix } from './diagnostic.js';
import { needsId } from './vocabulary.js';
import { resolveLink, type LinkSchemes } from './link-schemes.js';
import {
  BODY_STYLE as BODY,
  CODE_STYLE,
  LIST_STYLES,
  defaultHeadingStyle as headingStyle,
} from './default-styles.js';
import { CAPTION_STYLE, collectCaptionEntries, numberTargets, captionOf } from './captions.js';
import { FIGURE_STYLE, figureSrcPath, hasFigureExtension } from './figure.js';
import { diagramSourceProblems } from './diagram.js';
import { isDiagram } from './document.js';
import { leadInRuns } from './lead-in.js';
import { markState } from './mark-states.js';
import type {
  Block,
  Document,
  Figure,
  Inline,
  List,
  ListItemBlock,
  StanzaBlock,
  Table,
  TableCell,
} from './document.js';
import { numberHeadings } from './heading-numbering.js';
import { isNodeId, type NodeId } from './ids.js';
import { coverOverflows } from './cover-fit.js';
import { PAGE_TEMPLATE_FIELD, resolvePageTemplate } from './page-template.js';
import { HOLDS_FIELD, TERMS_HOLDS } from './terms.js';
import { findBroken, indexReferences, parseRowTarget } from './references.js';
import type { StyleName } from './style-name.js';
import {
  resolveParagraphStyle,
  breakStyles,
  noteStyles,
  resolveTableStyle,
  type ResolvedParagraphStyle,
  isVariantMark,
} from './style-resolution.js';
import { LEAD_IN, RESERVED_TABLE_STYLE, type Stylesheet } from './stylesheet.js';
import { holdsRecords } from './table-rows.js';
import { TOC_STANZA_KIND, readTocOptions, tocStyleName } from './toc.js';
import {
  findTypedReferences,
  typedTarget,
  typedTargets,
  typedText,
  typedTextsOf,
} from './typed-references.js';
import { VIEW_STANZA_KIND } from './views.js';

/**
 * Kinds of stanza block that the exporters understand. A view (ADR 0111) is drawn as a table by
 * the build, from the project's data, before a document reaches an exporter.
 */
export const KNOWN_STANZA_KINDS: readonly string[] = [TOC_STANZA_KIND, VIEW_STANZA_KIND];

interface Context {
  /** The paragraph style that paragraphs directly inside a list item use. */
  readonly listStyle?: StyleName;
  /** After the first block of an item, where a paragraph has no lead-in (ADR 0189). */
  readonly further?: boolean;
}

/**
 * Checks a document against a stylesheet and against the rules of the model: styles must exist,
 * marks must be allowed by the style they occur in, referenceable blocks need unique IDs, tables
 * must be rectangular, and stanza blocks must be of a known kind. Diagnostics point into the
 * document with a path such as `blocks[2].items[0].blocks[1]`.
 *
 * The stylesheet is assumed to have been validated. Where one of its styles is missing, the checks
 * that depend on it are skipped, not repeated for every block.
 *
 * A reference to a block is checked against the document alone, or against `projectIds`, the IDs
 * of all blocks of the project, when the document is one of several (ADR 0073).
 */
export function validateDocument(
  document: Document,
  stylesheet: Stylesheet,
  options: { readonly projectIds?: ReadonlySet<string>; readonly linkSchemes?: LinkSchemes } = {},
): readonly Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const report = (
    severity: Diagnostic['severity'],
    code: string,
    message: string,
    path: string,
    nodeId?: NodeId,
    fix?: Fix,
  ): void => {
    diagnostics.push({
      severity,
      code,
      message,
      path,
      ...(nodeId !== undefined ? { nodeId } : {}),
      ...(fix !== undefined ? { fix } : {}),
    });
  };

  const resolved = new Map<StyleName, ResolvedParagraphStyle | undefined>();
  const paragraphStyle = (name: StyleName): ResolvedParagraphStyle | undefined => {
    if (!resolved.has(name)) resolved.set(name, resolveParagraphStyle(stylesheet, name));
    return resolved.get(name);
  };

  const idPaths = new Map<NodeId, string>();

  const template = document.meta.fields[PAGE_TEMPLATE_FIELD];
  if (typeof template === 'object') {
    report(
      'error',
      'field-type-mismatch',
      `The field "${PAGE_TEMPLATE_FIELD}" must be a string, not a list.`,
      PAGE_TEMPLATE_FIELD,
    );
  } else if (template !== undefined && template !== '') {
    if (resolvePageTemplate(stylesheet, template) === undefined) {
      report(
        'error',
        'unknown-page-template',
        `The page template "${template}" does not exist.`,
        PAGE_TEMPLATE_FIELD,
      );
    }
  }

  // A terms document (ADR 0159) holds the list of terms; `terms` is the only thing it can hold.
  const holds = document.meta.fields[HOLDS_FIELD];
  if (holds !== undefined && holds !== TERMS_HOLDS) {
    report(
      'error',
      'field-type-mismatch',
      `The field "${HOLDS_FIELD}" can only be "${TERMS_HOLDS}".`,
      HOLDS_FIELD,
    );
  }

  // Text on the cover that its area cannot hold, which Word cuts off without a sign (item 231).
  const page = resolvePageTemplate(stylesheet, typeof template === 'string' ? template : undefined);
  if (page !== undefined) {
    for (const overflow of coverOverflows(page, document.meta, stylesheet)) {
      report(
        'warning',
        'cover-text-too-long',
        `The text in the area "${overflow.area}" of the cover needs about ${String(overflow.neededPt)} pt, more than the ${String(overflow.availablePt)} pt it has, and Word cuts off what does not fit. Shorten it, or give the area more room in the stylesheet.`,
        overflow.field ?? PAGE_TEMPLATE_FIELD,
      );
    }
  }

  const checkNotNumbered = (style: StyleName, path: string, id: NodeId | undefined): void => {
    if (paragraphStyle(style)?.paragraph.numbered === true) {
      report(
        'warning',
        'numbering-not-applicable',
        `The style "${style}" numbers headings, so it has no effect on this block.`,
        path,
        id,
      );
    }
  };

  const checkInlines = (
    content: readonly Inline[],
    style: StyleName,
    path: string,
    takesLeadIn = true,
  ): void => {
    const resolvedStyle = paragraphStyle(style);
    // The strong text at the start of the block is its lead-in (ADR 0189).
    const leadIn =
      takesLeadIn && resolvedStyle?.variants[LEAD_IN] !== undefined ? leadInRuns(content) : 0;
    const reported = new Set<string>();
    for (const [index, run] of content.entries()) {
      // A computed reference is a link of its own (ADR 0102).
      if (run.type !== 'text' && run.marks.some((m) => m.type === 'link' || m.type === 'code')) {
        report(
          'error',
          'number-reference-mark',
          `The reference "${run.label}" is a link of its own, and takes no link or code mark.`,
          path,
        );
      }
      for (const mark of run.marks) {
        if (mark.type === 'link') {
          const target = resolveLink(mark.href, options.linkSchemes);
          if (!target.ok) report('error', target.code, target.message, path);
        }
        if (mark.type === 'style') {
          if (!stylesheet.characterStyles.has(mark.name)) {
            report(
              'error',
              'unknown-style',
              `The character style "${mark.name}" does not exist.`,
              path,
            );
          }
        } else if (
          isVariantMark(mark.type) &&
          resolvedStyle !== undefined &&
          resolvedStyle.variants[mark.type] === undefined &&
          !(mark.type === 'strong' && index < leadIn) &&
          !reported.has(mark.type)
        ) {
          reported.add(mark.type);
          // A mark left off on purpose (ADR 0107) gets no quick fix: declaring it would undo a
          // decision of the stylesheet, which is made in the style editor.
          const state = markState(stylesheet, style, mark.type);
          if (state.state === 'left-off') {
            report(
              'error',
              'mark-not-allowed',
              state.from === style
                ? `"${mark.type}" is left off on purpose in the style "${style}".`
                : `"${mark.type}" is left off on purpose in the style "${state.from}", a base of "${style}".`,
              path,
            );
          } else {
            report(
              'error',
              'mark-not-allowed',
              mark.type === 'strong' && resolvedStyle.variants[LEAD_IN] !== undefined
                ? `"strong" is offered only at the start of a block by the style "${style}".`
                : `"${mark.type}" is not offered by the style "${style}".`,
              path,
              undefined,
              { kind: 'declare-variant', style, mark: mark.type },
            );
          }
        }
      }
    }
  };

  const checkTable = (
    table: Table,
    path: string,
    id: NodeId | undefined,
    cellStyle: StyleName,
  ): void => {
    // The table of a key-value view has a header column and no header row (ADR 0111): its rows
    // are label and value.
    const columns = table.headerColumn === true ? 2 : table.header.length;
    if (columns === 0) report('error', 'table-no-columns', 'A table needs a header row.', path, id);
    // A form is one record, a label and a value per row (ADR 0113).
    if (table.form !== undefined && table.recordType !== undefined) {
      report(
        'error',
        'form-and-type',
        'A table is a form (form=) or a table of records (type=), not both.',
        path,
        id,
      );
    }
    if (table.form !== undefined && columns !== 2) {
      report(
        'error',
        'form-not-two-columns',
        `A form has two columns, a label and a value; this one has ${String(columns)}.`,
        path,
        id,
      );
    }
    table.rows.forEach((row, index) => {
      if (row.length !== columns) {
        report(
          'error',
          'table-ragged-row',
          `Row ${String(index + 1)} has ${String(row.length)} cells, the header has ${String(columns)}.`,
          `${path}.rows[${String(index)}]`,
          id,
        );
      }
    });
    if ((table.groupRows === true || table.footerRow === true) && holdsRecords(table)) {
      report(
        'warning',
        'marked-rows-of-data',
        'Each row of a table of data is a record, so it has no group rows and no footer row; a view of the table can have groups.',
        path,
        id,
      );
    }
    if (table.widths !== undefined && table.widths.length !== columns) {
      report(
        'error',
        'table-widths-mismatch',
        `There are ${String(table.widths.length)} widths for ${String(columns)} columns.`,
        path,
        id,
      );
    }
    if (table.align !== undefined && table.align.length !== columns) {
      report(
        'error',
        'table-align-mismatch',
        `There are ${String(table.align.length)} words of align for ${String(columns)} columns.`,
        path,
        id,
      );
    }
    if (table.fill !== undefined && table.fill.length !== columns) {
      report(
        'error',
        'table-fill-mismatch',
        `There are ${String(table.fill.length)} words of fill for ${String(columns)} columns.`,
        path,
        id,
      );
    }
    table.header.forEach((cell, index) => {
      checkCell(cell, cellStyle, `${path}.header[${String(index)}]`);
    });
    table.rows.forEach((row, rowIndex) => {
      row.forEach((cell, index) => {
        checkCell(cell, cellStyle, `${path}.rows[${String(rowIndex)}][${String(index)}]`);
      });
    });
  };

  // A cell holds paragraphs and lists only, and its blocks take the style of the cell (ADR 0048).
  // So does a note (ADR 0157), whose messages name it rather than a cell (B-442).
  const checkCellBlock = (
    block: Block | ListItemBlock,
    style: StyleName,
    path: string,
    holder: 'cell' | 'note' = 'cell',
    takesLeadIn = true,
  ): void => {
    const where = holder === 'note' ? 'note' : 'table cell';
    if (block.type !== 'paragraph' && block.type !== 'list') {
      report(
        'error',
        'table-cell-block',
        `A ${where} holds paragraphs and lists, not ${block.type} blocks.`,
        path,
        block.id,
      );
      return;
    }
    if (block.id !== undefined || block.style !== undefined) {
      report(
        'error',
        'table-cell-block',
        `A block in a ${where} takes the style of the ${holder} and has no ID.`,
        path,
        block.id,
      );
    }
    if (block.type === 'paragraph') {
      checkInlines(block.content, style, `${path}.content`, takesLeadIn);
      return;
    }
    block.items.forEach((item, itemIndex) => {
      item.blocks.forEach((child, index) => {
        checkCellBlock(
          child,
          LIST_STYLES[block.kind],
          `${path}.items[${String(itemIndex)}].blocks[${String(index)}]`,
          holder,
          index === 0,
        );
      });
    });
  };

  const checkCell = (cell: TableCell, style: StyleName, path: string): void => {
    cell.blocks.forEach((block, index) => {
      checkCellBlock(block, style, `${path}.blocks[${String(index)}]`);
    });
  };

  const checkToc = (block: StanzaBlock, path: string, nested: boolean): void => {
    const { options, diagnostics: found } = readTocOptions(block.text);
    for (const problem of found) report('error', problem.code, problem.message, path, block.id);
    if (nested) {
      report(
        'error',
        'toc-not-top-level',
        'A table of contents must be at the top level of the document.',
        path,
        block.id,
      );
    }
    // A glossary is a table of the terms the document uses, which the project knows (ADR 0158).
    if (options.terms === true) return;
    // A list of figures or tables (ADR 0103): its style is built in, and it lists captions.
    if (options.of !== undefined) {
      if (collectCaptionEntries(document, stylesheet, options.of).length === 0) {
        report(
          'warning',
          'toc-empty',
          `The document has no ${options.of === 'figure' ? 'figure' : 'table'} with a caption for this list.`,
          path,
          block.id,
        );
      }
      return;
    }
    for (let level = 1; level <= options.depth; level += 1) {
      const style = tocStyleName(level);
      if (!stylesheet.paragraphStyles.has(style)) {
        report(
          'error',
          'missing-toc-style',
          `The stylesheet needs the paragraph style "${style}" for a table of contents of depth ${String(options.depth)}.`,
          path,
          block.id,
        );
      }
    }
    if (!document.blocks.some((b) => b.type === 'heading' && b.level <= options.depth)) {
      report(
        'warning',
        'toc-empty',
        'No heading falls within the depth of this table of contents.',
        path,
        block.id,
      );
    }
  };

  const checkFigure = (block: Figure, path: string, nested: boolean): void => {
    const fail = (code: string, message: string): void => {
      report('error', code, message, path, block.id);
    };
    if (nested) fail('figure-not-top-level', 'A figure must be at the top level of the document.');
    if (block.decorative === true) {
      if (block.alt !== '') {
        report(
          'warning',
          'figure-decorative-alt',
          'A decorative figure has no alt text; remove the text or the decorative mark.',
          path,
          block.id,
        );
      }
    } else if (block.alt.trim() === '') {
      fail(
        'figure-alt-missing',
        'A figure needs alt text that says what it shows, or decorative="true" if it only decorates.',
      );
    }
    if (isDiagram(block)) {
      // What a diagram may not set (ADR 0104); its picture is checked when the project is loaded.
      for (const problem of diagramSourceProblems(block.mermaid)) {
        report(
          problem.severity,
          problem.code,
          `${problem.message} (line ${String(problem.line)} of the diagram)`,
          path,
          block.id,
        );
      }
      return;
    }
    // The path is checked against the place of the document when the project is loaded.
    if (figureSrcPath(block.src) === undefined) {
      fail(
        'figure-invalid-path',
        `The image "${block.src}" must be a path relative to the document, inside the project.`,
      );
    } else if (!hasFigureExtension(block.src)) {
      fail('figure-unsupported', `The image "${block.src}" must be a PNG or JPEG file.`);
    }
  };

  const checkCaption = (
    caption: readonly Inline[] | undefined,
    path: string,
    id: NodeId | undefined,
    context: Context,
  ): void => {
    if (caption === undefined) return;
    if (context.listStyle !== undefined) {
      report(
        'error',
        'caption-not-top-level',
        'Only a figure or a table at the top level of the document can have a caption.',
        path,
        id,
      );
    }
    checkInlines(caption, CAPTION_STYLE, `${path}.caption`);
  };

  const checkBlock = (block: Block, path: string, context: Context): void => {
    if (block.id !== undefined) {
      const first = idPaths.get(block.id);
      if (first === undefined) idPaths.set(block.id, path);
      else {
        report(
          'error',
          'duplicate-id',
          `The ID ${block.id} is also used at ${first}.`,
          path,
          block.id,
        );
      }
    } else if (needsId(block)) {
      report('warning', 'missing-id', 'This block has no ID. Assign IDs to add one.', path);
    }

    // An unknown style is reported, and the content is then checked against the default style.
    let style: StyleName | undefined;
    if (block.style !== undefined) {
      // A view draws a table, so its style is a table style (ADR 0111).
      const known =
        block.type === 'table' || (block.type === 'stanza' && block.kind === VIEW_STANZA_KIND)
          ? stylesheet.tableStyles.has(block.style)
          : block.type === 'break'
            ? breakStyles(stylesheet).has(block.style)
            : block.type === 'note'
              ? noteStyles(stylesheet).has(block.style)
              : stylesheet.paragraphStyles.has(block.style);
      if (known) style = block.style;
      else {
        report(
          'error',
          'unknown-style',
          `The style "${block.style}" does not exist.`,
          path,
          block.id,
        );
      }
    }

    switch (block.type) {
      case 'heading':
        checkInlines(block.content, style ?? headingStyle(block.level), `${path}.content`);
        break;
      case 'figure':
        checkFigure(block, path, context.listStyle !== undefined);
        checkNotNumbered(style ?? FIGURE_STYLE, path, block.id);
        checkCaption(block.caption, path, block.id, context);
        break;
      case 'paragraph':
        // A caption in the file belongs to the figure or table before it (ADR 0102).
        if (block.style === CAPTION_STYLE) {
          report(
            'error',
            'caption-without-block',
            'A caption must come directly after a figure or a table at the top level.',
            path,
            block.id,
          );
        }
        checkInlines(
          block.content,
          style ?? context.listStyle ?? BODY,
          `${path}.content`,
          context.further !== true,
        );
        // A paragraph that takes its style from the list was checked with the list.
        if (style !== undefined || context.listStyle === undefined) {
          checkNotNumbered(style ?? BODY, path, block.id);
        }
        break;
      case 'list':
        checkNotNumbered(style ?? LIST_STYLES[block.kind], path, block.id);
        checkList(block, path, style);
        break;
      case 'table':
        checkTable(
          block,
          path,
          block.id,
          resolveTableStyle(stylesheet, style ?? RESERVED_TABLE_STYLE)?.cellStyle ?? BODY,
        );
        checkCaption(block.caption, path, block.id, context);
        break;
      case 'code':
        checkNotNumbered(style ?? CODE_STYLE, path, block.id);
        break;
      case 'break':
        break;
      case 'note':
        // The paragraphs and lists of a note, in the paragraph style, as those of a cell are.
        block.blocks.forEach((child, index) => {
          checkCellBlock(child, BODY, `${path}.blocks[${String(index)}]`, 'note');
        });
        break;
      case 'stanza':
        if (!KNOWN_STANZA_KINDS.includes(block.kind)) {
          report(
            'error',
            'unknown-keimeno-kind',
            `The keimeno block kind "${block.kind}" is not supported.`,
            path,
            block.id,
          );
        } else if (block.kind === TOC_STANZA_KIND) {
          checkToc(block, path, context.listStyle !== undefined);
        }
        checkCaption(block.caption, path, block.id, context);
        break;
    }
  };

  /**
   * A break separates two parts (ADR 0117): one is enough, and it has a part on each side, so it is
   * not first or last, or next to a heading, which already separates.
   */
  const checkBreaks = (blocks: readonly Block[], path: (index: number) => string): void => {
    blocks.forEach((block, index) => {
      if (block.type !== 'break') return;
      const before = blocks[index - 1];
      const after = blocks[index + 1];
      if (before?.type === 'break') {
        report(
          'warning',
          'break-repeated',
          'One break separates two parts; this one repeats the break before it. The space a break takes comes from its style.',
          path(index),
          block.id,
        );
      } else if (
        before === undefined ||
        after === undefined ||
        before.type === 'heading' ||
        after.type === 'heading'
      ) {
        report(
          'warning',
          'break-at-edge',
          'A break separates two parts, and this one has no part on one side of it; remove it.',
          path(index),
          block.id,
        );
      }
    });
  };

  const checkList = (block: List, path: string, style: StyleName | undefined): void => {
    const listStyle = style ?? LIST_STYLES[block.kind];
    block.items.forEach((item, itemIndex) => {
      checkBreaks(
        item.blocks,
        (index) => `${path}.items[${String(itemIndex)}].blocks[${String(index)}]`,
      );
      item.blocks.forEach((child: ListItemBlock, index) => {
        checkBlock(child, `${path}.items[${String(itemIndex)}].blocks[${String(index)}]`, {
          listStyle,
          further: index > 0,
        });
      });
    });
  };

  document.blocks.forEach((block, index) => {
    checkBlock(block, `blocks[${String(index)}]`, {});
  });
  checkBreaks(document.blocks, (index) => `blocks[${String(index)}]`);
  // A reference to a block that is not there is an error, never plain text (ADR 0068, 0073).
  const scope = options.projectIds === undefined ? 'this document' : 'this project';
  const index = indexReferences(document);
  for (const broken of findBroken(index)) {
    // A row is named by its table (ADR 0121); its key is checked with the data of the project.
    const row = parseRowTarget(broken.target);
    const id = row?.table ?? broken.target;
    if (options.projectIds?.has(id) === true && broken.computed !== true) continue;
    if (broken.computed === true && options.projectIds?.has(broken.target) === true) {
      // Numbers are per document, as each document is its own DOCX (ADR 0102; item 178).
      report(
        'error',
        'number-reference-other-document',
        `The reference "${broken.text}" points at ${broken.target} in another document, and numbers are per document; refer to it with a link instead.`,
        broken.path,
        broken.blockId,
      );
      continue;
    }
    report(
      'error',
      broken.property === true ? 'property-reference-unknown' : 'broken-reference',
      row !== undefined
        ? `The reference "${broken.text}" points at a row of ${row.table}, which is not a table in ${scope}.`
        : isNodeId(broken.target)
          ? `The reference "${broken.text}" points at the block ${broken.target}, which is not in ${scope}.`
          : `The link "${broken.text}" goes to "#${broken.target}", which is not the ID of a block.`,
      broken.path,
      broken.blockId,
    );
  }
  // A title that shows a title could go round in a circle, so it cannot yet (ADR 0178, B-409).
  document.blocks.forEach((block, blockIndex) => {
    const [content, place] =
      block.type === 'heading' ? [block.content, 'heading'] : [captionOf(block) ?? [], 'caption'];
    for (const run of content) {
      if (run.type !== 'property') continue;
      report(
        'error',
        'property-reference-place',
        `The reference "${run.label}" shows a property, which a ${place} cannot hold yet; type the text, or put it in a paragraph.`,
        `blocks[${String(blockIndex)}]`,
        block.id,
      );
    }
  });
  // A computed reference shows the number of its target, which needs one (ADRs 0102, 0133).
  const numbers = numberTargets(document, stylesheet);
  for (const reference of index.references) {
    if (reference.computed !== true || !isNodeId(reference.target)) continue;
    const target = index.targets.get(reference.target);
    if (target === undefined || numbers.has(reference.target)) continue;
    report(
      'error',
      'number-reference-no-number',
      target.kind === 'figure' || target.kind === 'table'
        ? `The reference "${reference.text}" points at a ${target.kind} without a caption, which has no number; give it a caption, or refer to it with a link.`
        : target.kind === 'heading'
          ? `The reference "${reference.text}" points at a heading whose style does not number it; refer to it with a link instead.`
          : `The reference "${reference.text}" points at a block that has no number; only a figure or table with a caption, or a numbered heading, has one.`,
      reference.path,
      reference.blockId,
    );
  }
  // Typed text that names a number the document does not have is already wrong (ADR 0135).
  const targets = typedTargets(document, stylesheet);
  document.blocks.forEach((block, blockIndex) => {
    for (const content of typedTextsOf(block)) {
      const text = typedText(content);
      for (const typed of findTypedReferences(text, stylesheet)) {
        if (typed.elsewhere || typedTarget(typed, targets) !== undefined) continue;
        // A document without numbered blocks of the kind writes about them, not to them.
        if (typed.kind === 'key' || targets.numbers.get(typed.kind)?.size === 0) continue;
        const written = text.slice(typed.from, typed.to);
        const kind =
          typed.kind === 'chapter' || typed.kind === 'section' ? 'numbered heading' : typed.kind;
        report(
          'warning',
          'typed-reference-no-target',
          `"${written}" names no ${kind} of this document; correct the number, or make it a reference.`,
          `blocks[${String(blockIndex)}]`,
          block.id,
        );
      }
    }
  });
  diagnostics.push(...numberHeadings(document, stylesheet).diagnostics);
  return diagnostics;
}
