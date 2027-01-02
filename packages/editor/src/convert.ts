import {
  CAPTION_STYLE,
  captionKind,
  writtenCaption,
  isDiagram,
  NOTE_KINDS,
  isNodeId,
  isRecordName,
  isStyleName,
  normalizeDocument,
  type Block,
  type BlockSuppression,
  type CellBlock,
  type Diagnostic,
  type Document,
  type DocumentMeta,
  type Figure,
  type HeadingLevel,
  type Inline,
  type List,
  type ListItemBlock,
  type Mark,
  type NodeId,
  type Note,
  type Paragraph,
  type StyleName,
  type ColumnAlign,
  type ColumnFill,
  type Table,
  type TableCell,
} from '@stanza/core';
import type { JSONContent } from '@tiptap/core';
import { DEFAULT_CAPTION_POSITIONS, captionOwners, type CaptionPositions } from './captions.js';
import type { Mark as EditorMark, Node as EditorNode } from '@tiptap/pm/model';
import {
  CAPTION_NODE,
  PROPERTY_REF_NODE,
  RECORD_FIELDS_NODE,
  isCaption,
  readComments,
  readHeadingRecords,
  recordLineText,
} from './schema.js';
import { propertyOf } from './property-refs.js';

/**
 * Conversion between the domain model and the content of the editor (ADR 0022). Both directions are
 * pure and need no DOM. The editor is authoritative while a document is open, so what comes back
 * is checked at this boundary, and anything that the model cannot hold is reported and not
 * repaired.
 */

type Attrs = Record<string, unknown>;

interface BlockBase {
  readonly id?: NodeId;
  readonly style?: StyleName;
  readonly suppress?: readonly BlockSuppression[];
  readonly comments?: readonly string[];
}

const attributes = (block: BlockBase, extra: Attrs = {}): Attrs => ({
  ...(block.id !== undefined ? { id: block.id } : {}),
  ...(block.style !== undefined ? { style: block.style } : {}),
  ...(block.suppress !== undefined ? { suppress: block.suppress } : {}),
  ...(block.comments !== undefined ? { comments: block.comments } : {}),
  ...extra,
});

function markJson(mark: Mark): NonNullable<JSONContent['marks']>[number] {
  switch (mark.type) {
    case 'link':
      return { type: 'link', attrs: { href: mark.href } };
    case 'style':
      return { type: 'style', attrs: { name: mark.name } };
    default:
      return { type: mark.type };
  }
}

const inlinesJson = (inlines: readonly Inline[]): JSONContent[] =>
  inlines
    // An empty text node cannot exist in the editor.
    .filter((inline) => inline.type !== 'text' || inline.text !== '')
    .map((inline) => ({
      ...(inline.type === 'text'
        ? { type: 'text', text: inline.text }
        : inline.type === 'number'
          ? { type: 'numberRef', attrs: { target: inline.target, label: inline.label } }
          : {
              type: PROPERTY_REF_NODE,
              attrs: {
                property: inline.property,
                target: inline.target ?? '',
                label: inline.label,
              },
            }),
      ...(inline.marks.length > 0 ? { marks: inline.marks.map(markJson) } : {}),
    }));

const cellJson = (type: 'tableHeader' | 'tableCell', cell: TableCell): JSONContent => ({
  type,
  // A cell of the editor always holds a block, so an empty cell holds an empty paragraph.
  content: cell.blocks.length === 0 ? [{ type: 'paragraph' }] : cell.blocks.map(itemBlockJson),
});

function tableJson(table: Table): JSONContent {
  const rows: JSONContent[] = [];
  if (table.header.length > 0) {
    rows.push({ type: 'tableRow', content: table.header.map((c) => cellJson('tableHeader', c)) });
  }
  for (const row of table.rows) {
    rows.push({ type: 'tableRow', content: row.map((c) => cellJson('tableCell', c)) });
  }
  return {
    type: 'table',
    attrs: attributes(table, {
      ...(table.widths !== undefined ? { widths: [...table.widths] } : {}),
      ...(table.align !== undefined ? { align: [...table.align] } : {}),
      ...(table.fill !== undefined ? { fill: [...table.fill] } : {}),
      ...(table.groupRows !== undefined ? { groupRows: true } : {}),
      ...(table.footerRow !== undefined ? { footerRow: true } : {}),
      ...(table.recordType !== undefined ? { recordType: table.recordType } : {}),
      ...(table.set !== undefined ? { set: table.set } : {}),
      ...(table.form !== undefined ? { form: table.form } : {}),
    }),
    content: rows,
  };
}

