import { Mark, Node, mergeAttributes, type Attributes, type Extensions } from '@tiptap/core';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { BREAK_CLASS, LIST_CLASS, characterClass, markClass } from '@stanza/css';
import { isStyleName, resolveLink, type LinkSchemes } from '@stanza/core';
import { Plugin } from '@tiptap/pm/state';

/**
 * The schema of the editor (ADR 0022). Nodes and marks carry style names and structure, and no
 * visual property. Anything a library adds for appearance, such as inline styles, column widths
 * or cell alignment, is switched off here. The classes of blocks come from `ContextClasses`.
 */

/** The ID of a block. It does not survive a split, so splitting never duplicates an ID. */
const id: Attributes[string] = {
  default: null,
  rendered: false,
  keepOnSplit: false,
  parseHTML: () => null,
};

/**
 * Checks suppressed on a block, with their reasons (ADR 0110). They belong to the block's ID, so
 * they do not survive a split, and they never travel in HTML.
 */
const suppress: Attributes[string] = {
  default: null,
  rendered: false,
  keepOnSplit: false,
  parseHTML: () => null,
};

/**
 * The name of a style. It travels in the HTML of the clipboard as `data-stanza-style`, never as the
 * HTML `style` attribute. A pasted name is only kept if the stylesheet declares it (ADR 0023).
 */
export const STYLE_ATTRIBUTE = 'data-stanza-style';

const style: Attributes[string] = {
  default: null,
  rendered: true,
  parseHTML: (element) => element.getAttribute(STYLE_ATTRIBUTE),
  renderHTML: (attributes) => {
    const name: unknown = attributes['style'];
    return typeof name === 'string' ? { [STYLE_ATTRIBUTE]: name } : {};
  },
};

/** An attribute that is only data: it is never read from or written to HTML. */
const plain = (defaultValue: unknown = null): Attributes[string] => ({
  default: defaultValue,
  rendered: false,
  parseHTML: () => defaultValue,
});

const Doc = Node.create({ name: 'doc', topNode: true, content: 'block*' });

const Text = Node.create({ name: 'text', group: 'inline' });

const Paragraph = Node.create({
  name: 'paragraph',
  group: 'block listItemBlock cellBlock',
  content: 'inline*',
  addAttributes: () => ({ id, style, suppress }),
  parseHTML: () => [{ tag: 'p' }],
  renderHTML: ({ HTMLAttributes }) => ['p', HTMLAttributes, 0],
});

const Heading = Node.create({
  name: 'heading',
  group: 'block',
  content: 'inline*',
  defining: true,
  addAttributes: () => ({
    id,
    style,
    suppress,
    level: {
      default: 1,
      rendered: false,
      // The level is in the name of the element, `h1` to `h6`.
      parseHTML: (element) => Number(element.tagName.slice(1)),
    },
  }),
  parseHTML: () =>
    [1, 2, 3, 4, 5, 6].map((level) => ({ tag: `h${String(level)}`, attrs: { level } })),
  renderHTML: ({ node, HTMLAttributes }) => [`h${String(node.attrs['level'])}`, HTMLAttributes, 0],
});

const BulletList = Node.create({
  name: 'bulletList',
  group: 'block listItemBlock cellBlock',
  content: 'listItem+',
  addAttributes: () => ({ id, style, suppress }),
  parseHTML: () => [{ tag: 'ul' }],
  renderHTML: ({ HTMLAttributes }) => [
    'ul',
    mergeAttributes({ class: LIST_CLASS }, HTMLAttributes),
    0,
  ],
});

const OrderedList = Node.create({
  name: 'orderedList',
  group: 'block listItemBlock cellBlock',
  content: 'listItem+',
  addAttributes: () => ({ id, style, suppress }),
  parseHTML: () => [{ tag: 'ol' }],
  renderHTML: ({ HTMLAttributes }) => [
    'ol',
    mergeAttributes({ class: LIST_CLASS }, HTMLAttributes),
    0,
  ],
});

const ListItem = Node.create({
  name: 'listItem',
  content: 'listItemBlock*',
  defining: true,
  parseHTML: () => [{ tag: 'li' }],
  renderHTML: () => ['li', 0],
});

