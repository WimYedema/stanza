import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import {
  Plugin,
  Selection,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import type { Stylesheet } from '@stanza/core';
import { breakOnEnter } from './breaks.js';
import { runCommand, type EditorCommand } from './commands.js';
import type { Notice } from './notice.js';

export interface TypingShortcutsOptions {
  /** The stylesheet in force, read whenever a shortcut converts. */
  readonly stylesheet: () => Stylesheet;
  readonly notice: (notice: Notice) => void;
  /**
   * Called after the characters of a shortcut are in the document and before they are converted,
   * so that the host can keep them as an edit of their own, which Undo leaves (ADR 0128).
   */
  readonly typed: () => void;
}

/** A conversion as it was made: Backspace straight after it puts back the document before it. */
interface Converted {
  readonly before: EditorNode;
  readonly after: EditorNode;
  /** Where the cursor was before, and is put back. */
  readonly cursor: number;
  /** Where the cursor was after. */
  readonly at: number;
}

/** What a shortcut does: the text it deletes, then a command on what is left. */
interface Plan {
  readonly deletes: readonly (readonly [number, number])[];
  readonly command: EditorCommand | 'break';
  /** For a mark: the text it goes on, after the deletes. */
  readonly select?: readonly [number, number];
}

/** A character that leaves no doubt that a `*` or `_` after it opens a mark. */
const OPENS_AFTER = /^$|[\s\p{P}\p{S}]/u;

/** The text of a block up to an offset, one character for each inline node that is no text. */
const textBefore = (block: EditorNode, offset: number): string =>
  block.textBetween(0, offset, undefined, '￼');

/**
 * Typing shortcuts (ADR 0128): the characters of the file typed at the start of a paragraph, or
 * around text, become the list, heading, code block, break or mark that they stand for. Each runs
 * the command of ADR 0023, so a refusal leaves the characters and says why. Backspace straight
 * after takes it back.
 */
export const TypingShortcuts = Extension.create<TypingShortcutsOptions>({
  name: 'typingShortcuts',
  // Before the keys of the editor, which take Enter and Backspace.
  priority: 1100,
  addOptions: () => ({
    stylesheet: () => {
      throw new Error('TypingShortcuts needs a stylesheet.');
    },
    notice: () => undefined,
    typed: () => undefined,
  }),
  addStorage: () => ({ converted: undefined as Converted | undefined }),

  addKeyboardShortcuts() {
    const storage = this.storage as { converted: Converted | undefined };
    const editor = this.editor;
    const { stylesheet, notice, typed } = this.options;
    return {
      Enter: () => {
        // A web address that Enter ends becomes a link, and Enter then does what it does (B-391).
        const address = planWebAddressAtCursor(editor.state);
        if (address !== undefined) {
          convert(editor.view, address, stylesheet(), notice, typed, storage, false);
          return false;
        }
        const plan = planOnEnter(editor.state);
        if (plan === undefined) return false;
        return convert(editor.view, plan, stylesheet(), notice, typed, storage, false);
      },
      Backspace: () => {
        const converted = storage.converted;
        storage.converted = undefined;
        const { state } = editor;
        if (
          converted === undefined ||
          state.doc !== converted.after ||
          !state.selection.empty ||
          state.selection.from !== converted.at
        ) {
          return false;
        }
        editor.view.dispatch(restore(state, converted));
        return true;
      },
    };
  },

  addProseMirrorPlugins() {
    const storage = this.storage as { converted: Converted | undefined };
    const { stylesheet, notice, typed } = this.options;
    return [
      new Plugin({
        props: {
          handleTextInput(view, from, to, text) {
            if (view.composing || from !== to) return false;
            const plan = planOnText(view.state, from, text);
            if (plan === undefined) return false;
            // The character is typed first, as it would be, and is an edit of its own.
            view.dispatch(view.state.tr.insertText(text, from, to));
            typed();
            convert(view, plan, stylesheet(), notice, () => undefined, storage, true);
            return true;
          },
        },
      }),
    ];
  },
});

/**
 * Makes the conversion as one transaction, or leaves the text as it is when the command is refused,
 * with the notice of the refusal unless it only has no place here. True when it converted, or when
 * the text was typed already, so the key does nothing else.
 */
function convert(
  view: EditorView,
  plan: Plan,
  stylesheet: Stylesheet,
  notice: (notice: Notice) => void,
  typed: () => void,
  storage: { converted: Converted | undefined },
  wasTyped: boolean,
): boolean {
  const state = view.state;
  const tr = state.tr;
  for (const [from, to] of [...plan.deletes].sort((a, b) => b[0] - a[0])) tr.delete(from, to);
  if (plan.select !== undefined) {
    tr.setSelection(TextSelection.create(tr.doc, plan.select[0], plan.select[1]));
  }
  let current = state.apply(tr);

  if (plan.command === 'break') {
    let made: Transaction | undefined;
    breakOnEnter(
      current,
      (t) => {
        made = t;
      },
      () => undefined,
    );
    if (made === undefined) return wasTyped;
    for (const step of made.steps) tr.step(step);
    current = current.apply(made);
  } else {
    const command = plan.command;
    const result = runCommand(
      current,
      (t) => {
        for (const step of t.steps) tr.step(step);
        current = current.apply(t);
      },
      command,
      stylesheet,
    );
    if (!result.ok) {
      if (result.reason !== 'not-applicable') {
        notice({ code: result.reason, message: result.message, answer: { command, result } });
      }
      return wasTyped;
    }
  }

  tr.setSelection(Selection.fromJSON(tr.doc, current.selection.toJSON()));
  if (
    plan.select !== undefined &&
    plan.command !== 'break' &&
    (plan.command.type === 'toggle-mark' || plan.command.type === 'set-link')
  ) {
    // The cursor goes after the marked text, and what is typed next is without the mark.
    const end = tr.mapping.map(state.selection.from, -1);
    tr.setSelection(TextSelection.create(tr.doc, end));
    const mark = state.schema.marks[plan.command.type === 'set-link' ? 'link' : plan.command.mark];
    if (mark !== undefined) tr.removeStoredMark(mark);
  }
  if (!wasTyped) typed();
  const before = state.doc;
  const cursor = state.selection.from;
  view.dispatch(tr.scrollIntoView());
  storage.converted = { before, after: view.state.doc, cursor, at: view.state.selection.from };
  return true;
}

/** Puts back the document as it was before the conversion, with the cursor where it was. */
function restore(state: EditorState, converted: Converted): Transaction {
  const { before, after } = converted;
  const tr = state.tr;
  const start = before.content.findDiffStart(after.content);
  const end = before.content.findDiffEnd(after.content);
  if (start !== null && end !== null) {
    let { a: endBefore, b: endAfter } = end;
    // The ends overlap when the same text stands on both sides of the change.
    const overlap = start - Math.min(endBefore, endAfter);
    if (overlap > 0) {
      endBefore += overlap;
      endAfter += overlap;
    }
    tr.replace(start, endAfter, before.slice(start, endBefore));
  }
  tr.setSelection(TextSelection.create(tr.doc, converted.cursor));
  return tr.scrollIntoView();
}

/** The marker of a list typed at the start of a paragraph, and its kind. */
const LIST_MARKERS: readonly (readonly [RegExp, 'bulleted' | 'numbered'])[] = [
  [/^[-*•]$/u, 'bulleted'],
  [/^1[.)]$/u, 'numbered'],
];

