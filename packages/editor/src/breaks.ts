import { Extension } from '@tiptap/core';
import {
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import { BREAK_CLASS } from '@stanza/css';
import type { Notice } from './notice.js';
import { BREAK_MARK_CLASS } from './schema.js';

/** What the editor says when Enter would make a second break (ADR 0117). */
export const BREAK_REPEATED_MESSAGE =
  'One break separates two parts. The space it takes comes from its style.';

/** The code of that notice, which the page shows as a note at the cursor. */
export const BREAK_REPEATED_NOTICE = 'break-repeated';

/**
 * Enter outside a list (ADR 0117). In an empty paragraph it makes a break: the paragraph becomes
 * a break, and the cursor goes to a new empty paragraph after it. After a break it does nothing
 * and says why, and in a table cell it does nothing, as a break has no meaning there. Anywhere else
 * it is not taken, so Enter splits the block as usual.
 */
export function breakOnEnter(
  state: EditorState,
  dispatch: (tr: Transaction) => void,
  notice: (notice: Notice) => void,
): boolean {
  const { selection, schema } = state;
  const { $from } = selection;
  const paragraph = $from.parent;
  if (!selection.empty || paragraph.type.name !== 'paragraph' || paragraph.content.size > 0) {
    return false;
  }
  const container = $from.node($from.depth - 1);
  const breakType = schema.nodes['break'];
  if (breakType === undefined) return false;
  const index = $from.index($from.depth - 1);
  // A table cell holds no break: Enter in an empty paragraph there does nothing.
  if (!container.canReplaceWith(index, index + 1, breakType)) return true;
  if (index > 0 && container.child(index - 1).type === breakType) {
    notice({ code: BREAK_REPEATED_NOTICE, message: BREAK_REPEATED_MESSAGE });
    return true;
  }
  const start = $from.before();
  const tr = state.tr.replaceWith(start, start + paragraph.nodeSize, [
    breakType.create(),
    schema.nodes['paragraph']?.create() ?? paragraph.type.create(),
  ]);
  // After the break (one position, as it is a leaf) and inside the new paragraph.
  tr.setSelection(TextSelection.create(tr.doc, start + 2));
  dispatch(tr.scrollIntoView());
  return true;
}

/**
 * Enter at the start of a paragraph after an empty one: the second Enter at the start of a
 * paragraph, which makes the empty paragraph before it a break (ADR 0117), as two Enters at the end
 * of one do. After a break it does nothing and says why. Anywhere else it is not taken.
 */
export function breakBeforeOnEnter(
  state: EditorState,
  dispatch: (tr: Transaction) => void,
  notice: (notice: Notice) => void,
): boolean {
  const { selection, schema } = state;
  const { $from } = selection;
  if (!selection.empty || $from.parent.type.name !== 'paragraph' || $from.parentOffset > 0) {
    return false;
  }
  const breakType = schema.nodes['break'];
  const container = $from.node($from.depth - 1);
  const index = $from.index($from.depth - 1);
  const before = index > 0 ? container.child(index - 1) : undefined;
  if (breakType === undefined || before?.type.name !== 'paragraph' || before.content.size > 0) {
    return false;
  }
  if (!container.canReplaceWith(index - 1, index, breakType)) return true;
  if (index > 1 && container.child(index - 2).type === breakType) {
    notice({ code: BREAK_REPEATED_NOTICE, message: BREAK_REPEATED_MESSAGE });
    return true;
  }
  const start = $from.before() - before.nodeSize;
  dispatch(
    state.tr.replaceWith(start, start + before.nodeSize, breakType.create()).scrollIntoView(),
  );
  return true;
}

const dropKey = new PluginKey('stanza-drop-empty-paragraphs');

export interface BreaksOptions {
  /** True while the document is replaced from its text, when nothing is dropped. */
  readonly replacing: () => boolean;
}

/**
 * An empty paragraph that the cursor leaves is dropped, as the file drops it, so that the page
 * matches the file (ADR 0117). Only a paragraph at the top level or in a list item, not the only
 * block, and not one of a table cell, which holds an empty paragraph when it is empty.
 */
export const Breaks = Extension.create<BreaksOptions>({
  name: 'stanzaBreaks',
  addOptions: () => ({ replacing: () => false }),
  addProseMirrorPlugins() {
    const { replacing } = this.options;
    return [
      new Plugin({
        key: dropKey,
        appendTransaction: (transactions, old, next) => {
          if (replacing() || !transactions.some((tr) => tr.selectionSet || tr.docChanged)) {
            return null;
          }
          const { $from } = old.selection;
          // The paragraph was empty with the cursor in it, so a split that empties one is not it.
          if ($from.depth < 1 || $from.parent.type.name !== 'paragraph') return null;
          if ($from.parent.content.size > 0) return null;
          const container = $from.node($from.depth - 1).type.name;
          if (container !== 'doc' && container !== 'listItem') return null;
          let pos = $from.before();
          for (const tr of transactions) pos = tr.mapping.map(pos);
          const node = next.doc.nodeAt(pos);
          if (node?.type.name !== 'paragraph' || node.content.size > 0) return null;
          const $pos = next.doc.resolve(pos);
          const parent = $pos.parent;
          if (parent.childCount < 2) return null;
          const { from, to } = next.selection;
          // The cursor is still in it, or it holds the selection.
          if (from <= pos + node.nodeSize && to >= pos) return null;
          return next.tr.delete(pos, pos + node.nodeSize);
        },
      }),
    ];
  },
});

/**
 * The editor's line across every break, in its own light colour and not that of the stylesheet,
 * under what the break style draws (ADR 0117).
 */
export const BREAK_CSS = (scope: string): string =>
  [
    `.${scope} .${BREAK_CLASS} { position: relative; isolation: isolate; cursor: default; }`,
    `.${scope} .${BREAK_CLASS}::before { position: relative; z-index: 1; }`,
    `.${scope} .${BREAK_MARK_CLASS} { position: absolute; left: 0; right: 0; top: 50%; z-index: 0; border-top: 1px solid ${BREAK_MARK_COLOUR}; pointer-events: none; }`,
  ].join('\n');

/** The colour of the editor's line across a break: light, and the same in every stylesheet. */
export const BREAK_MARK_COLOUR = '#c9d1da';
