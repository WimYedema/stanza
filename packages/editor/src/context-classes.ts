import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as EditorNode } from '@tiptap/pm/model';
import {
  BODY_STYLE,
  CAPTION_STYLE,
  CODE_STYLE,
  DEFAULT_BREAK_STYLE,
  FIGURE_STYLE,
  LIST_STYLES,
  NOTE_KINDS,
  RECORD_HEADING_STYLE,
  RESERVED_TABLE_STYLE,
  defaultHeadingStyle,
  resolveNoteStyle,
  resolveTableStyle,
  type HeadingLevel,
  type StyleName,
  type Stylesheet,
} from '@stanza/core';
import { breakClass, listItemClass, paragraphClass, tableClass } from '@stanza/css';
import { styleOf } from './block-styles.js';
import { changedBlocks } from './changed-blocks.js';
import { RECORDS_META, recordHeadingPositions, type EditorRecords } from './record-sections.js';
import { CAPTION_NODE } from './schema.js';

/**
 * Puts the classes of ADR 0021 on the blocks of the editor (ADR 0022). A class depends on the
 * context of a block: a list item takes its look from its list, and a table cell from its table.
 * That is why the classes are decorations, computed from the document and the stylesheet, and are
 * never stored in the document.
 */

const stylesKey = new PluginKey<State>('stanza-context-classes');

/** Recomputes the classes, for example after the stylesheet has changed. */
export const REFRESH_CLASSES = 'refresh';

interface Context {
  readonly parent: EditorNode;
  readonly index: number;
  /** The paragraph style of the cells of the table this block is in. */
  readonly cellStyle: StyleName;
  /** The paragraph style of the note this block is in (ADR 0157). */
  readonly noteStyle: StyleName | undefined;
  /** The style of the list this block is in. */
  readonly listStyle: StyleName | undefined;
}

/** The decorations of the classes of one top-level block and the blocks in it. */
function blockDecorations(
  node: EditorNode,
  start: number,
  index: number,
  doc: EditorNode,
  stylesheet: Stylesheet,
  recordHeadings: ReadonlySet<number>,
): Decoration[] {
  const found: Decoration[] = [];
  const add = (
    block: EditorNode,
    pos: number,
    name: StyleName,
    build: (n: StyleName) => string,
  ) => {
    found.push(Decoration.node(pos, pos + block.nodeSize, { class: build(name) }));
  };

  const visit = (block: EditorNode, pos: number, context: Context): void => {
    let inner: Context = { ...context };
    switch (block.type.name) {
      case 'heading': {
        const level = Number(block.attrs['level']) as HeadingLevel;
        const fallback = recordHeadings.has(pos)
          ? RECORD_HEADING_STYLE
          : defaultHeadingStyle(level);
        add(block, pos, styleOf(block) ?? fallback, paragraphClass);
        break;
      }
      case 'paragraph':
        // A paragraph of a cell takes the cell style of its table, whatever it says itself.
        if (['tableCell', 'tableHeader'].includes(context.parent.type.name)) {
          add(block, pos, context.cellStyle, paragraphClass);
          break;
        }
        // The first paragraph of a list item takes its look from the item.
        if (context.parent.type.name === 'listItem' && context.index === 0) break;
        if (context.parent.type.name === 'listItem' && styleOf(block) === undefined) break;
        add(block, pos, styleOf(block) ?? context.noteStyle ?? BODY_STYLE, paragraphClass);
        break;
      case 'note': {
        const kind = NOTE_KINDS.find((each) => each === block.attrs['kind']) ?? 'note';
        const { paragraphStyle } = resolveNoteStyle(stylesheet, kind, styleOf(block));
        inner = { ...inner, noteStyle: paragraphStyle };
        break;
      }
      case 'codeBlock':
        add(block, pos, styleOf(block) ?? CODE_STYLE, paragraphClass);
        break;
      case 'figure':
        add(block, pos, styleOf(block) ?? FIGURE_STYLE, paragraphClass);
        break;
      case CAPTION_NODE.above:
      case CAPTION_NODE.below:
        add(block, pos, CAPTION_STYLE, paragraphClass);
        break;
      case 'break':
        add(block, pos, styleOf(block) ?? DEFAULT_BREAK_STYLE, breakClass);
        break;
      case 'bulletList':
      case 'orderedList':
        inner = {
          ...inner,
          listStyle:
            styleOf(block) ??
            LIST_STYLES[block.type.name === 'bulletList' ? 'bulleted' : 'numbered'],
        };
        break;
      case 'listItem': {
        const first = block.firstChild;
        const own = first?.type.name === 'paragraph' ? styleOf(first) : undefined;
        add(block, pos, own ?? context.listStyle ?? LIST_STYLES.bulleted, listItemClass);
        break;
      }
      case 'table': {
        const name = styleOf(block) ?? RESERVED_TABLE_STYLE;
        add(block, pos, name, tableClass);
        inner = {
          ...inner,
          cellStyle: resolveTableStyle(stylesheet, name)?.cellStyle ?? BODY_STYLE,
        };
        break;
      }
    }
    block.forEach((child, offset, at) => {
      visit(child, pos + 1 + offset, { ...inner, parent: block, index: at });
    });
  };

  visit(node, start, {
    parent: doc,
    index,
    cellStyle: BODY_STYLE,
    noteStyle: undefined,
    listStyle: undefined,
  });
  return found;
}