/** What typing `text` at `pos` converts, if anything. */
function planOnText(state: EditorState, pos: number, text: string): Plan | undefined {
  const $pos = state.doc.resolve(pos);
  const block = $pos.parent;
  if (!block.isTextblock || block.type.name === 'codeBlock') return undefined;
  const before = textBefore(block, $pos.parentOffset);
  const start = $pos.start();
  // A web address that a space ends becomes a link (B-391).
  if (/^\s$/u.test(text)) {
    const address = planWebAddress(state, pos, before);
    if (address !== undefined) return address;
  }
  if (text === ' ' && block.type.name === 'paragraph') {
    const withSpace = [start, pos + 1] as const;
    const heading = /^(#{1,6})$/u.exec(before);
    if (heading !== null) {
      if ($pos.depth !== 1) return undefined;
      const level = heading[1]?.length as 1 | 2 | 3 | 4 | 5 | 6;
      return { deletes: [withSpace], command: { type: 'set-heading', level } };
    }
    for (const [marker, kind] of LIST_MARKERS) {
      if (!marker.test(before)) continue;
      const list = listAround(state, pos);
      if (list === 'other') return undefined;
      if (list !== undefined && list === kind) return undefined;
      return { deletes: [withSpace], command: { type: 'toggle-list', kind } };
    }
    return undefined;
  }
  return planMark(state, pos, before, text);
}

/**
 * Where the paragraph at `pos` stands: `undefined` outside a list, the kind of the list when it is
 * the only, empty paragraph of an item, and `other` in any other place in a list.
 */
function listAround(
  state: EditorState,
  pos: number,
): 'bulleted' | 'numbered' | 'other' | undefined {
  const $pos = state.doc.resolve(pos);
  if ($pos.depth < 3 || $pos.node($pos.depth - 1).type.name !== 'listItem') return undefined;
  const item = $pos.node($pos.depth - 1);
  // The marker is what the paragraph holds up to the cursor, so it is empty when nothing follows.
  if (item.childCount !== 1 || $pos.parentOffset !== $pos.parent.content.size) return 'other';
  return $pos.node($pos.depth - 2).type.name === 'orderedList' ? 'numbered' : 'bulleted';
}

/** A mark closed by the character typed: `**strong**`, `*emphasis*`, `_emphasis_`, `` `code` ``. */
function planMark(state: EditorState, pos: number, before: string, text: string): Plan | undefined {
  const $pos = state.doc.resolve(pos);
  if ($pos.marks().some((mark) => mark.type.name === 'code')) return undefined;
  const start = $pos.start();
  const found = closingMark(before, text);
  if (found === undefined) return undefined;
  const { open, length, mark } = found;
  const from = start + open;
  const inner = [from + length, pos] as const;
  // No text of the mark may hold an inline node, or already be code.
  const code = state.schema.marks['code'];
  if (state.doc.textBetween(inner[0], inner[1], undefined, '￼').includes('￼')) {
    return undefined;
  }
  if (code !== undefined && state.doc.rangeHasMark(inner[0], inner[1], code)) return undefined;
  // The closing characters are typed and then deleted with the opening ones.
  const closing = length - 1;
  return {
    deletes: [
      [from, from + length],
      [pos - closing, pos + 1],
    ],
    command: { type: 'toggle-mark', mark },
    select: [from, pos - closing - length],
  };
}

/**
 * The opening of the mark that `typed` closes, at the end of `before`: its offset, the length of
 * its characters, and the mark.
 */
export function closingMark(
  before: string,
  typed: string,
): { open: number; length: number; mark: 'strong' | 'emphasis' | 'code' } | undefined {
  const text = before + typed;
  if (typed === '`') {
    const open = before.lastIndexOf('`');
    if (open < 0 || open === before.length - 1) return undefined;
    if (before.slice(open + 1).trim() === '') return undefined;
    return { open, length: 1, mark: 'code' };
  }
  if (typed !== '*' && typed !== '_') return undefined;
  const double = typed === '*' && before.endsWith('*') && !before.endsWith('**');
  const delimiter = double ? '**' : typed;
  const length = delimiter.length;
  const body = text.slice(0, text.length - length);
  // The text must not end with a space, or be a run of the delimiter.
  if (body === '' || /\s$/u.test(body) || body.endsWith(typed)) return undefined;
  const open = body.lastIndexOf(delimiter);
  if (open < 0) return undefined;
  const inner = body.slice(open + length);
  if (inner === '' || /^\s/u.test(inner) || inner.includes(typed)) return undefined;
  // The opening characters stand after a space, punctuation or the start of the block, and are
  // not part of a longer run: `snake_case` and `2 * 3` stay text.
  const previous = body.slice(Math.max(0, open - 1), open);
  if (previous === typed || !OPENS_AFTER.test(previous)) return undefined;
  return { open, length, mark: double ? 'strong' : 'emphasis' };
}

/** What Enter converts: a paragraph that holds only three backticks, `***` or `---`. */
function planOnEnter(state: EditorState): Plan | undefined {
  const { selection } = state;
  if (!selection.empty) return undefined;
  const { $from } = selection;
  const block = $from.parent;
  if (block.type.name !== 'paragraph' || $from.parentOffset !== block.content.size)
    return undefined;
  const text = block.textContent;
  if (block.childCount === 0 || text.length !== block.content.size) return undefined;
  const all = [$from.start(), $from.end()] as const;
  const fence = /^```([\w+#.-]*)$/u.exec(text);
  if (fence !== null) {
    if (block.firstChild?.marks.length !== 0) return undefined;
    const language = fence[1] ?? '';
    return {
      deletes: [all],
      command: { type: 'toggle-code-block', ...(language !== '' ? { language } : {}) },
    };
  }
  if (text === '***' || text === '---') return { deletes: [all], command: 'break' };
  return undefined;
}

/**
 * The web address at the end of `before`, as typed in running text: `http://` or `https://` and
 * a host, or `www.` and a host, after a space, an opening bracket or the start of the block. The
 * punctuation that ends a sentence or a bracket around it is not part of it.
 */
export function webAddressAtEnd(
  before: string,
): { readonly start: number; readonly text: string; readonly href: string } | undefined {
  const found = /(?:^|[\s(<[])((?:https?:\/\/|www\.)[^\s<>]+)$/u.exec(before);
  const whole = found?.[1];
  if (found === null || whole === undefined) return undefined;
  let text = whole.replace(/[.,;:!?'"\]>]+$/u, '');
  // A closing bracket belongs to the address only when the address opened one.
  while (
    text.endsWith(')') &&
    (text.match(/\(/gu) ?? []).length < (text.match(/\)/gu) ?? []).length
  ) {
    text = text.slice(0, -1).replace(/[.,;:!?'"]+$/u, '');
  }
  const host = /^(?:https?:\/\/|www\.)([^/?#\s]+)/u.exec(text)?.[1] ?? '';
  // A host has a dot, as in example.com, or is localhost.
  if (!host.includes('.') && !/^localhost(?::\d+)?$/u.test(host)) return undefined;
  if (host.startsWith('.') || host.endsWith('.')) return undefined;
  const start = before.length - whole.length;
  return { start, text, href: text.startsWith('www.') ? `https://${text}` : text };
}

/** What a space or Enter typed at `pos` makes of a web address that it ends, if anything. */
function planWebAddress(state: EditorState, pos: number, before: string): Plan | undefined {
  const $pos = state.doc.resolve(pos);
  if ($pos.marks().some((mark) => mark.type.name === 'code')) return undefined;
  const found = webAddressAtEnd(before);
  if (found === undefined) return undefined;
  const from = $pos.start() + found.start;
  const to = from + found.text.length;
  // Text that holds an inline node, is code, or is a link already stays as it is.
  if (state.doc.textBetween(from, to, undefined, '￼').includes('￼')) return undefined;
  for (const name of ['code', 'link']) {
    const mark = state.schema.marks[name];
    if (mark !== undefined && state.doc.rangeHasMark(from, to, mark)) return undefined;
  }
  return { deletes: [], command: { type: 'set-link', href: found.href }, select: [from, to] };
}

/** The web address before the cursor that Enter ends, in a block that is no code block. */
function planWebAddressAtCursor(state: EditorState): Plan | undefined {
  const { selection } = state;
  if (!selection.empty) return undefined;
  const { $from } = selection;
  const block = $from.parent;
  if (!block.isTextblock || block.type.name === 'codeBlock') return undefined;
  return planWebAddress(state, $from.pos, textBefore(block, $from.parentOffset));
}