function listJson(list: List): JSONContent {
  return {
    type: list.kind === 'bulleted' ? 'bulletList' : 'orderedList',
    attrs: attributes(list),
    content: list.items.map((item) => ({
      type: 'listItem',
      content: item.blocks.map(itemBlockJson),
    })),
  };
}

function itemBlockJson(block: ListItemBlock): JSONContent {
  switch (block.type) {
    case 'paragraph':
      return { type: 'paragraph', attrs: attributes(block), content: inlinesJson(block.content) };
    case 'list':
      return listJson(block);
    case 'table':
      return tableJson(block);
    case 'code':
      return {
        type: 'codeBlock',
        attrs: attributes(block, block.language !== undefined ? { language: block.language } : {}),
        content: block.text === '' ? [] : [{ type: 'text', text: block.text }],
      };
    case 'stanza':
      return {
        type: 'stanzaBlock',
        attrs: attributes(block, {
          kind: block.kind,
          text: block.text,
          ...(block.written !== undefined ? { written: block.written } : {}),
        }),
      };
    case 'break':
      return { type: 'break', attrs: attributes(block) };
  }
}

/** The written rows of a view as the editor keeps them: the table the file had (ADR 0120). */
const isWrittenTable = (value: unknown): value is Table =>
  typeof value === 'object' &&
  value !== null &&
  (value as { readonly type?: unknown }).type === 'table';

function figureJson(figure: Figure): JSONContent {
  return {
    type: 'figure',
    attrs: attributes(figure, {
      ...(isDiagram(figure) ? { mermaid: figure.mermaid } : { src: figure.src }),
      alt: figure.alt,
      ...(figure.size !== undefined ? { size: figure.size } : {}),
      ...(figure.decorative !== undefined ? { decorative: true } : {}),
    }),
  };
}

/** A note (ADR 0157): its kind, and its paragraphs and lists, at least an empty paragraph. */
function noteJson(note: Note): JSONContent {
  return {
    type: 'note',
    attrs: attributes(note, { kind: note.kind }),
    content: note.blocks.length === 0 ? [{ type: 'paragraph' }] : note.blocks.map(itemBlockJson),
  };
}

function blockJson(block: Block): JSONContent {
  if (block.type === 'figure') return figureJson(block);
  if (block.type === 'note') return noteJson(block);
  if (block.type !== 'heading') return itemBlockJson(block);
  return {
    type: 'heading',
    attrs: attributes(block, {
      level: block.level,
      ...(block.records !== undefined ? { records: block.records } : {}),
    }),
    content: inlinesJson(block.content),
  };
}

/**
 * A block with its caption, a paragraph of the style `caption`, before or after it as the
 * stylesheet draws it (ADR 0102).
 */
function withCaptionJson(block: Block, positions: CaptionPositions): JSONContent[] {
  const own = blockJson(block);
  const kind = captionKind(block);
  const written = writtenCaption(block);
  if (kind === undefined || written === undefined) return [own];
  const side = positions[kind];
  const caption: JSONContent = {
    type: CAPTION_NODE[side],
    content: inlinesJson(written),
  };
  return side === 'above' ? [caption, own] : [own, caption];
}

/** What the top node of the editor holds: the author comments that are on no block (ADR 0192). */
export const documentAttributes = ({ comments, endComments }: Document): Attrs => ({
  comments: comments ?? null,
  endComments: endComments ?? null,
});

/**
 * The content of the editor for a document, with the captions where the stylesheet draws them.
 * The metadata is not part of it.
 */
export function toEditorContent(
  document: Document,
  positions: CaptionPositions = DEFAULT_CAPTION_POSITIONS,
): JSONContent {
  return {
    type: 'doc',
    attrs: documentAttributes(document),
    content: document.blocks.flatMap((block) => withCaptionJson(block, positions)),
  };
}