const CodeBlock = Node.create({
  name: 'codeBlock',
  group: 'block listItemBlock',
  content: 'text*',
  marks: '',
  code: true,
  defining: true,
  addAttributes: () => ({ id, style, suppress, language: plain() }),
  parseHTML: () => [{ tag: 'pre', preserveWhitespace: 'full' }],
  renderHTML: ({ HTMLAttributes }) => ['pre', HTMLAttributes, 0],
});

/**
 * A break between two parts (ADR 0117): an `hr` with no content, selected, copied and deleted as a
 * block. Its break style gives its look; the editor's own line is drawn by the CSS of the page.
 */
/** Marks a break in the HTML of the clipboard and of the page. */
export const BREAK_ATTRIBUTE = 'data-stanza-break';

/** The editor's own thin line across a break, so that a break is never unseen (ADR 0117). */
export const BREAK_MARK_CLASS = 'stanza-break-mark';

const Break = Node.create({
  name: 'break',
  group: 'block listItemBlock',
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes: () => ({ id, style, suppress }),
  parseHTML: () => [{ tag: 'hr' }, { tag: `div[${BREAK_ATTRIBUTE}]` }],
  // The inner element is the editor's own line, drawn whatever the style draws.
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes({ class: BREAK_CLASS, [BREAK_ATTRIBUTE]: '' }, HTMLAttributes),
    ['span', { class: BREAK_MARK_CLASS, 'aria-hidden': 'true' }],
  ],
});

/** A `stanza-<kind>` block, kept as it is and shown as a labelled box. */
export const STANZA_BLOCK_CLASS = 'stanza-block';

/** The kind and the body of a stanza block, as they travel in the clipboard HTML. */
export const KIND_ATTRIBUTE = 'data-stanza-kind';
export const TEXT_ATTRIBUTE = 'data-stanza-text';

const fromHtml = (attribute: string): Attributes[string] => ({
  default: '',
  rendered: false,
  parseHTML: (element) => element.getAttribute(attribute) ?? '',
});

const StanzaBlock = Node.create({
  name: 'stanzaBlock',
  group: 'block listItemBlock',
  atom: true,
  addAttributes: () => ({
    id,
    style,
    suppress,
    kind: fromHtml(KIND_ATTRIBUTE),
    text: fromHtml(TEXT_ATTRIBUTE),
    // The rows of a view as written in the file (ADR 0120), kept as they are until it is saved.
    written: { default: null, rendered: false },
  }),
  parseHTML: () => [{ tag: `div[${KIND_ATTRIBUTE}]` }],
  renderHTML: ({ node, HTMLAttributes }) => [
    'div',
    mergeAttributes(
      {
        class: STANZA_BLOCK_CLASS,
        [KIND_ATTRIBUTE]: String(node.attrs['kind']),
        [TEXT_ATTRIBUTE]: String(node.attrs['text']),
      },
      HTMLAttributes,
    ),
    `stanza-${String(node.attrs['kind'])}`,
  ],
});

/** A figure (ADR 0102): an image at the top level, drawn by `FigureView`. */
export const FIGURE_CLASS = 'stanza-figure';

/** The image and its properties as they travel in the clipboard HTML. */
export const SRC_ATTRIBUTE = 'data-stanza-src';
export const ALT_ATTRIBUTE = 'data-stanza-alt';
export const SIZE_ATTRIBUTE = 'data-stanza-size';
export const DECORATIVE_ATTRIBUTE = 'data-stanza-decorative';
/** The source of a Mermaid diagram (ADR 0104), which a diagram has in place of an image. */
export const MERMAID_ATTRIBUTE = 'data-stanza-mermaid';

