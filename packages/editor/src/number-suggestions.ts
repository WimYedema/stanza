import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, TextSelection, type EditorState } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { captionStyle, type CaptionKind, type Stylesheet } from '@stanza/core';
import { captionText, editorNumbers, numberedCaptions } from './captions.js';

/**
 * Typing the label of a caption kind offers a reference to a numbered figure or table (item 220,
 * ADR 0102). After "Figure " or "Table " (the labels of the stylesheet, in any case) the numbered
 * blocks of that kind are offered, while the typing goes on in the text. A number typed after the
 * label highlights the block with that number, and the arrow keys move the highlight. Enter or Tab
 * inserts a reference only to a highlighted block, so that nothing is inserted unasked; Escape, or
 * any other text, leaves what was typed as it is.
 */

/** A numbered figure or table that a reference can be made to. */
export interface NumberSuggestion {
  readonly id: string;
  readonly kind: CaptionKind;
  /** "Figure 2", as the reference will show it. */
  readonly number: string;
  /** The text of its caption. */
  readonly caption: string;
}

/** What is offered at the cursor, for the host to show. */
export interface NumberSuggestions {
  readonly kind: CaptionKind;
  /** The text that a reference takes the place of, as typed: "Figure 2". */
  readonly typed: string;
  readonly candidates: readonly NumberSuggestion[];
  /** The candidate that Enter or Tab inserts, if any. */
  readonly highlighted: number | undefined;
  /** Where the typed text starts on the screen, to put the list under it; absent without layout. */
  readonly at?: { readonly left: number; readonly top: number; readonly bottom: number };
}

interface Trigger {
  readonly kind: CaptionKind;
  readonly from: number;
  readonly to: number;
  readonly digits: string;
}

interface State {
  readonly trigger: Trigger | undefined;
  /** Set by the arrow keys; a typed number replaces it. */
  readonly moved: number | undefined;
  /** The start of a trigger that Escape dismissed, which stays quiet until it is gone. */
  readonly dismissed: number | undefined;
}

type Meta = { readonly move: number } | { readonly dismiss: true };

export const numberSuggestionsKey = new PluginKey<State>('stanza-number-suggestions');

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The label and a space, and maybe a number, just before an empty selection in running text. */
function findTrigger(state: EditorState, stylesheet: Stylesheet): Trigger | undefined {
  const { selection } = state;
  if (!selection.empty) return undefined;
  const { $from } = selection;
  const block = $from.parent;
  if (!block.isTextblock || block.type.spec.code === true) return undefined;
  if ((state.storedMarks ?? $from.marks()).some((mark) => mark.type.name === 'code')) {
    return undefined;
  }
  // Atoms count as one character that is no letter, so that a label after one is still a word.
  const before = block.textBetween(0, $from.parentOffset, undefined, '￼');
  for (const kind of ['figure', 'table'] as const) {
    const label = captionStyle(stylesheet, kind).label.trim();
    if (label === '') continue;
    const found = new RegExp(
      `(?:^|[^\\p{L}\\p{N}_])(${escapeRegExp(label)}[ \\u00a0](\\d*))$`,
      'iu',
    ).exec(before);
    const typed = found?.[1];
    if (found === null || typed === undefined) continue;
    return {
      kind,
      from: $from.pos - typed.length,
      to: $from.pos,
      digits: found[2] ?? '',
    };
  }
  return undefined;
}

/** The numbered blocks of a kind, in order, as the document numbers them. */
function candidatesOf(
  doc: EditorNode,
  kind: CaptionKind,
  stylesheet: Stylesheet,
): NumberSuggestion[] {
  const { label } = captionStyle(stylesheet, kind);
  const found: NumberSuggestion[] = [];
  const numbers = editorNumbers(doc, stylesheet);
  let count = 0;
  for (const [index, owned] of numberedCaptions(doc)) {
    if (owned.kind !== kind) continue;
    count += 1;
    const id: unknown = doc.child(owned.owner).attrs['id'];
    if (typeof id !== 'string') continue;
    found.push({
      id,
      kind,
      number: `${label} ${String(count)}`.trim(),
      caption: captionText(doc.child(index), numbers),
    });
  }
  return found;
}

function highlightOf(
  state: State,
  candidates: readonly NumberSuggestion[],
  trigger: Trigger,
): number | undefined {
  if (candidates.length === 0) return undefined;
  if (trigger.digits !== '') {
    const index = candidates.findIndex(
      (candidate) => candidate.number.split(/\s+/).at(-1) === trigger.digits,
    );
    return index < 0 ? undefined : index;
  }
  return state.moved;
}

