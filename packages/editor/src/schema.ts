import {
  Extension,
  Mark,
  Node,
  mergeAttributes,
  type Attributes,
  type Extensions,
} from '@tiptap/core';
import type { Schema } from '@tiptap/pm/model';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import {
  BREAK_CLASS,
  CAPTION_ATTRIBUTE,
  LIST_CLASS,
  RECORD_FIELDS_CLASS,
  characterClass,
  markClass,
  noteClass,
  tableClass,
} from '@stanza/css';
import {
  RESERVED_TABLE_STYLE,
  isRecordName,
  isStyleName,
  resolveLink,
  type HeadingRecords,
  type LinkSchemes,
  SCRIPT_MARKS,
  type ScriptMarkName,
} from '@stanza/core';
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
 * The author comments of a block (ADR 0192). They belong to the block, so they do not survive a
 * split, and they travel in the HTML of the clipboard, so that they are copied with it.
 */
export const COMMENTS_ATTRIBUTE = 'data-stanza-comments';

const comments: Attributes[string] = {
  default: null,
  rendered: true,
  keepOnSplit: false,
  parseHTML: (element) => commentsFromHtml(element.getAttribute(COMMENTS_ATTRIBUTE)),
  renderHTML: (attributes) => {
    const value = readComments(attributes['comments']);
    return value === undefined || value.length === 0
      ? {}
      : { [COMMENTS_ATTRIBUTE]: JSON.stringify(value) };
  },
};

/** The author comments of a block as the clipboard holds them; null when it holds anything else. */
export function commentsFromHtml(text: string | null): readonly string[] | null {
  if (text === null) return null;
  try {
    return readComments(JSON.parse(text)) ?? null;
  } catch {
    return null;
  }
}

/** A value read as author comments; undefined when it is not a list of texts. */
export function readComments(value: unknown): readonly string[] | undefined {
  return Array.isArray(value) && value.every((each) => typeof each === 'string')
    ? value
    : undefined;
}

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

/**
 * What a heading says of the headings below it: that they are records (ADR 0176), as a
 * `HeadingRecords` of core. It belongs to the block, so it does not survive a split, and it travels
 * in the HTML of the clipboard, so that a copied section keeps its records.
 */
export const RECORDS_ATTRIBUTE = 'data-stanza-records';

const records: Attributes[string] = {
  default: null,
  rendered: true,
  keepOnSplit: false,
  parseHTML: (element) => recordsFromHtml(element.getAttribute(RECORDS_ATTRIBUTE)),
  renderHTML: (attributes) => {
    const value: unknown = attributes['records'];
    return value === null ? {} : { [RECORDS_ATTRIBUTE]: JSON.stringify(value) };
  },
};

/** The `records` of a heading as the clipboard holds them; null when it holds anything else. */
export function recordsFromHtml(text: string | null): HeadingRecords | null {
  if (text === null) return null;
  try {
    return readHeadingRecords(JSON.parse(text)) ?? null;
  } catch {
    return null;
  }
}

/** A value read as the `records` of a heading; undefined when it is not one. */
export function readHeadingRecords(value: unknown): HeadingRecords | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { type, set, body, title } = value as Readonly<Record<string, unknown>>;
  const name = (each: unknown): each is string => typeof each === 'string' && isRecordName(each);
  if (!name(type)) return undefined;
  if (set !== undefined && !name(set)) return undefined;
  if (body !== undefined && !name(body)) return undefined;
  if (title !== undefined && !name(title)) return undefined;
  return {
    type,
    ...(set !== undefined ? { set } : {}),
    ...(body !== undefined ? { body } : {}),
    ...(title !== undefined ? { title } : {}),
  };
}

/** An attribute that is only data: it is never read from or written to HTML. */
const plain = (defaultValue: unknown = null): Attributes[string] => ({
  default: defaultValue,
  rendered: false,
  parseHTML: () => defaultValue,
});

/**
 * The blocks of a document. A caption stands only right before or right after a figure, table or
 * view, so no edit can put anything between a block and its caption, or leave a caption that belongs
 * to nothing (ADR 0137).
 */
const Doc = Node.create({
  name: 'doc',
  topNode: true,
  content: '(block | captionAbove captionable | captionable captionBelow)*',
  // The author comments about the document and those after the last block (ADR 0192).
  addAttributes: () => ({ comments: plain(), endComments: plain() }),
});

const Text = Node.create({ name: 'text', group: 'inline' });

