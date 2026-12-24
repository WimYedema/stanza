import { Extension } from '@tiptap/core';
import { GapCursor as GapSelection, gapCursor } from '@tiptap/pm/gapcursor';
import { Plugin, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';

/**
 * Lets the cursor stand before or after a block that text cannot be put in, such as a table at the
 * start or end of the document. Typing or Enter there makes a paragraph (B-440): ProseMirror's own
 * gap cursor would make the first block that holds text, which after a table is its caption. A note
 * counts as such a block, so that the cursor can go past a note at the start or end of the document
 * and between a table and a note (B-478).
 */
export const GapCursor = Extension.create({
  name: 'stanzaGapCursor',
  extendNodeSchema: (extension) => (extension.name === 'note' ? { createGapCursor: true } : {}),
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
