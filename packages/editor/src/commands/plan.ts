/**
 * What the planners of the editor's commands share: a plan is the transactions of a command, or why
 * it is refused.
 */
import {
  markState,
  type DeclareVariantFix,
  type StyleName,
  type Stylesheet,
  hasLeadIn,
  type VariantMark,
} from '@stanza/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import type { CommandResult, RefusalReason } from '../commands.js';

export type Refusal = Extract<CommandResult, { ok: false }>;
export type Plan =
  | {
      readonly transactions: readonly Transaction[];
      /** What the command did that is not plain to see. */
      readonly note?: string;
    }
  | Refusal;

export const refuse = (
  reason: RefusalReason,
  message: string,
  fix?: DeclareVariantFix,
): Refusal => ({
  ok: false,
  reason,
  message,
  ...(fix !== undefined ? { fix } : {}),
});

/**
 * The refusal of a mark that a style does not offer: with the Declare variant fix when the mark is
 * undeclared, and with where it is left off when that is on purpose (ADR 0107).
 */
export function refuseMark(
  stylesheet: Stylesheet,
  reason: 'mark-not-allowed' | 'marks-not-allowed',
  message: string,
  style: StyleName,
  mark: VariantMark,
): Refusal {
  const state = markState(stylesheet, style, mark);
  const startOnly =
    reason === 'mark-not-allowed' && mark === 'strong' && hasLeadIn(stylesheet, style)
      ? ({ startOnly: true } as const)
      : {};
  if (state.state === 'left-off') {
    return { ok: false, reason, message, leftOff: { style, mark, from: state.from }, ...startOnly };
  }
  return { ...refuse(reason, message, { kind: 'declare-variant', style, mark }), ...startOnly };
}

/** Why a style does not take a mark where it was asked for. */
export const markRefusal = (stylesheet: Stylesheet, style: StyleName, marks: string): string =>
  marks === 'strong' && hasLeadIn(stylesheet, style)
    ? `The style "${style}" allows bold only at the start of a block, as its lead-in.`
    : `The style "${style}" does not allow ${marks}.`;

export const done = (...transactions: Transaction[]): Plan => ({ transactions });
export const isRefusal = (plan: Plan): plan is Refusal => 'ok' in plan;

/** The ID of a block, which a change of kind keeps. */
export const idOf = (node: EditorNode): unknown => node.attrs['id'];

/** What a block keeps when it becomes another kind: its ID and its author comments (ADR 0192). */
export const keptOf = (node: EditorNode): { readonly id: unknown; readonly comments: unknown } => ({
  id: idOf(node),
  comments: node.attrs['comments'],
});

/** Runs a command of ProseMirror against a state and returns what it would do. */
export function fromCommand(
  state: EditorState,
  command: (state: EditorState, dispatch: (tr: Transaction) => void) => boolean,
  failure: string,
): Plan {
  const captured: Transaction[] = [];
  const ok = command(state, (tr) => captured.push(tr));
  return ok ? { transactions: captured } : refuse('not-applicable', failure);
}

export function listDepth(state: EditorState): number {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const name = $from.node(depth).type.name;
    if (name === 'bulletList' || name === 'orderedList') return depth;
  }
  return -1;
}

export const NO_BLOCK = 'Put the cursor in a block of text.';

/**
 * The same state with no plugins, to try a change on. The plugins give IDs and send notices, which
 * must happen once, when the change is made for real.
 */
export const withoutPlugins = (state: EditorState): EditorState =>
  state.reconfigure({ plugins: [] });