export interface FromEditorResult {
  /** Undefined when something could not be turned into the model. */
  readonly document: Document | undefined;
  readonly diagnostics: readonly Diagnostic[];
}

const HEADING_LEVELS: readonly HeadingLevel[] = [1, 2, 3, 4, 5, 6];

class Reader {
  readonly diagnostics: Diagnostic[] = [];

  private problem(message: string, path: string): void {
    this.diagnostics.push({ severity: 'error', code: 'editor-invalid-content', message, path });
  }

  private optionalString(node: EditorNode, name: string, path: string): string | undefined {
    const value: unknown = node.attrs[name];
    if (value === null || value === undefined) return undefined;
    if (typeof value === 'string') return value;
    this.problem(`The attribute "${name}" must be a string.`, path);
    return undefined;
  }

  private base(node: EditorNode, path: string): BlockBase {
    const id = this.optionalString(node, 'id', path);
    const style = this.optionalString(node, 'style', path);
    if (id !== undefined && !isNodeId(id)) this.problem(`"${id}" is not an ID.`, path);
    if (style !== undefined && !isStyleName(style)) {
      this.problem(`"${style}" is not a style name.`, path);
    }
    const suppress = this.suppress(node, path);
    const comments = this.comments(node, 'comments', path);
    return {
      ...(id !== undefined && isNodeId(id) ? { id } : {}),
      ...(style !== undefined && isStyleName(style) ? { style } : {}),
      ...(suppress !== undefined ? { suppress } : {}),
      ...(comments !== undefined ? { comments } : {}),
    };
  }

  /** The author comments of a node (ADR 0192); undefined when it has none. */
  comments(node: EditorNode, name: string, path: string): readonly string[] | undefined {
    const value: unknown = node.attrs[name] ?? undefined;
    if (value === undefined) return undefined;
    const comments = readComments(value);
    if (comments === undefined) this.problem('Author comments must be a list of texts.', path);
    return comments === undefined || comments.length === 0 ? undefined : comments;
  }