/** What the plugin offers now, or undefined when nothing is. */
export function numberSuggestionsAt(
  editorState: EditorState,
  stylesheet: Stylesheet,
): (NumberSuggestions & { readonly from: number; readonly to: number }) | undefined {
  const state = numberSuggestionsKey.getState(editorState);
  const trigger = state?.trigger;
  if (state === undefined || trigger === undefined || state.dismissed === trigger.from) {
    return undefined;
  }
  const candidates = candidatesOf(editorState.doc, trigger.kind, stylesheet);
  if (candidates.length === 0) return undefined;
  return {
    kind: trigger.kind,
    typed: editorState.doc.textBetween(trigger.from, trigger.to),
    candidates,
    highlighted: highlightOf(state, candidates, trigger),
    from: trigger.from,
    to: trigger.to,
  };
}

/**
 * Puts a reference to a candidate in place of the typed text, with the marks around it but no
 * link or code, as the command `insert-number-reference` does. False when nothing is offered.
 */
export function acceptNumberSuggestion(
  view: EditorView,
  stylesheet: Stylesheet,
  index: number,
): boolean {
  const offered = numberSuggestionsAt(view.state, stylesheet);
  const candidate = offered?.candidates[index];
  const type = view.state.schema.nodes['numberRef'];
  if (offered === undefined || candidate === undefined || type === undefined) return false;
  const { state } = view;
  const marks = (state.storedMarks ?? state.selection.$from.marks()).filter(
    (mark) => mark.type.name !== 'link' && mark.type.name !== 'code',
  );
  const node = type.create({ target: candidate.id, label: candidate.kind }, null, marks);
  const tr = state.tr.replaceWith(offered.from, offered.to, node);
  tr.setSelection(TextSelection.create(tr.doc, offered.from + 1));
  view.dispatch(tr);
  return true;
}

export interface NumberSuggestionsOptions {
  readonly stylesheet: () => Stylesheet;
  /** Called when what is offered changes, with undefined when nothing is any more. */
  readonly changed: ((suggestions: NumberSuggestions | undefined) => void) | undefined;
}

export const NumberSuggestionsPlugin = Extension.create<NumberSuggestionsOptions>({
  name: 'numberSuggestions',
  addOptions: () => ({
    stylesheet: () => {
      throw new Error('NumberSuggestions needs a stylesheet.');
    },
    changed: undefined,
  }),
  addProseMirrorPlugins() {
    const { stylesheet, changed } = this.options;
    let shown = 'none';
    return [
      new Plugin<State>({
        key: numberSuggestionsKey,
        state: {
          init: () => ({ trigger: undefined, moved: undefined, dismissed: undefined }),
          apply: (tr, old, _before, state) => {
            const meta = tr.getMeta(numberSuggestionsKey) as Meta | undefined;
            const trigger = findTrigger(state, stylesheet());
            const same = trigger !== undefined && trigger.from === old.trigger?.from;
            const dismissed = trigger === undefined ? undefined : old.dismissed;
            if (meta !== undefined && 'dismiss' in meta) {
              return { trigger, moved: undefined, dismissed: trigger?.from };
            }
            if (meta !== undefined && 'move' in meta) {
              return { trigger, moved: meta.move, dismissed };
            }
            return {
              trigger,
              // A typed number takes over from the arrows; a new trigger starts afresh.
              moved: same && trigger.digits === '' ? old.moved : undefined,
              dismissed,
            };
          },
        },
        props: {
          handleKeyDown(view, event) {
            const offered = numberSuggestionsAt(view.state, stylesheet());
            if (offered === undefined) return false;
            const count = offered.candidates.length;
            const dispatch = (meta: Meta): true => {
              view.dispatch(view.state.tr.setMeta(numberSuggestionsKey, meta));
              return true;
            };
            switch (event.key) {
              case 'ArrowDown':
                return dispatch({ move: ((offered.highlighted ?? -1) + 1) % count });
              case 'ArrowUp':
                return dispatch({ move: ((offered.highlighted ?? count) - 1 + count) % count });
              case 'Escape':
                return dispatch({ dismiss: true });
              case 'Enter':
              case 'Tab':
                // Only a block that was chosen: a number or the arrows highlight it.
                return offered.highlighted !== undefined
                  ? acceptNumberSuggestion(view, stylesheet(), offered.highlighted)
                  : false;
              default:
                return false;
            }
          },
        },
        view: () => ({
          update: (view) => {
            if (changed === undefined) return;
            const offered = numberSuggestionsAt(view.state, stylesheet());
            let at: NumberSuggestions['at'];
            if (offered !== undefined) {
              try {
                const coords = view.coordsAtPos(offered.from);
                at = { left: coords.left, top: coords.top, bottom: coords.bottom };
              } catch {
                // A view without layout, as in a test, has no coordinates.
              }
            }
            const next =
              offered === undefined
                ? undefined
                : {
                    kind: offered.kind,
                    typed: offered.typed,
                    candidates: offered.candidates,
                    highlighted: offered.highlighted,
                    ...(at !== undefined ? { at } : {}),
                  };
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
