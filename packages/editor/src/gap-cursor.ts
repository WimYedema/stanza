import { Extension } from '@tiptap/core';
import { GapCursor as GapSelection, gapCursor } from '@tiptap/pm/gapcursor';
import type { NodeType, Schema } from '@tiptap/pm/model';
import { Plugin, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { CAPTION_NODE } from './schema.js';

/** The blocks where Enter at either end makes a paragraph, so that they need no place beside them. */
const ENTER_MAKES_PARAGRAPH: readonly string[] = ['paragraph', 'heading'];

/**
 * Whether the cursor can stand beside a node of this type (ADR 0198): beside every block but those
 * where Enter makes a paragraph, so that a new kind of block has its places without being named
 * here. A caption above its block is the start of that block; one below ends on Enter.
 */
const hasPlaceBeside = (type: NodeType): boolean =>
  type.name === CAPTION_NODE.above ||
  (type.isInGroup('block') && !ENTER_MAKES_PARAGRAPH.includes(type.name));

/** Tells ProseMirror's gap cursor which nodes it can stand beside. */
function placesBesideBlocks(schema: Schema): void {
  for (const type of Object.values(schema.nodes)) {
    if (hasPlaceBeside(type)) type.spec['createGapCursor'] = true;
  }
}

/**
 * Lets the cursor stand before, after and between blocks where there is no paragraph to put it in,
 * such as before a captioned table at the start of the document (ADR 0198). Typing or Enter there
 * makes a paragraph (B-440): ProseMirror's own gap cursor would make the first block that holds
 * text, which after a table is its caption.
 */
export const GapCursor = Extension.create({
  name: 'stanzaGapCursor',
  onBeforeCreate() {
    placesBesideBlocks(this.editor.schema);
  },
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        handleTextInput: (view, _from, _to, text) => {
          const tr = paragraphAtGap(view.state, text);
          if (tr === undefined) return false;
          view.dispatch(tr);
          return true;
        },
        handleKeyDown: (view, event) => {
          if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.metaKey) {
            return false;
          }
          const tr = paragraphAtGap(view.state);
          if (tr === undefined) return false;
          view.dispatch(tr);
          return true;
        },
        handleDOMEvents: {
          // A composition, as of an accented letter, starts in a paragraph too.
          beforeinput: (view, event) => {
            if (event.inputType !== 'insertCompositionText') return false;
            const tr = paragraphAtGap(view.state);
            if (tr !== undefined) view.dispatch(tr);
            return false;
          },
        },
      },
    }),
    gapCursor(),
  ],
});

/** A paragraph at the gap cursor with the text, and the cursor after it, where one may stand. */
export function paragraphAtGap(state: EditorState, text = ''): Transaction | undefined {
  const { selection, schema } = state;
  const paragraph = schema.nodes['paragraph'];
  if (!(selection instanceof GapSelection) || paragraph === undefined) return undefined;
  const { $from } = selection;
  const index = $from.index();
  if (!$from.parent.canReplaceWith(index, index, paragraph)) return undefined;
  const tr = state.tr.insert(
    $from.pos,
    paragraph.create(null, text === '' ? undefined : schema.text(text)),
  );
  return tr
    .setSelection(TextSelection.create(tr.doc, $from.pos + 1 + text.length))
    .scrollIntoView();
}
