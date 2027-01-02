import {
  TOC_STANZA_KIND,
  inlineText,
  maxHeadingLevel,
  normalizeInlines,
  type Block,
  type HeadingLevel,
  type Paragraph,
  type Inline,
} from '@stanza/core';
import type { ImportContext } from './context.js';
import { BlockWriter, paragraphNumbering } from './block-writer.js';
import { joinParts, readParagraph } from './paragraph.js';
import { importTable } from './table.js';
import { toggleOf } from './styles.js';
import { childOf, elementsOf, type XmlElement } from './xml.js';

/** Paragraph properties that carry no look, or that the import reads. Everything else is direct formatting. */
const READ_OR_NEUTRAL_PARAGRAPH_PROPERTIES = new Set([
  'pStyle',
  'numPr',
  'rPr',
  'sectPr',
  'pPrChange',
  'keepNext',
  'keepLines',
  'widowControl',
  'pageBreakBefore',
  'outlineLvl',
  'contextualSpacing',
]);

const TYPED_NUMBER = /^\d+(\.\d+)*[.)]?\s/;
const MAX_HEADING_PLACE = 60;

const textOf = (inlines: readonly Inline[]): string => inlines.map(inlineText).join('');

/** Converts the body of a Word document to the blocks of a Stanza document. */
export function convertBody(body: XmlElement, ctx: ImportContext): Block[] {
  const writer = new BlockWriter();
  const referenced = new Set<string>();
  let lastHeading: HeadingLevel | undefined;
  let carried:
    { parts: Inline[][]; extras: Paragraph[]; properties: XmlElement | undefined } | undefined;
  // Empty paragraphs since the last content (ADR 0117): between two paragraphs of the body they
  // become one break; anywhere else they are left out.
  let gap: string[] = [];
  const closeGap = (breakHere: boolean): void => {
    if (gap.length === 0) return;
    if (breakHere) writer.push({ type: 'break' });
    for (const place of gap) {
      ctx.report.add(breakHere ? 'empty-paragraph-break' : 'empty-paragraph', place);
    }
    gap = [];
  };

  const section = (properties: XmlElement, isBreak: boolean): void => {
    if (isBreak) ctx.report.add('section-break', ctx.place());
    for (const reference of elementsOf(properties)) {
      if (reference.name !== 'headerReference' && reference.name !== 'footerReference') continue;
      const id = reference.attrs['id'];
      if (id !== undefined && !referenced.has(id)) {
        referenced.add(id);
        ctx.report.add('header-footer');
      }
    }
  };

  const numberingOf = paragraphNumbering.bind(undefined, ctx);

  const emit = (
    properties: XmlElement | undefined,
    parts: Inline[][],
    extras: Paragraph[],
    inToc: boolean,
  ): void => {
    const styleId = childOf(properties, 'pStyle')?.attrs['val'];
    const heading = ctx.styles.headingLevel(styleId);
    // A heading is one line, so its parts are joined (ADR 0049).
    const contents = (heading === undefined ? parts : [joinParts(parts)])
      .map((part) => normalizeInlines(part))
      .filter((part) => part.length > 0);
    const [content, ...rest] = contents;
    const numbering = numberingOf(properties, styleId);
    if (content === undefined) {
      if (extras.length === 0 && !inToc && heading === undefined && numbering === undefined) {
        gap.push(ctx.place());
        return;
      }
      closeGap(false);
      ctx.references?.place();
      if (extras.length === 0 && !inToc) ctx.report.add('empty-paragraph', ctx.place());
      for (const extra of extras) writer.push(extra);
      return;
    }
    const body = heading === undefined && numbering === undefined;
    closeGap(body && writer.blocks[writer.blocks.length - 1]?.type === 'paragraph');
    const word = ctx.styles.nameOf(styleId);
    if (heading !== undefined) {
      ctx.report.useStyle(word, `heading-${String(heading)}`);
      const text = textOf(content);
      ctx.heading = text.slice(0, MAX_HEADING_PLACE);
      if (heading > maxHeadingLevel(lastHeading)) ctx.report.add('heading-level-skip', ctx.place());
      if (numbering !== undefined || TYPED_NUMBER.test(text))
        ctx.report.add('heading-number', ctx.place());
      lastHeading = heading;
      const block: Block = { type: 'heading', level: heading, content };
      ctx.references?.place(block);
      writer.push(block);
      for (const extra of extras) writer.push(extra);
    } else if (numbering !== undefined) {
      ctx.report.useStyle(word, 'list item');
      ctx.references?.place();
      let kind = ctx.numbering.kindOf(numbering.numId, numbering.level);
      if (kind === undefined) {
        ctx.report.add('unknown-numbering', ctx.place());
        kind = 'bulleted';
      }
      writer.addItem(kind, numbering.numId, numbering.level, content, [
        ...rest.map((part): Paragraph => ({ type: 'paragraph', content: part })),
        ...extras,
      ]);
    } else {
      ctx.report.useStyle(word, 'body');
      const blocks = contents.map((part): Paragraph => ({ type: 'paragraph', content: part }));
      ctx.references?.place(blocks[0]);
      for (const block of blocks) writer.push(block);
      for (const extra of extras) writer.push(extra);
    }
  };

  const paragraph = (element: XmlElement): void => {
    const properties = childOf(element, 'pPr');
    const tocBefore = ctx.tocOpen();
    const read = readParagraph(element, ctx);
    const toc = ctx.pendingToc;
    ctx.pendingToc = undefined;
    // The paragraphs of a table of contents field are not content of their own.
    const inToc = tocBefore || toc !== undefined;
    const sectionProperties = childOf(properties, 'sectPr');
    if (sectionProperties !== undefined) section(sectionProperties, true);
    if (toggleOf(properties, 'pageBreakBefore') === true) ctx.report.add('page-break', ctx.place());
    if (
      !inToc &&
      elementsOf(properties).some(
        (property) => !READ_OR_NEUTRAL_PARAGRAPH_PROPERTIES.has(property.name),
      )
    ) {
      ctx.report.add('direct-formatting', ctx.place());
    }
    const parts = [...read.parts];
    if (carried !== undefined) {
      const [first = [], ...later] = parts;
      const earlier = carried.parts.slice(0, -1);
      const last = carried.parts[carried.parts.length - 1] ?? [];
      parts.splice(0, parts.length, ...earlier, [...last, ...first], ...later);
    }
    const extras = [...(carried?.extras ?? []), ...read.extras];
    carried = undefined;
    if (read.markDeleted) carried = { parts, extras, properties };
    else emit(properties, parts, extras, inToc);
    if (toc !== undefined) {
      const text = toc.depth === undefined ? '' : `depth: ${String(toc.depth)}`;
      writer.push({ type: 'stanza', kind: TOC_STANZA_KIND, text });
      ctx.report.add('toc-field', ctx.place());
    }
  };

  const flushCarried = (): void => {
    if (carried === undefined) return;
    const { parts, extras, properties } = carried;
    carried = undefined;
    emit(properties, parts, extras, false);
  };

  const visit = (container: XmlElement): void => {
    for (const node of elementsOf(container)) {
      switch (node.name) {
        case 'p':
          paragraph(node);
          break;
        case 'tbl':
          flushCarried();
          closeGap(false);
          for (const block of importTable(node, ctx)) writer.push(block);
          ctx.references?.place();
          break;
        case 'sdt': {
          const inner = childOf(node, 'sdtContent');
          if (inner !== undefined) visit(inner);
          break;
        }
        case 'customXml':
        case 'ins':
        case 'moveTo':
          visit(node);
          break;
        case 'sectPr':
          section(node, false);
          break;
        case 'bookmarkStart':
          ctx.references?.bookmark(node.attrs['name']);
          break;
        default:
          break;
      }
    }
  };

  visit(body);
  flushCarried();
  closeGap(false);
  return writer.blocks;
}