  private suppress(node: EditorNode, path: string): readonly BlockSuppression[] | undefined {
    const value: unknown = node.attrs['suppress'];
    if (value === null || value === undefined) return undefined;
    const valid =
      Array.isArray(value) &&
      value.every(
        (item: unknown) =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as Record<string, unknown>)['code'] === 'string' &&
          typeof (item as Record<string, unknown>)['reason'] === 'string',
      );
    if (!valid) {
      this.problem('The suppressions of a block must be a list of codes and reasons.', path);
      return undefined;
    }
    return value.length === 0 ? undefined : (value as readonly BlockSuppression[]);
  }

  private mark(mark: EditorMark, path: string): Mark | undefined {
    const name = mark.type.name;
    const value: unknown = mark.attrs[name === 'link' ? 'href' : 'name'];
    switch (name) {
      case 'strong':
      case 'emphasis':
      case 'subscript':
      case 'superscript':
      case 'code':
        return { type: name };
      case 'link':
        if (typeof value === 'string') return { type: 'link', href: value };
        this.problem('A link needs a target.', path);
        return undefined;
      case 'style':
        if (typeof value === 'string' && isStyleName(value)) return { type: 'style', name: value };
        this.problem('A character style needs a valid style name.', path);
        return undefined;
      default:
        this.problem(`The mark "${name}" is not part of the document.`, path);
        return undefined;
    }
  }

  private inlines(node: EditorNode, path: string): Inline[] {
    const result: Inline[] = [];
    node.forEach((child) => {
      const marks = child.marks.flatMap((mark) => this.mark(mark, path) ?? []);
      if (child.type.name === 'numberRef') {
        // A reference whose text Stanza computes (ADR 0102).
        const target = this.optionalString(child, 'target', path) ?? '';
        if (!isNodeId(target)) {
          this.problem(`"${target}" is not the ID of a block.`, path);
          return;
        }
        const label = this.optionalString(child, 'label', path) ?? '';
        result.push({ type: 'number', target, label, marks });
        return;
      }
      if (child.type.name === PROPERTY_REF_NODE) {
        const of = propertyOf(child);
        if (of === undefined) this.problem('A reference names no property.', path);
        else result.push({ type: 'property', ...of, label: String(child.attrs['label']), marks });
        return;
      }
      if (child.type.name !== 'text') {
        this.problem(`"${child.type.name}" cannot be inline content.`, path);
        return;
      }
      result.push({ type: 'text', text: child.text ?? '', marks });
    });
    return result;
  }

  private widths(node: EditorNode, path: string): readonly number[] | undefined {
    const value: unknown = node.attrs['widths'];
    if (value === null || value === undefined) return undefined;
    if (Array.isArray(value) && value.every((w) => typeof w === 'number' && w > 0)) {
      return value as number[];
    }
    this.problem('The column widths must be a list of positive numbers.', path);
    return undefined;
  }

  private fill(node: EditorNode, path: string): readonly ColumnFill[] | undefined {
    const value: unknown = node.attrs['fill'];
    if (value === null || value === undefined) return undefined;
    const words: readonly unknown[] = Array.isArray(value) ? value : [undefined];
    if (words.every((word) => word === 'by-hand' || word === 'none')) {
      return (value as ColumnFill[]).every((word) => word === 'none')
        ? undefined
        : (value as ColumnFill[]);
    }
    this.problem('The columns to fill in must be by-hand or none.', path);
    return undefined;
  }

  private align(node: EditorNode, path: string): readonly ColumnAlign[] | undefined {
    const value: unknown = node.attrs['align'];
    if (value === null || value === undefined) return undefined;
    const words: readonly unknown[] = Array.isArray(value) ? value : [undefined];
    if (words.every((word) => ['left', 'center', 'right', 'default'].includes(String(word)))) {
      return value as ColumnAlign[];
    }
    this.problem('The alignment of the columns must be left, center, right or default.', path);
    return undefined;
  }

  private recordType(
    node: EditorNode,
    path: string,
    attribute: 'recordType' | 'form' | 'set' = 'recordType',
  ): string | undefined {
    const value: unknown = node.attrs[attribute];
    if (value === null || value === undefined) return undefined;
    if (typeof value === 'string' && isRecordName(value)) return value;
    this.problem(
      attribute === 'set'
        ? 'The set of a table must be a kebab-case name.'
        : 'The record type of a table must be a kebab-case name.',
      path,
    );
    return undefined;
  }

  private cell(node: EditorNode, path: string): TableCell {
    // Merged cells cannot be written down in the document.
    if (node.attrs['colspan'] !== 1 || node.attrs['rowspan'] !== 1) {
      this.problem('A table cell cannot span several columns or rows.', path);
    }
    const blocks: CellBlock[] = [];
    node.forEach((child, _offset, index) => {
      const here = `${path}.blocks[${String(index)}]`;
      const block = this.itemBlock(child, here);
      if (block === undefined) return;
      if (block.type !== 'paragraph' && block.type !== 'list') {
        this.problem(`A table cell holds paragraphs and lists, not ${block.type} blocks.`, here);
        return;
      }
      this.inCell(block, here);
      blocks.push(block);
    });
    return { blocks };
  }

  /** What the checks of the document ask of a block in a cell, the same at the boundary. */
  private inCell(block: Paragraph | List, path: string): void {
    if (block.id !== undefined || block.style !== undefined) {
      this.problem('A block in a table cell takes the style of the cell and has no ID.', path);
    }
    if (block.type !== 'list') return;
    block.items.forEach((item, itemIndex) => {
      item.blocks.forEach((child, index) => {
        const here = `${path}.items[${String(itemIndex)}].blocks[${String(index)}]`;
        if (child.type === 'paragraph' || child.type === 'list') this.inCell(child, here);
        else
          this.problem(`A table cell holds paragraphs and lists, not ${child.type} blocks.`, here);
      });
    });
  }

  private table(node: EditorNode, path: string): Table {
    const rows: EditorNode[] = [];
    node.forEach((row) => rows.push(row));
    const [first, ...rest] = rows;
    const isHeader = (row: EditorNode): boolean => {
      let all = row.childCount > 0;
      row.forEach((cell) => {
        if (cell.type.name !== 'tableHeader') all = false;
      });
      return all;
    };
    const header = first !== undefined && isHeader(first) ? first : undefined;
    const body = header === undefined ? rows : rest;
    const read = (row: EditorNode, where: string): TableCell[] => {
      const cells: TableCell[] = [];
      row.forEach((cell, _offset, column) => {
        const here = `${where}.cells[${String(column)}]`;
        if (cell.type.name === 'tableHeader' && (header === undefined || row !== header)) {
          this.problem('Only the first row of a table can have header cells.', here);
        }
        cells.push(this.cell(cell, here));
      });
      return cells;
    };
    const widths = this.widths(node, path);
    const align = this.align(node, path);
    const fill = this.fill(node, path);
    const recordType = this.recordType(node, path);
    const form = this.recordType(node, path, 'form');
    const set = recordType === undefined ? undefined : this.recordType(node, path, 'set');
    return {
      type: 'table',
      ...this.base(node, path),
      ...(widths !== undefined ? { widths } : {}),
      ...(align !== undefined ? { align } : {}),
      ...(fill !== undefined ? { fill } : {}),
      ...(node.attrs['groupRows'] === true ? { groupRows: true } : {}),
      ...(node.attrs['footerRow'] === true ? { footerRow: true } : {}),
      ...(recordType !== undefined ? { recordType } : {}),
      ...(set !== undefined ? { set } : {}),
      ...(form !== undefined ? { form } : {}),
      header: header === undefined ? [] : read(header, `${path}.header`),
      rows: body.map((row, index) => read(row, `${path}.rows[${String(index)}]`)),
    };
  }

  private list(node: EditorNode, path: string): List {
    const items: { blocks: ListItemBlock[] }[] = [];
    node.forEach((item, _offset, index) => {
      const blocks: ListItemBlock[] = [];
      item.forEach((child, _childOffset, childIndex) => {
        const here = `${path}.items[${String(index)}].blocks[${String(childIndex)}]`;
        const block = this.itemBlock(child, here);
        if (block !== undefined) blocks.push(block);
      });
      items.push({ blocks });
    });
    return {
      type: 'list',
      kind: node.type.name === 'bulletList' ? 'bulleted' : 'numbered',
      ...this.base(node, path),
      items,
    };
  }

  /** The fields of a record, written as the bulleted list of `name: value` they are (ADR 0137). */
  private fields(node: EditorNode, path: string): List {
    const items: { blocks: ListItemBlock[] }[] = [];
    node.forEach((line) => {
      const text = recordLineText(line);
      items.push({
        blocks: [
          { type: 'paragraph', content: text === '' ? [] : [{ type: 'text', text, marks: [] }] },
        ],
      });
    });
    return { type: 'list', kind: 'bulleted', ...this.base(node, path), items };
  }

  itemBlock(node: EditorNode, path: string): ListItemBlock | undefined {
    switch (node.type.name) {
      case 'paragraph':
        return {
          type: 'paragraph',
          ...this.base(node, path),
          content: this.inlines(node, path),
        };
      case 'bulletList':
      case 'orderedList':
        return this.list(node, path);
      case RECORD_FIELDS_NODE:
        return this.fields(node, path);
      case 'table':
        return this.table(node, path);
      case 'codeBlock': {
        const language = this.optionalString(node, 'language', path);
        return {
          type: 'code',
          ...this.base(node, path),
          ...(language !== undefined ? { language } : {}),
          text: node.textContent,
        };
      }
      case 'stanzaBlock': {
        const kind = this.optionalString(node, 'kind', path) ?? '';
        const text = this.optionalString(node, 'text', path) ?? '';
        const written: unknown = node.attrs['written'];
        return {
          type: 'stanza',
          ...this.base(node, path),
          kind,
          text,
          ...(isWrittenTable(written) ? { written } : {}),
        };
      }
      case 'break':
        return { type: 'break', ...this.base(node, path) };
      default:
        this.problem(`"${node.type.name}" is not allowed here.`, path);
        return undefined;
    }
  }

  private figure(node: EditorNode, path: string): Figure {
    const size: unknown = node.attrs['size'];
    const decorative: unknown = node.attrs['decorative'];
    if (size !== null && size !== undefined && size !== 'half') {
      this.problem('The size of a figure is "full" or "half".', path);
    }
    if (decorative !== null && decorative !== undefined && decorative !== true) {
      this.problem('Decorative is true or absent.', path);
    }
    const mermaid: unknown = node.attrs['mermaid'];
    return {
      type: 'figure',
      ...this.base(node, path),
      // A diagram has its source in place of an image (ADR 0104).
      ...(typeof mermaid === 'string'
        ? { mermaid }
        : { src: this.optionalString(node, 'src', path) ?? '' }),
      alt: this.optionalString(node, 'alt', path) ?? '',
      ...(decorative === true ? { decorative: true } : {}),
      ...(size === 'half' ? { size: 'half' } : {}),
    };
  }

  /** A note (ADR 0157): its kind, and its paragraphs and lists, which take no ID or style. */
  private note(node: EditorNode, path: string): Note {
    const kind: unknown = node.attrs['kind'];
    const found = NOTE_KINDS.find((each) => each === kind);
    if (found === undefined)
      this.problem('A note is a note, tip, important, warning or caution.', path);
    const blocks: CellBlock[] = [];
    node.forEach((child, _offset, index) => {
      const here = `${path}.blocks[${String(index)}]`;
      const block = this.itemBlock(child, here);
      if (block === undefined) return;
      if (block.type !== 'paragraph' && block.type !== 'list') {
        this.problem(`A note holds paragraphs and lists, not ${block.type} blocks.`, here);
        return;
      }
      if (block.type === 'paragraph' && block.content.length === 0) return;
      blocks.push(block);
    });
    return { type: 'note', ...this.base(node, path), kind: found ?? 'note', blocks };
  }

  block(node: EditorNode, path: string): Block | undefined {
    if (node.type.name === 'figure') return this.figure(node, path);
    if (node.type.name === 'note') return this.note(node, path);
    if (isCaption(node)) {
      return { type: 'paragraph', style: CAPTION_STYLE, content: this.inlines(node, path) };
    }
    if (node.type.name !== 'heading') return this.itemBlock(node, path);
    const level: unknown = node.attrs['level'];
    const found = HEADING_LEVELS.find((candidate) => candidate === level);
    if (found === undefined) this.problem('A heading level is from 1 to 6.', path);
    const own: unknown = node.attrs['records'] ?? undefined;
    const records = readHeadingRecords(own);
    if (own !== undefined && records === undefined) {
      this.problem('The records of a heading must name a record type in kebab-case.', path);
    }
    return {
      type: 'heading',
      level: found ?? 1,
      ...this.base(node, path),
      ...(records !== undefined ? { records } : {}),
      content: this.inlines(node, path),
    };
  }
}