const Figure = Node.create({
  name: 'figure',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes: () => ({
    id,
    style,
    suppress,
    src: fromHtml(SRC_ATTRIBUTE),
    mermaid: {
      default: null,
      rendered: false,
      parseHTML: (element) => element.getAttribute(MERMAID_ATTRIBUTE),
    },
    alt: fromHtml(ALT_ATTRIBUTE),
    size: {
      default: null,
      rendered: false,
      parseHTML: (element) => (element.getAttribute(SIZE_ATTRIBUTE) === 'half' ? 'half' : null),
    },
    decorative: {
      default: null,
      rendered: false,
      parseHTML: (element) => (element.getAttribute(DECORATIVE_ATTRIBUTE) === 'true' ? true : null),
    },
  }),
  parseHTML: () => [{ tag: `figure[${SRC_ATTRIBUTE}]` }, { tag: `figure[${MERMAID_ATTRIBUTE}]` }],
  renderHTML: ({ node, HTMLAttributes }) => [
    'figure',
    mergeAttributes(
      {
        class: FIGURE_CLASS,
        ...(typeof node.attrs['mermaid'] === 'string'
          ? { [MERMAID_ATTRIBUTE]: node.attrs['mermaid'] }
          : { [SRC_ATTRIBUTE]: String(node.attrs['src']) }),
        [ALT_ATTRIBUTE]: String(node.attrs['alt']),
        ...(node.attrs['size'] === 'half' ? { [SIZE_ATTRIBUTE]: 'half' } : {}),
        ...(node.attrs['decorative'] === true ? { [DECORATIVE_ATTRIBUTE]: 'true' } : {}),
      },
      HTMLAttributes,
    ),
  ],
});

/** The side of a caption as it travels in the clipboard HTML. */
export const CAPTION_ATTRIBUTE = 'data-stanza-caption';

/**
 * The caption of a figure or table (ADR 0102): text in the style `caption`, before the block it
 * belongs to (`side` is `above`) or after it (`below`). It is not a block of the document: the
 * conversion makes it the caption of its block.
 */
const Caption = Node.create({
  name: 'caption',
  group: 'block',
  content: 'inline*',
  defining: true,
  addAttributes: () => ({
    side: {
      default: 'below',
      rendered: false,
      parseHTML: (element) =>
        element.getAttribute(CAPTION_ATTRIBUTE) === 'above' ? 'above' : 'below',
    },
  }),
  parseHTML: () => [{ tag: `p[${CAPTION_ATTRIBUTE}]` }],
  renderHTML: ({ node }) => ['p', { [CAPTION_ATTRIBUTE]: String(node.attrs['side']) }, 0],
});

/** A reference whose text Stanza computes, "Figure 3" (ADR 0102), drawn by `NumberRefView`. */
export const NUMBER_REF_CLASS = 'stanza-number-ref';
export const TARGET_ATTRIBUTE = 'data-stanza-number';
export const LABEL_ATTRIBUTE = 'data-stanza-label';

const NumberRef = Node.create({
  name: 'numberRef',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({
    target: fromHtml(TARGET_ATTRIBUTE),
    label: fromHtml(LABEL_ATTRIBUTE),
  }),
  parseHTML: () => [{ tag: `span[${TARGET_ATTRIBUTE}]` }],
  // The label stands in the clipboard as text; the number is drawn, never stored.
  renderHTML: ({ node }) => [
    'span',
    {
      class: NUMBER_REF_CLASS,
      [TARGET_ATTRIBUTE]: String(node.attrs['target']),
      [LABEL_ATTRIBUTE]: String(node.attrs['label']),
    },
    String(node.attrs['label']),
  ],
});

// Merged cells and resizable columns are not part of the document, so these attributes only
// exist because the table commands of the library read them.
const cellAttributes = (): Attributes => ({
  colspan: plain(1),
  rowspan: plain(1),
  colwidth: plain(),
});

const TableNode = Table.configure({ resizable: false }).extend({
  group: 'block listItemBlock',
  content: 'tableRow*',
  addAttributes: () => ({
    id,
    style,
    suppress,
    widths: plain(),
    recordType: plain(),
    form: plain(),
  }),
  // The library's own view writes a wrapper, column groups and inline widths.
  addNodeView: () => null,
  renderHTML: ({ HTMLAttributes }) => ['table', HTMLAttributes, ['tbody', 0]],
});

// A cell holds paragraphs and lists (ADR 0048). The paragraphs take the cell style of the table.
const Cell = TableCell.extend({
  content: 'cellBlock+',
  addAttributes: cellAttributes,
  renderHTML: () => ['td', 0],
});

