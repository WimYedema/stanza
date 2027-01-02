import {
  breakStyles,
  isStyleName,
  resolveLink,
  type LinkSchemes,
  type Stylesheet,
  isNodeId,
  parsePropertyAtom,
} from '@stanza/core';
import { isAllowedHref } from './commands.js';
import type { Notice } from './notice.js';
import {
  BREAK_ATTRIBUTE,
  KIND_ATTRIBUTE,
  LABEL_ATTRIBUTE,
  POINTS_AT_ATTRIBUTE,
  PROPERTY_ATTRIBUTE,
  TARGET_ATTRIBUTE,
  LINK_SOURCE_ATTRIBUTE,
  PREFIX_ATTRIBUTE,
  COMMENTS_ATTRIBUTE,
  RECORDS_ATTRIBUTE,
  commentsFromHtml,
  STYLE_ATTRIBUTE,
  recordsFromHtml,
  TEXT_ATTRIBUTE,
  VALUE_ATTRIBUTE,
} from './schema.js';

/**
 * Cleans pasted HTML before the editor reads it (ADR 0023). Only structure that the document can
 * hold is kept, and no attribute: not `style`, `class` or `id`, and nothing of fonts, sizes or colors.
 * What the editor writes itself, the names of styles and the body of stanza blocks, travels in
 * data attributes and is kept when the stylesheet knows the name.
 */

/** Where ProseMirror says, on the first element it copies, that it is a part of its parents. */
const SLICE_ATTRIBUTE = 'data-pm-slice';

/** Elements that are kept as they are, without attributes. */
const KEPT = new Set([
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'pre',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'code',
]);

/** The parts of a table, which are unwrapped when the table is inside a cell. */
const NESTED_TABLE = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr']);

/** Elements whose names of paragraph styles are kept. */
const PARAGRAPH_STYLED = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'pre', 'ul', 'ol']);

/** Elements that are not content at all, with everything in them. */
const DROPPED = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'head',
  'title',
  'meta',
  'link',
  'noscript',
  'template',
  'svg',
  'math',
  'img',
  'video',
  'audio',
  'canvas',
  'form',
  'input',
  'select',
  'textarea',
  'button',
]);

const BLOCKS = 'p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,table,pre';
const KIND = /^[a-z][a-z0-9-]*$/;

/** The value of one property of an inline `style` attribute, in lower case. */
function declared(element: Element, property: string): string | undefined {
  for (const part of (element.getAttribute('style') ?? '').split(';')) {
    const [name = '', ...value] = part.split(':');
    if (name.trim().toLowerCase() === property) return value.join(':').trim().toLowerCase();
  }
  return undefined;
}

const isBold = (weight: string): boolean =>
  weight === 'bold' || weight === 'bolder' || Number(weight) >= 600;

/** Whether an element is a reference with computed text as the editor copies it. */
function computedReference(from: Element): boolean {
  if (isNodeId(from.getAttribute(TARGET_ATTRIBUTE) ?? '')) return true;
  const target = from.getAttribute(POINTS_AT_ATTRIBUTE) ?? '';
  const property = from.getAttribute(PROPERTY_ATTRIBUTE);
  return (
    property !== null &&
    parsePropertyAtom(target === '' ? property : `${property}:${target}`) !== undefined
  );
}

const isItalic = (style: string): boolean => style === 'italic' || style === 'oblique';

/**
 * The HTML of a paste, reduced to the structure of the document. Where the paste lands in a table
 * cell (`intoCell`), it is reduced further to what a cell holds: paragraphs and lists (ADR 0048).
 */
