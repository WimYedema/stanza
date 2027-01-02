import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import {
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { NOTE_KINDS, type NoteKind, type StyleName } from '@stanza/core';
import { styleOf } from './block-styles.js';

/**
 * Notes in the editor (ADR 0157): typing `>` and a space at the start of a paragraph offers the
 * five kinds, Note first, while the typing goes on in the text. Enter or Tab, or a click in the
 * list, makes the paragraph a note of the kind, as one step that Undo takes back; the arrows move
 * the highlight. Escape, or any other text, leaves `> ` as it is, so "> 100 users" is not stopped.
 * Also: the note at the cursor, for the Properties tab, and the commands that insert a note and
 * change its kind.
 */

/** What is offered at the cursor, for the host to show. */
export interface NoteSuggestions {
  readonly kinds: readonly NoteKind[];
  /** The kind that Enter or Tab makes. */
  readonly highlighted: number;
  /** Where the typed `> ` starts on the screen, to put the list under it; absent without layout. */
  readonly at?: { readonly left: number; readonly top: number; readonly bottom: number };
}

/** The note the cursor is in. */
export interface NoteAt {
  readonly pos: number;
  readonly kind: NoteKind;
  /** The style that its annotation names, when it is not that of its kind. */
  readonly style?: StyleName;
}

interface State {
  /** Where the paragraph of the typed `> ` starts, while it is offered. */
  readonly from: number | undefined;
  readonly highlighted: number;
  /** The paragraph whose offer was dismissed, so that it is not offered again. */
  readonly dismissed: number | undefined;
}

type Meta = { readonly move: number } | { readonly dismiss: true };

const notesKey = new PluginKey<State>('notes');

/** The marker that a note is typed with, as GitHub writes a quote. */
const MARKER = '> ';

/** The start of the top-level paragraph whose text up to the cursor is `> `, if any. */
function typedMarker(state: EditorState): number | undefined {
  const { selection } = state;
  if (!selection.empty) return undefined;
  const { $from } = selection;
  if ($from.depth !== 1 || $from.parent.type.name !== 'paragraph') return undefined;
  if ($from.parentOffset !== MARKER.length) return undefined;
  if ($from.parent.textBetween(0, MARKER.length) !== MARKER) return undefined;
  return $from.before();
}

/** What is offered in a state, if anything. */
export function noteSuggestionsAt(state: EditorState): NoteSuggestions | undefined {
  const plugin = notesKey.getState(state);
  if (plugin?.from === undefined) return undefined;
  return { kinds: NOTE_KINDS, highlighted: plugin.highlighted };
}

/** Makes the paragraph of the typed `> ` a note of the kind at `index`, without the marker. */
export function acceptNoteSuggestion(view: EditorView, index: number): boolean {
  const { state } = view;
  const from = notesKey.getState(state)?.from;
  const kind = NOTE_KINDS[index];
  const note = state.schema.nodes['note'];
  const paragraph = from === undefined ? undefined : state.doc.nodeAt(from);
  if (from === undefined || kind === undefined || note === undefined || paragraph === null) {
    return false;
  }
  if (paragraph?.type.name !== 'paragraph') return false;
  const content = paragraph.content.cut(MARKER.length);
  const comments: unknown = paragraph.attrs['comments'];
  const made = note.create({ kind, comments }, paragraph.type.create(null, content));
  const tr = state.tr.replaceWith(from, from + paragraph.nodeSize, made);
  tr.setSelection(TextSelection.create(tr.doc, from + 2));
  view.dispatch(tr.scrollIntoView());
  return true;
}

/** The note the cursor is in, if any. */
export function noteAt(state: EditorState): NoteAt | undefined {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node: EditorNode = $from.node(depth);
    if (node.type.name !== 'note') continue;
    const kind = NOTE_KINDS.find((each) => each === node.attrs['kind']) ?? 'note';
    const style = styleOf(node);
    return { pos: $from.before(depth), kind, ...(style !== undefined ? { style } : {}) };
  }
  return undefined;
}