const HeaderCell = TableHeader.extend({
  content: 'cellBlock+',
  addAttributes: cellAttributes,
  renderHTML: () => ['th', 0],
});

// The marks are declared in canonical order (ADR 0005), which is also their order in a run.
export const LINK_SOURCE_ATTRIBUTE = 'data-stanza-href';

const linkAttributes = (href: string, schemes: LinkSchemes): Record<string, string> => {
  const target = resolveLink(href, schemes);
  return {
    ...(!target.ok || target.href !== href ? { [LINK_SOURCE_ATTRIBUTE]: href } : {}),
    class: markClass('link'),
    ...(target.ok ? { href: target.href } : { title: target.message }),
  };
};

const Link = Mark.create<{ schemes: () => LinkSchemes }, { views: Set<() => void> }>({
  name: 'link',
  inclusive: false,
  addOptions: () => ({ schemes: () => ({}) }),
  addStorage: () => ({ views: new Set() }),
  addAttributes: () => ({ href: plain('') }),
  parseHTML: () => [
    {
      tag: 'a[href]',
      getAttrs: (element) => ({
        href: element.getAttribute(LINK_SOURCE_ATTRIBUTE) ?? element.getAttribute('href'),
      }),
    },
  ],
  renderHTML({ mark }) {
    return ['a', linkAttributes(String(mark.attrs['href']), this.options.schemes()), 0];
  },
  addMarkView() {
    return ({ mark }) => {
      const dom = document.createElement('a');
      const refresh = (): void => {
        dom.removeAttribute('href');
        dom.removeAttribute('title');
        for (const [name, value] of Object.entries(
          linkAttributes(String(mark.attrs['href']), this.options.schemes()),
        )) {
          dom.setAttribute(name, value);
        }
      };
      refresh();
      this.storage.views.add(refresh);
      return {
        dom,
        contentDOM: dom,
        destroy: () => {
          this.storage.views.delete(refresh);
        },
      };
    };
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        view: () => {
          let previous = this.options.schemes();
          return {
            update: () => {
              const next = this.options.schemes();
              if (next === previous) return;
              previous = next;
              for (const refresh of this.storage.views) refresh();
            },
          };
        },
      }),
    ];
  },
});

const CharacterStyle = Mark.create({
  name: 'style',
  excludes: '',
  addAttributes: () => ({
    name: {
      default: '',
      rendered: false,
      parseHTML: (element) => element.getAttribute(STYLE_ATTRIBUTE) ?? '',
    },
  }),
  parseHTML: () => [{ tag: `span[${STYLE_ATTRIBUTE}]` }],
  renderHTML: ({ mark }) => {
    const name = String(mark.attrs['name']);
    return isStyleName(name)
      ? ['span', { class: characterClass(name), [STYLE_ATTRIBUTE]: name }, 0]
      : ['span', 0];
  },
});

const Strong = Mark.create({
  name: 'strong',
  parseHTML: () => [{ tag: 'strong' }, { tag: 'b' }],
  renderHTML: () => ['strong', { class: markClass('strong') }, 0],
});

const Emphasis = Mark.create({
  name: 'emphasis',
  parseHTML: () => [{ tag: 'em' }, { tag: 'i' }],
  renderHTML: () => ['em', { class: markClass('emphasis') }, 0],
});

const Code = Mark.create({
  name: 'code',
  parseHTML: () => [{ tag: 'code' }],
  renderHTML: () => ['code', { class: markClass('code') }, 0],
});

/** The document schema, with live destinations for project links but no editing commands. */
export function schemaExtensions(schemes: () => LinkSchemes = () => ({})): Extensions {
  return [
    Doc,
    Text,
    NumberRef,
    Paragraph,
    Heading,
    BulletList,
    OrderedList,
    ListItem,
    CodeBlock,
    Break,
    StanzaBlock,
    Figure,
    Caption,
    TableNode,
    TableRow,
    Cell,
    HeaderCell,
    Link.configure({ schemes }),
    CharacterStyle,
    Strong,
    Emphasis,
    Code,
  ];
}