/**
 * The document for the content of the editor, in normal form (ADR 0005), with the metadata that
 * the editor does not edit. Nothing that is wrong is repaired: it is reported, and there is then
 * no document.
 */
export function fromEditorContent(root: EditorNode, meta: DocumentMeta): FromEditorResult {
  const reader = new Reader();
  const read: (Block | undefined)[] = [];
  root.forEach((node, _offset, index) => {
    read.push(reader.block(node, `blocks[${String(index)}]`));
  });
  // A caption becomes the caption of the figure or table it belongs to (ADR 0102). One whose block
  // is gone is read as a paragraph of the style `caption`, which the checks report.
  const owned = captionOwners(root);
  const captions = new Map<number, Inline[]>();
  read.forEach((block, index) => {
    const owner = owned.get(index)?.owner;
    if (owner !== undefined && block?.type === 'paragraph') captions.set(owner, [...block.content]);
  });
  const blocks: Block[] = [];
  read.forEach((block, index) => {
    if (block === undefined || owned.has(index)) return;
    const caption = captions.get(index);
    blocks.push(
      caption !== undefined && captionKind(block) !== undefined
        ? ({ ...block, caption } as Block)
        : block,
    );
  });
  const comments = reader.comments(root, 'comments', '');
  const endComments = reader.comments(root, 'endComments', '');
  if (reader.diagnostics.length > 0)
    return { document: undefined, diagnostics: reader.diagnostics };
  const document = normalizeDocument({
    meta,
    ...(comments !== undefined ? { comments } : {}),
    blocks,
    ...(endComments !== undefined ? { endComments } : {}),
  });
  return { document, diagnostics: [] };
}