/**
 * Enter in an empty last paragraph of a note leaves the note, as in a list (B-478): the paragraph
 * goes, and a new one after the note gets the cursor. A note with nothing else becomes a paragraph.
 */
export function enterInNote(state: EditorState, dispatch: (tr: Transaction) => void): boolean {
  const { selection, schema } = state;
  const { $from } = selection;
  const paragraph = schema.nodes['paragraph'];
  if (!selection.empty || paragraph === undefined || $from.depth < 2) return false;
  if ($from.parent.type !== paragraph || $from.parent.content.size > 0) return false;
  const depth = $from.depth - 1;
  const note = $from.node(depth);
  if (note.type.name !== 'note' || $from.index(depth) !== note.childCount - 1) return false;
  const start = $from.before(depth);
  const tr = state.tr;
  if (note.childCount === 1) {
    tr.replaceWith(start, start + note.nodeSize, paragraph.create());
    tr.setSelection(TextSelection.create(tr.doc, start + 1));
  } else {
    tr.delete($from.before(), $from.after());
    const after = tr.mapping.map(start + note.nodeSize);
    tr.insert(after, paragraph.create());
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
  }
  dispatch(tr.scrollIntoView());
  return true;
}

export interface NotesOptions {
  /** Called when what is offered changes, with undefined when nothing is any more. */
  readonly changed: ((suggestions: NoteSuggestions | undefined) => void) | undefined;
}

export const Notes = Extension.create<NotesOptions>({
  name: 'notes',
  addOptions: () => ({ changed: undefined }),
  addProseMirrorPlugins() {
    const { changed } = this.options;
    let shown = 'none';
    return [
      new Plugin<State>({
        key: notesKey,
        state: {
          init: () => ({ from: undefined, highlighted: 0, dismissed: undefined }),
          apply: (tr, old, _before, state) => {
            const meta = tr.getMeta(notesKey) as Meta | undefined;
            const at = typedMarker(state);
            const dismissed = at === undefined ? undefined : old.dismissed;
            if (meta !== undefined && 'dismiss' in meta) {
              return { from: undefined, highlighted: 0, dismissed: at };
            }
            if (at === undefined || at === dismissed) {
              return { from: undefined, highlighted: 0, dismissed };
            }
            const highlighted =
              meta !== undefined && 'move' in meta
                ? meta.move
                : at === old.from
                  ? old.highlighted
                  : 0;
            return { from: at, highlighted, dismissed };
          },
        },
        props: {
          handleKeyDown(view, event) {
            const offered = noteSuggestionsAt(view.state);
            if (offered === undefined) return false;
            const count = offered.kinds.length;
            const dispatch = (meta: Meta): true => {
              view.dispatch(view.state.tr.setMeta(notesKey, meta));
              return true;
            };
            switch (event.key) {
              case 'ArrowDown':
                return dispatch({ move: (offered.highlighted + 1) % count });
              case 'ArrowUp':
                return dispatch({ move: (offered.highlighted - 1 + count) % count });
              case 'Escape':
                return dispatch({ dismiss: true });
              case 'Enter':
              case 'Tab':
                return acceptNoteSuggestion(view, offered.highlighted);
              default:
                return false;
            }
          },
        },
        view: () => ({
          update: (view) => {
            if (changed === undefined) return;
            const offered = noteSuggestionsAt(view.state);
            const from = notesKey.getState(view.state)?.from;
            let at: NoteSuggestions['at'];
            if (offered !== undefined && from !== undefined) {
              try {
                const coords = view.coordsAtPos(from + 1);
                at = { left: coords.left, top: coords.top, bottom: coords.bottom };
              } catch {
                // A view without layout, as in a test, has no coordinates.
              }
            }
            const next = offered === undefined ? undefined : { ...offered, ...(at ? { at } : {}) };
            const key = JSON.stringify(next ?? 'none');
            if (key === shown) return;
            shown = key;
            changed(next);
          },
        }),
      }),
    ];
  },
});