const Paragraph = Node.create({
  name: 'paragraph',
  group: 'block listItemBlock cellBlock',
  content: 'inline*',
  addAttributes: () => ({ id, style, suppress, comments }),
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
    comments,
    records,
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
  addAttributes: () => ({ id, style, suppress, comments }),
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
  addAttributes: () => ({ id, style, suppress, comments }),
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
  addAttributes: () => ({ id, style, suppress, comments, language: plain() }),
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
  addAttributes: () => ({ id, style, suppress, comments }),
  parseHTML: () => [{ tag: 'hr' }, { tag: `div[${BREAK_ATTRIBUTE}]` }],
  // The inner element is the editor's own line, drawn whatever the style draws.
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes({ class: BREAK_CLASS, [BREAK_ATTRIBUTE]: '' }, HTMLAttributes),
    ['span', { class: BREAK_MARK_CLASS, 'aria-hidden': 'true' }],
  ],
});

/** A `keimeno-<kind>` block, kept as it is and shown as a labelled box. */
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
  group: 'block listItemBlock captionable',
  atom: true,
  addAttributes: () => ({
    id,
    style,
    suppress,
    comments,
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
  group: 'block captionable',
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes: () => ({
    id,
    style,
    suppress,
    comments,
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
export { CAPTION_ATTRIBUTE };

/** The side of a caption: before the block it belongs to, or after it. */
export type CaptionSide = 'above' | 'below';

/** The node of a caption on each side (ADR 0137). */
export const CAPTION_NODE: Readonly<Record<CaptionSide, string>> = {
  above: 'captionAbove',
  below: 'captionBelow',
};

/** Whether a node is a caption, and on which side of its block. */
export function captionSide(node: { readonly type: { readonly name: string } } | null | undefined) {
  const name = node?.type.name;
  return name === CAPTION_NODE.above ? 'above' : name === CAPTION_NODE.below ? 'below' : undefined;
}

export const isCaption = (node: { readonly type: { readonly name: string } } | null | undefined) =>
  captionSide(node) !== undefined;

/**
 * The caption of a figure or table (ADR 0102): text in the style `caption`, before the block it
 * belongs to or after it. It is not a block of the document: the conversion makes it the caption
 * of its block. Each side is a node of its own, so that the content of the document can say where
 * a caption may stand: only right before or right after a block that takes one (ADR 0137).
 */
const captionNode = (side: CaptionSide): Node =>
  Node.create({
    name: CAPTION_NODE[side],
    group: 'caption',
    content: 'inline*',
    defining: true,
    parseHTML: () =>
      side === 'above'
        ? [{ tag: `p[${CAPTION_ATTRIBUTE}="above"]`, priority: 60 }]
        : [{ tag: `p[${CAPTION_ATTRIBUTE}]` }],
    renderHTML: () => ['p', { [CAPTION_ATTRIBUTE]: side }, 0],
  });

/** The name, the written start and the chosen value of a record field in the clipboard HTML. */
export const FIELD_ATTRIBUTE = 'data-stanza-field';
export const PREFIX_ATTRIBUTE = 'data-stanza-prefix';
export const VALUE_ATTRIBUTE = 'data-stanza-value';

/** The nodes of the list of fields of a record in a section (ADR 0137). */
export const RECORD_FIELDS_NODE = 'recordFields';
export const RECORD_FIELD_NODE = 'recordField';
export const RECORD_CHOICE_NODE = 'recordChoice';

/**
 * The list of fields under the heading of a record in a section (ADR 0137), which the file writes
 * as a bulleted list of `name: value`. The editor makes one of a record's list, and a list again
 * when the section stops being a record; it is drawn as a key-value table (ADR 0118).
 */
const RecordFields = Node.create({
  name: RECORD_FIELDS_NODE,
  group: 'block',
  content: 'recordLine+',
  addAttributes: () => ({ id, style, suppress, comments }),
  parseHTML: () => [{ tag: `ul[${FIELD_ATTRIBUTE}]`, priority: 60 }],
  renderHTML: ({ HTMLAttributes }) => [
    'ul',
    mergeAttributes(
      {
        class: `${RECORD_FIELDS_CLASS} ${tableClass(RESERVED_TABLE_STYLE)}`,
        [FIELD_ATTRIBUTE]: '',
      },
      HTMLAttributes,
    ),
    0,
  ],
});

/**
 * A line of fields whose value is typed. The name of a field of the record type is an attribute,
 * which no edit can change, and the text is the value; `prefix` is the name as it is written, with
 * its colon and space. A line that names no field of the type has no name, and its text is the
 * whole line, so that it can be put right.
 */
const RecordField = Node.create({
  name: RECORD_FIELD_NODE,
  group: 'recordLine',
  content: 'text*',
  marks: '',
  defining: true,
  addAttributes: () => ({ name: fromHtml(FIELD_ATTRIBUTE), prefix: fromHtml(PREFIX_ATTRIBUTE) }),
  parseHTML: () => [{ tag: `li[${FIELD_ATTRIBUTE}]` }],
  renderHTML: ({ node }) => [
    'li',
    {
      [FIELD_ATTRIBUTE]: String(node.attrs['name']),
      [PREFIX_ATTRIBUTE]: String(node.attrs['prefix']),
    },
    0,
  ],
});

/** A line of fields whose value is chosen, from a list or with a check box: it holds no text. */
const RecordChoice = Node.create({
  name: RECORD_CHOICE_NODE,
  group: 'recordLine',
  atom: true,
  selectable: true,
  addAttributes: () => ({
    name: fromHtml(FIELD_ATTRIBUTE),
    prefix: fromHtml(PREFIX_ATTRIBUTE),
    value: fromHtml(VALUE_ATTRIBUTE),
  }),
  parseHTML: () => [{ tag: `li[${VALUE_ATTRIBUTE}]`, priority: 60 }],
  renderHTML: ({ node }) => [
    'li',
    {
      [FIELD_ATTRIBUTE]: String(node.attrs['name']),
      [PREFIX_ATTRIBUTE]: String(node.attrs['prefix']),
      [VALUE_ATTRIBUTE]: String(node.attrs['value']),
    },
    recordLineText(node),
  ],
});

/** A value after the name as it is written: an empty value leaves only `name:`. */
export const joinedLine = (prefix: string, value: string): string =>
  value === '' ? prefix.trimEnd() : `${prefix}${value}`;

/** The text of a line of fields as the file writes it, `name: value` (ADR 0137). */
export function recordLineText(node: {
  readonly type: { readonly name: string };
  readonly attrs: Readonly<Record<string, unknown>>;
  readonly textContent: string;
}): string {
  const prefix = String(node.attrs['prefix']);
  if (node.type.name === RECORD_CHOICE_NODE) return joinedLine(prefix, String(node.attrs['value']));
  return node.attrs['name'] === '' ? node.textContent : joinedLine(prefix, node.textContent);
}

/** A reference whose text Stanza computes, "Figure 3" (ADR 0102), drawn by `NumberRefView`. */ export const NUMBER_REF_CLASS =
  'stanza-number-ref';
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

/** A reference that shows a property (ADR 0178), drawn by `PropertyRefView`. */
export const PROPERTY_REF_CLASS = 'stanza-property-ref';
export const PROPERTY_REF_NODE = 'propertyRef';
export const PROPERTY_ATTRIBUTE = 'data-stanza-property';
export const POINTS_AT_ATTRIBUTE = 'data-stanza-points-at';

const PropertyRef = Node.create({
  name: PROPERTY_REF_NODE,
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({
    property: fromHtml(PROPERTY_ATTRIBUTE),
    // What it points at; empty for a value of this document.
    target: fromHtml(POINTS_AT_ATTRIBUTE),
    label: fromHtml(LABEL_ATTRIBUTE),
  }),
  parseHTML: () => [{ tag: `span[${PROPERTY_ATTRIBUTE}]` }],
  renderHTML: ({ node }) => [
    'span',
    {
      class: PROPERTY_REF_CLASS,
      [PROPERTY_ATTRIBUTE]: String(node.attrs['property']),
      [POINTS_AT_ATTRIBUTE]: String(node.attrs['target']),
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

/** The labels of the kinds of note, as the editor heads them until the stylesheet does (ADR 0157). */
export const NOTE_LABELS: Readonly<Record<string, string>> = {
  note: 'Note',
  tip: 'Tip',
  important: 'Important',
  warning: 'Warning',
  caution: 'Caution',
};

/**
 * A note set apart in a frame (ADR 0157): its kind, and paragraphs and lists. The frame and its
 * label are drawn from its class and `data-label`; the text is its own.
 */
const NoteNode = Node.create({
  name: 'note',
  group: 'block',
  content: 'cellBlock+',
  defining: true,
  addAttributes: () => ({
    id,
    style,
    suppress,
    comments,
    kind: { default: 'note', rendered: false },
  }),
  parseHTML: () => [{ tag: 'aside.stanza-note' }],
  renderHTML: ({ node, HTMLAttributes }) => {
    const kind = String(node.attrs['kind']);
    const own: unknown = node.attrs['style'];
    return [
      'aside',
      {
        ...HTMLAttributes,
        class: [
          HTMLAttributes['class'],
          'stanza-note',
          noteClass(kind),
          typeof own === 'string' ? noteClass(own) : '',
        ]
          .filter((each) => typeof each === 'string' && each !== '')
          .join(' '),
        'data-label': NOTE_LABELS[kind] ?? 'Note',
        role: 'note',
      },
      0,
    ];
  },
});

const TableNode = Table.configure({ resizable: false }).extend({
  group: 'block listItemBlock captionable',
  content: 'tableRow*',
  addAttributes: () => ({
    id,
    style,
    suppress,
    comments,
    widths: plain(),
    align: plain(),
    fill: plain(),
    groupRows: plain(),
    footerRow: plain(),
    recordType: plain(),
    set: plain(),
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

/** What a link says on hover, such as the definition of the term it uses (ADR 0158). */
export type LinkTitles = (href: string) => string | undefined;

const linkAttributes = (
  href: string,
  schemes: LinkSchemes,
  titles: LinkTitles,
): Record<string, string> => {
  const target = resolveLink(href, schemes);
  const title = target.ok ? titles(href) : target.message;
  return {
    ...(!target.ok || target.href !== href ? { [LINK_SOURCE_ATTRIBUTE]: href } : {}),
    class: markClass('link'),
    ...(target.ok ? { href: target.href } : {}),
    ...(title !== undefined ? { title } : {}),
  };
};

const Link = Mark.create<
  { schemes: () => LinkSchemes; titles: () => LinkTitles },
  { views: Set<() => void> }
>({
  name: 'link',
  inclusive: false,
  addOptions: () => ({ schemes: () => ({}), titles: () => () => undefined }),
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
    return [
      'a',
      linkAttributes(String(mark.attrs['href']), this.options.schemes(), this.options.titles()),
      0,
    ];
  },
  addMarkView() {
    return ({ mark }) => {
      const dom = document.createElement('a');
      const refresh = (): void => {
        dom.removeAttribute('href');
        dom.removeAttribute('title');
        for (const [name, value] of Object.entries(
          linkAttributes(String(mark.attrs['href']), this.options.schemes(), this.options.titles()),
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
          let previousTitles = this.options.titles();
          return {
            update: () => {
              const next = this.options.schemes();
              const titles = this.options.titles();
              if (next === previous && titles === previousTitles) return;
              previous = next;
              previousTitles = titles;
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

/** Subscript and superscript exclude each other (ADR 0213). */
const scriptMark = (name: ScriptMarkName, tag: string) =>
  Mark.create({
    name,
    excludes: SCRIPT_MARKS.join(' '),
    parseHTML: () => [{ tag }],
    renderHTML: () => [tag, { class: markClass(name) }, 0],
  });
const Subscript = scriptMark('subscript', 'sub');
const Superscript = scriptMark('superscript', 'sup');

const Code = Mark.create({
  name: 'code',
  parseHTML: () => [{ tag: 'code' }],
  renderHTML: () => ['code', { class: markClass('code') }, 0],
});

/** The nodes that a caption belongs to (ADR 0137). */
export const CAPTIONABLE_NODES = ['figure', 'table', 'stanzaBlock'] as const;

/** The nodes that ProseMirror may not fill in: a block for a caption, a line of fields (ADR 0137). */
const NEVER_FILLED_IN = [...CAPTIONABLE_NODES, RECORD_FIELD_NODE, RECORD_CHOICE_NODE];

/**
 * Keeps the editor from making a figure, table, view or line of fields up. An edit that would leave
 * a caption without its block, or text in a list of fields outside a line, is fitted by ProseMirror,
 * which fills in a node of any type that needs no attributes: an empty view for the caption to
 * belong to, or a line with no name. A type with required attributes is never filled in, so these
 * say they have them; they are still made with their defaults when asked (ADR 0137). An edit that
 * cannot be fitted without one is then placed elsewhere or not made.
 */
export function neverFilledIn(schema: Schema): void {
  for (const name of NEVER_FILLED_IN) {
    const type = schema.nodes[name];
    if (type !== undefined) type.hasRequiredAttrs = () => true;
  }
}

const NeverFilledIn = Extension.create({
  name: 'neverFilledIn',
  onBeforeCreate() {
    neverFilledIn(this.editor.schema);
  },
});

/** The document schema, with live destinations for project links but no editing commands. */
export function schemaExtensions(
  schemes: () => LinkSchemes = () => ({}),
  titles: () => LinkTitles = () => () => undefined,
): Extensions {
  return [
    NeverFilledIn,
    Doc,
    Text,
    NumberRef,
    PropertyRef,
    Paragraph,
    Heading,
    BulletList,
    OrderedList,
    ListItem,
    CodeBlock,
    Break,
    StanzaBlock,
    Figure,
    NoteNode,
    captionNode('above'),
    captionNode('below'),
    RecordFields,
    RecordField,
    RecordChoice,
    TableNode,
    TableRow,
    Cell,
    HeaderCell,
    Link.configure({ schemes, titles }),
    CharacterStyle,
    Strong,
    Emphasis,
    Subscript,
    Superscript,
    Code,
  ];
}
