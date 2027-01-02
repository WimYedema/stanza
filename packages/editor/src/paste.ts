import { Extension, getChangedRanges } from '@tiptap/core';
import type { Slice } from '@tiptap/pm/model';
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import {
  VARIANT_MARKS,
  type HeadingLevel,
  markAllowed,
  type LinkSchemes,
  type StyleName,
  type Stylesheet,
} from '@stanza/core';
import { leadInEnd, textStyle } from './block-styles.js';
import { recordsIn } from './records-source.js';
import type { Notice } from './notice.js';
import { normalizePastedHtml } from './paste-html.js';
import { tellLargerLines, type LargerTexts } from './hints.js';
import { largerLines, type LargerLines } from './larger-lines.js';
import { pastedTable, placeTable } from './paste-table.js';
import { cellPlace, inNote } from './selection.js';

export interface StanzaPasteOptions {
  readonly schemes: () => LinkSchemes;
  /** The stylesheet in force, read whenever something is pasted. */
  readonly stylesheet: () => Stylesheet;
  readonly notice: (notice: Notice) => void;
}

/**
 * The levels of the larger lines: the largest is one below the heading above the place of the
 * paste, and each smaller size one below that. A paste with headings of its own says them itself.
 */
function levelsOf({ ranks, headings }: LargerLines, before: EditorState): LargerTexts {
  let above = 0;
  const at = before.selection.$from.index(0);
  before.doc.forEach((node, _pos, index) => {
    if (index < at && node.type.name === 'heading') above = Number(node.attrs['level']);
  });
  return new Map(
    [...ranks].map(([text, rank]) => [
      text,
      headings ? {} : { level: Math.min(above + rank, 6) as HeadingLevel },
    ]),
  );
}

/** What an item of a list holds where a list in a table cell or a note may not (ADRs 0048, 0157). */
function outOfPlace(slice: Slice): boolean {
  let found = false;
  slice.content.descendants((node, _pos, parent) => {
    if (parent?.type.name === 'listItem' && !node.type.isInGroup('cellBlock')) found = true;
    return !found;
  });
  return found;
}

/** The editors in which text is being pasted as it is. */
const pastingLines = new WeakSet<EditorView>();

/** Pastes text as the lines that it is, also when they are a Markdown table (ADR 0197, B-543). */
export function pasteLines(view: EditorView, text: string): void {
  pastingLines.add(view);
  try {
    view.pasteText(text);
  } finally {
    pastingLines.delete(view);
  }
}

/**
 * Paste normalisation (ADR 0023). The HTML is cleaned before it is read, and afterwards the marks
 * that the style of the text where it landed does not allow are taken off the pasted text, with a
 * notice. Nothing of what was already there is touched. Lines that are a Markdown table become a table
 * (B-487), except those pasted as plain text (Ctrl+Shift+V) or copied from the editor.
 */
export const StanzaPaste = Extension.create<StanzaPasteOptions>({
  name: 'stanzaPaste',
  addOptions: () => ({
    schemes: () => ({}),
    stylesheet: () => {
      throw new Error('StanzaPaste needs a stylesheet.');
    },
    notice: () => undefined,
  }),
  addProseMirrorPlugins() {
    const { stylesheet, notice, schemes } = this.options;
    /** The larger lines of the HTML that is being pasted, until its transaction. */
    let larger: LargerLines | undefined;
    /** Whether what is being pasted stays the lines that it is, also when they are a table. */
    let asLines = false;
    return [
      new Plugin({
        key: new PluginKey('stanza-paste'),
        props: {
          transformPastedText: (text, plain) => {
            asLines = plain;
            return text;
          },
          transformPastedHTML: (html, view) => {
            asLines = html.includes('data-pm-slice');
            const intoCell = cellPlace(view.state.selection.$from) !== undefined;
            larger = intoCell ? undefined : largerLines(html);
            return normalizePastedHtml(html, stylesheet(), intoCell, schemes(), notice);
          },
          // Dragged content is not cleaned as a paste is, so a list with a code block would come
          // into a cell, where it cannot be saved (B-518).
          handleDrop: (view, event, slice) => {
            const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
            if (at === null || !outOfPlace(slice)) return false;
            const $at = view.state.doc.resolve(at.pos);
            const note = inNote($at);
            if (!note && cellPlace($at) === undefined) return false;
            notice({
              code: 'drop-refused',
              message: `A ${note ? 'note' : 'table cell'} holds paragraphs and lists only, and this list holds more. Nothing was moved.`,
            });
            return true;
          },
          handlePaste: (view, _event, slice) => {
            const table =
              asLines || pastingLines.has(view) ? undefined : pastedTable(slice, view.state.schema);
            const tr = table === undefined ? undefined : placeTable(view.state, table);
            if (tr === undefined) return false;
            view.dispatch(tr.scrollIntoView().setMeta('paste', true).setMeta('uiEvent', 'paste'));
            return true;
          },
        },
        appendTransaction(transactions, before, state) {
          const sheet = stylesheet();
          const tr = state.tr;
          const dropped = new Map<StyleName, Set<string>>();
          transactions.forEach((transaction, index) => {
            if (transaction.getMeta('uiEvent') !== 'paste') return;
            const later = transactions.slice(index + 1);
            for (const { newRange } of getChangedRanges(transaction)) {
              const from = later.reduce(
                (pos: number, t: Transaction) => t.mapping.map(pos, -1),
                newRange.from,
              );
              const to = later.reduce(
                (pos: number, t: Transaction) => t.mapping.map(pos, 1),
                newRange.to,
              );
              state.doc.nodesBetween(from, to, (node, pos) => {
                if (!node.isTextblock) return true;
                const style = textStyle(state.doc, pos, node, sheet, recordsIn(state));
                if (style === undefined) return false;
                const start = Math.max(from, pos + 1);
                const end = Math.min(to, pos + node.nodeSize - 1);
                for (const mark of VARIANT_MARKS) {
                  const type = state.schema.marks[mark];
                  if (type === undefined || markAllowed(sheet, style, mark)) continue;
                  // Bold at the start of the block is its lead-in, where the style has them.
                  const leadIn =
                    mark === 'strong'
                      ? leadInEnd(state.doc, pos, node, sheet, recordsIn(state))
                      : undefined;
                  const after = Math.max(start, leadIn ?? start);
                  if (after >= end || !state.doc.rangeHasMark(after, end, type)) continue;
                  tr.removeMark(after, end, type);
                  dropped.set(style, (dropped.get(style) ?? new Set()).add(mark));
                }
                return false;
              });
            }
          });
          for (const [style, marks] of dropped) {
            notice({
              code: 'paste-marks-dropped',
              message: `The style "${style}" does not allow ${[...marks].join(', ')}. They were removed from the pasted text.`,
            });
          }
          if (transactions.some((each) => each.getMeta('uiEvent') === 'paste')) {
            const found = larger;
            larger = undefined;
            if (found !== undefined && found.ranks.size > 0) {
              return tellLargerLines(tr, levelsOf(found, before));
            }
          }
          return tr.docChanged ? tr : null;
        },
      }),
    ];
  },
});
