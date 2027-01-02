import type { Block, ListItemBlock, Mark } from './document.js';

/**
 * The vocabulary of a document, declared once (ADR 0003, ADR 0022): the kinds of block and mark
 * and the attributes each has, besides its content. An editor checks its own schema against
 * this, so the two cannot drift apart. It holds structure and style names only, never a visual
 * property.
 */

type BlockType = (Block | ListItemBlock)['type'];

/** The attributes of each kind of block. Every block can have an `id`, a `style` and suppressions. */
export const BLOCK_ATTRIBUTES = {
  heading: ['id', 'style', 'suppress', 'level', 'records'],
  paragraph: ['id', 'style', 'suppress'],
  figure: ['id', 'style', 'suppress', 'src', 'mermaid', 'alt', 'decorative', 'size'],
  list: ['id', 'style', 'suppress', 'kind'],
  table: [
    'id',
    'style',
    'suppress',
    'widths',
    'align',
    'fill',
    'groupRows',
    'footerRow',
    'recordType',
    'set',
    'form',
  ],
  code: ['id', 'style', 'suppress', 'language'],
  stanza: ['id', 'style', 'suppress', 'kind', 'text', 'written'],
  break: ['id', 'style', 'suppress'],
  note: ['id', 'style', 'suppress', 'kind'],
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