export function normalizePastedHtml(
  html: string,
  stylesheet: Stylesheet,
  intoCell = false,
  schemes: LinkSchemes = {},
  notice: (notice: Notice) => void = () => undefined,
): string {
  const source = new DOMParser().parseFromString(html, 'text/html');
  const out = source.implementation.createHTMLDocument('');

  const styleName = (element: Element, known: ReadonlyMap<unknown, unknown>): string | null => {
    const name = element.getAttribute(STYLE_ATTRIBUTE);
    return name !== null && isStyleName(name) && known.has(name) ? name : null;
  };

  const copy = (from: Node, into: Node): void => {
    for (const child of Array.from(from.childNodes)) {
      if (child.nodeType === 3) {
        into.appendChild(out.createTextNode(child.textContent ?? ''));
      } else if (child.nodeType === 1) {
        element(child as Element, into);
      }
    }
  };

  /** Writes the children of `from` into a new element, or straight into `into` when it is null. */
  const wrap = (from: Element, into: Node, tag: string | null, attrs: object = {}): void => {
    if (tag === null) {
      copy(from, into);
      return;
    }
    const made = out.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) made.setAttribute(name, String(value));
    into.appendChild(made);
    copy(from, made);
  };

  /** Keeps the author comments of a block copied from the editor (ADR 0192). */
  const keepComments = (from: Element, made: Element): void => {
    const comments = commentsFromHtml(from.getAttribute(COMMENTS_ATTRIBUTE));
    if (comments !== null) made.setAttribute(COMMENTS_ATTRIBUTE, JSON.stringify(comments));
  };

  const element = (from: Element, into: Node): void => {
    const tag = from.tagName.toLowerCase();
    if (DROPPED.has(tag)) return;
    if (tag === 'br') {
      into.appendChild(out.createTextNode(' '));
      return;
    }
    if (tag === 'a') {
      const href = from.getAttribute(LINK_SOURCE_ATTRIBUTE) ?? from.getAttribute('href') ?? '';
      if (isAllowedHref(href, schemes)) wrap(from, into, 'a', { href: href.trim() });
      else {
        if (href !== '') {
          const target = resolveLink(href, schemes);
          notice({
            code: 'paste-link-dropped',
            message: `The link "${href}" was removed from pasted text. ${target.ok ? 'This destination is not allowed.' : target.message}`,
          });
        }
        copy(from, into);
      }
      return;
    }
    if (tag === 'strong' || tag === 'b') {
      const weight = declared(from, 'font-weight');
      // Google Docs wraps a whole paste in a `b` that is not bold.
      if (weight !== undefined && !isBold(weight)) copy(from, into);
      else wrap(from, into, 'strong');
      return;
    }
    if (tag === 'em' || tag === 'i') {
      const style = declared(from, 'font-style');
      if (style !== undefined && !isItalic(style)) copy(from, into);
      else wrap(from, into, 'em');
      return;
    }
    if (tag === 'sub' || tag === 'sup') {
      wrap(from, into, tag);
      return;
    }
    if (tag === 'hr' || (tag === 'div' && from.hasAttribute(BREAK_ATTRIBUTE))) {
      // A break, copied from the editor or from a page (ADR 0129); a cell holds none (ADR 0117).
      if (intoCell || from.parentElement?.closest('td, th') != null) return;
      const made = out.createElement('hr');
      const style = styleName(from, breakStyles(stylesheet));
      if (style !== null) made.setAttribute(STYLE_ATTRIBUTE, style);
      keepComments(from, made);
      into.appendChild(made);
      return;
    }
    if (tag === 'div' && from.hasAttribute(KIND_ATTRIBUTE)) {
      // A stanza block does not fit in a cell.
      if (intoCell || from.parentElement?.closest('td, th') != null) return;
      const kind = from.getAttribute(KIND_ATTRIBUTE) ?? '';
      if (!KIND.test(kind)) return;
      const made = out.createElement('div');
      made.setAttribute(KIND_ATTRIBUTE, kind);
      made.setAttribute(TEXT_ATTRIBUTE, from.getAttribute(TEXT_ATTRIBUTE) ?? '');
      const style = styleName(from, stylesheet.paragraphStyles);
      if (style !== null) made.setAttribute(STYLE_ATTRIBUTE, style);
      keepComments(from, made);
      into.appendChild(made);
      return;
    }
    if (tag === 'div') {
      // A division of text is a paragraph, and a division of blocks is only a container.
      wrap(from, into, from.querySelector(BLOCKS) === null ? 'p' : null);
      return;
    }
    if (tag === 'span') {
      // A reference with computed text (ADRs 0102, 0178), copied from the editor.
      const kept = from.hasAttribute(TARGET_ATTRIBUTE)
        ? [TARGET_ATTRIBUTE, LABEL_ATTRIBUTE]
        : from.hasAttribute(PROPERTY_ATTRIBUTE)
          ? [PROPERTY_ATTRIBUTE, POINTS_AT_ATTRIBUTE, LABEL_ATTRIBUTE]
          : [];
      if (computedReference(from)) {
        wrap(
          from,
          into,
          'span',
          Object.fromEntries(kept.map((name) => [name, from.getAttribute(name) ?? ''])),
        );
        return;
      }
    }
    if (tag === 'span' && from.hasAttribute(STYLE_ATTRIBUTE)) {
      const style = styleName(from, stylesheet.characterStyles);
      wrap(
        from,
        into,
        style === null ? null : 'span',
        style === null ? {} : { [STYLE_ATTRIBUTE]: style },
      );
      return;
    }
    if (tag === 'li' && from.hasAttribute(PREFIX_ATTRIBUTE)) {
      // A line of a record's fields holds its name apart from its value (ADR 0137): it is pasted as
      // the file writes it. A chosen line has its name in its text already, and a part of one value,
      // copied alone, is only text (B-468).
      const made = out.createElement('li');
      const alone = from.hasAttribute(SLICE_ATTRIBUTE) && from.nextElementSibling === null;
      if (!alone && !from.hasAttribute(VALUE_ATTRIBUTE)) {
        made.append(from.getAttribute(PREFIX_ATTRIBUTE) ?? '');
      }
      into.appendChild(made);
      copy(from, made);
      return;
    }
    if (KEPT.has(tag)) {
      // A cell holds paragraphs and lists (ADR 0048): a table in a cell is flattened into the text
      // of its cells, a heading or code there is a paragraph, and the blocks of a cell take the
      // cell style, so they keep no style name.
      const inCell = intoCell || from.parentElement?.closest('td, th') != null;
      if (inCell && NESTED_TABLE.has(tag)) {
        copy(from, into);
        return;
      }
      if (inCell && (tag === 'td' || tag === 'th' || tag === 'pre' || /^h[1-6]$/.test(tag))) {
        wrap(from, into, 'p');
        return;
      }
      const known = tag === 'table' ? stylesheet.tableStyles : stylesheet.paragraphStyles;
      const styled = (tag === 'table' || PARAGRAPH_STYLED.has(tag)) && !inCell;
      const style = styled ? styleName(from, known) : null;
      const records = /^h[1-6]$/.test(tag)
        ? recordsFromHtml(from.getAttribute(RECORDS_ATTRIBUTE))
        : null;
      const comments = inCell ? null : commentsFromHtml(from.getAttribute(COMMENTS_ATTRIBUTE));
      wrap(from, into, tag, {
        ...(comments === null ? {} : { [COMMENTS_ATTRIBUTE]: JSON.stringify(comments) }),
        ...(style === null ? {} : { [STYLE_ATTRIBUTE]: style }),
        ...(records === null ? {} : { [RECORDS_ATTRIBUTE]: JSON.stringify(records) }),
      });
      return;
    }
    // Anything else is only a wrapper. Bold, italic and a script written as styles are marks.
    const weight = declared(from, 'font-weight');
    const italic = declared(from, 'font-style');
    const script = declared(from, 'vertical-align');
    const marks = [
      ...(weight !== undefined && isBold(weight) ? ['strong'] : []),
      ...(italic !== undefined && isItalic(italic) ? ['em'] : []),
      // Google Docs writes superscript this way; a cell may have `top` or `middle`.
      ...(script === 'super' ? ['sup'] : script === 'sub' ? ['sub'] : []),
    ];
    let target = into;
    for (const mark of marks) {
      const made = out.createElement(mark);
      target.appendChild(made);
      target = made;
    }
    copy(from, target);
  };

  copy(source.body, out.body);
  settleEmptyParagraphs(out.body, intoCell, notice);
  return out.body.innerHTML;
}

