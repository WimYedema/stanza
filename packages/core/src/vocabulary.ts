import type { Block, ListItemBlock, Mark } from './document.js';

/**
 * The vocabulary of a document, declared once (ADR 0003, ADR 0022): the kinds of block and mark
 * and the attributes each has, besides its content. An editor checks its own schema against
 * this, so the two cannot drift apart. It holds structure and style names only, never a visual
 * property.
 */

type BlockType = (Block | ListItemBlock)['type'];

/** The attributes of each kind of block. Every block can have an `id`, a `style`, suppressions and author comments. */
export const BLOCK_ATTRIBUTES = {
  heading: ['id', 'style', 'suppress', 'comments', 'level', 'records'],
  paragraph: ['id', 'style', 'suppress', 'comments'],
  figure: ['id', 'style', 'suppress', 'comments', 'src', 'mermaid', 'alt', 'decorative', 'size'],
  list: ['id', 'style', 'suppress', 'comments', 'kind'],
  table: [
    'id',
    'style',
    'suppress',
    'comments',
    'widths',
    'align',
    'fill',
    'groupRows',
    'footerRow',
    'recordType',
    'set',
    'form',
  ],
  code: ['id', 'style', 'suppress', 'comments', 'language'],
  stanza: ['id', 'style', 'suppress', 'comments', 'kind', 'text', 'written'],
  break: ['id', 'style', 'suppress', 'comments'],
  note: ['id', 'style', 'suppress', 'comments', 'kind'],
} as const satisfies Record<BlockType, readonly string[]>;

/**
 * The marks in canonical order (ADR 0005), with the attributes of each. A run carries its marks in
 * this order, and the first ones are shared by neighbouring runs.
 */
export const MARK_ATTRIBUTES = {
  link: ['href'],
  style: ['name'],
  strong: [],
  emphasis: [],
  subscript: [],
  superscript: [],
  code: [],
} as const satisfies Record<Mark['type'], readonly string[]>;

export const MARK_TYPES = Object.keys(MARK_ATTRIBUTES) as readonly Mark['type'][];

/** The blocks that other blocks can refer to, and so must have an ID (ADR 0001, ADR 0024). */
const REFERENCEABLE: readonly string[] = ['heading', 'figure', 'table'];

export const needsId = (block: { readonly type: string }): boolean =>
  REFERENCEABLE.includes(block.type);