interface State {
  readonly decorations: DecorationSet;
  /** The starts of the record headings, whose class differs from that of their level. */
  readonly recordHeadings: ReadonlySet<number>;
}

function build(doc: EditorNode, stylesheet: Stylesheet, records: EditorRecords | undefined): State {
  const recordHeadings = recordHeadingPositions(doc, records);
  const found: Decoration[] = [];
  doc.forEach((child, offset, index) => {
    found.push(...blockDecorations(child, offset, index, doc, stylesheet, recordHeadings));
  });
  return { decorations: DecorationSet.create(doc, found), recordHeadings };
}

/**
 * The classes after an edit: those of the blocks it did not touch are mapped, and the blocks it
 * changed, or whose heading became a record heading or stopped being one, are drawn again (item
 * 242). A block's classes depend on nothing outside it but that.
 */
function update(
  tr: Transaction,
  previous: State,
  stylesheet: Stylesheet,
  records: EditorRecords | undefined,
): State {
  const { doc } = tr;
  const recordHeadings = recordHeadingPositions(doc, records);
  const redraw = new Set(changedBlocks(tr));
  const before = new Set([...previous.recordHeadings].map((pos) => tr.mapping.map(pos)));
  for (const pos of recordHeadings) if (!before.has(pos)) redraw.add(pos);
  for (const pos of before) if (!recordHeadings.has(pos)) redraw.add(pos);
  let decorations = previous.decorations.map(tr.mapping, doc);
  const added: Decoration[] = [];
  doc.forEach((child, offset, index) => {
    if (!redraw.has(offset)) return;
    const end = offset + child.nodeSize;
    const old = decorations
      .find(offset, end)
      .filter((each) => each.from >= offset && each.to <= end);
    decorations = decorations.remove(old);
    added.push(...blockDecorations(child, offset, index, doc, stylesheet, recordHeadings));
  });
  return { decorations: decorations.add(doc, added), recordHeadings };
}

export interface ContextClassesOptions {
  /** The stylesheet in force, read whenever the classes are computed. */
  readonly stylesheet: () => Stylesheet;
  /** The records in the sections of the document, whose headings have their own style. */
  readonly records: () => EditorRecords | undefined;
}

export const ContextClasses = Extension.create<ContextClassesOptions>({
  name: 'contextClasses',
  addOptions: () => ({
    stylesheet: () => {
      throw new Error('ContextClasses needs a stylesheet.');
    },
    records: () => undefined,
  }),
  addProseMirrorPlugins() {
    const { stylesheet, records } = this.options;
    return [
      new Plugin<State>({
        key: stylesKey,
        state: {
          init: (_config, state) => build(state.doc, stylesheet(), records()),
          apply: (tr, previous, _old, state) => {
            if (tr.getMeta(stylesKey) === REFRESH_CLASSES || tr.getMeta(RECORDS_META) === true) {
              return build(state.doc, stylesheet(), records());
            }
            return tr.docChanged ? update(tr, previous, stylesheet(), records()) : previous;
          },
        },
        props: { decorations: (state) => stylesKey.getState(state)?.decorations },
      }),
    ];
  },
});

export { stylesKey as contextClassesKey };