/** Text blocks whose leading spaces and tabs are dropped: an indent belongs to the style. */
const TEXT_BLOCKS = 'p, h1, h2, h3, h4, h5, h6, li';

const isBlank = (node: Node): boolean => (node.textContent ?? '').trim() === '';
const isParagraph = (node: Node | null): node is Element =>
  node?.nodeType === 1 && (node as Element).tagName === 'P';

/**
 * Empty paragraphs, which Word authors use for space, as Word import treats them (ADR 0129, ADR
 * 0117): a run between two paragraphs at the top level becomes one break, and one anywhere else is
 * dropped. Also drops the white space at the start of every text block.
 */
function settleEmptyParagraphs(
  body: HTMLElement,
  intoCell: boolean,
  notice: (notice: Notice) => void,
): void {
  let before: Node | null = null;
  let run: Element[] = [];
  let madeBreak = false;
  for (const node of Array.from(body.childNodes)) {
    if (node.nodeType === 3 && isBlank(node)) continue;
    if (isParagraph(node) && isBlank(node)) {
      run.push(node);
      continue;
    }
    if (run.length > 0 && !intoCell && isParagraph(before) && isParagraph(node)) {
      run.shift()?.replaceWith(body.ownerDocument.createElement('hr'));
      madeBreak = true;
    }
    for (const empty of run) empty.remove();
    run = [];
    before = node;
  }
  for (const empty of run) empty.remove();
  for (const paragraph of Array.from(body.querySelectorAll('p'))) {
    if (isBlank(paragraph)) paragraph.remove();
  }
  for (const block of Array.from(body.querySelectorAll(TEXT_BLOCKS))) trimStart(block);
  if (madeBreak) {
    notice({
      code: 'paste-empty-paragraph-break',
      message:
        'Empty paragraphs between two paragraphs became a break; remove those that were only space.',
    });
  }
}

/** Drops the white space at the start of a block, across the text nodes it begins with. */
function trimStart(block: Element): void {
  const walker = block.ownerDocument.createTreeWalker(block, 4 /* NodeFilter.SHOW_TEXT */);
  for (let text = walker.nextNode(); text !== null; text = walker.nextNode()) {
    // The text of a nested block is that block's own.
    if (text.parentElement?.closest(TEXT_BLOCKS) !== block) return;
    const kept = (text.textContent ?? '').replace(/^\s+/, '');
    text.textContent = kept;
    if (kept !== '') return;
  }
}
