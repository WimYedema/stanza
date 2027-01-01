/**
 * Stanza's own key in a table of data (ADR 0145): the column `key` of a table whose type has no key
 * field is not shown, and the cursor does not stop in it. A row added or pasted without a key of
 * its own, or with one the table has, gets a new one, as `stanza format --assign-ids` writes it.
 * "Show keys", kept per person, draws the key of each row in the left margin beside it, so that it
 * reads as no part of the document.
 */
import { KEY_FIELD_NAME, nodeIdFromRandomBytes, type RecordType } from '@stanza/core';
import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import {
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import { Mapping, type StepMap } from '@tiptap/pm/transform';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { RECORD_TYPES_META } from './forms.js';

/** A cell of the column of Stanza's own key, which is not shown. */
export const OWN_KEY_CLASS = 'stanza-own-key';
/** The key of a row, drawn in the margin beside it with Show keys. */
export const ROW_KEY_CLASS = 'stanza-row-key';

/** The meta of a transaction that turns Show keys on or off. */
const SHOW_KEYS_META = 'stanza-show-keys';

export interface OwnKeysOptions {
  readonly recordTypes: () => readonly RecordType[];
  /** Whether Show keys is on when the editor opens. */
  readonly shown: boolean;
  /** Whether the document is being replaced by text from outside, which is left as it is. */
  readonly replacing: () => boolean;
  /** A new key of Stanza's own. */
  readonly newKey: () => string;
}

interface State {
  readonly shown: boolean;
  readonly decorations: DecorationSet;
  /** The ranges of the hidden cells, to keep the cursor out of them. */
  readonly hidden: readonly (readonly [number, number])[];
}

const KEY = new PluginKey<State>('own-keys');

/**
 * The column of Stanza's own key of a table node, from 0: the first header `key` of a table whose
 * record type the project has, without a key field. Undefined for any other table.
 */
export function ownKeyColumnOf(
  table: EditorNode,
  types: readonly RecordType[],
): number | undefined {
  const name: unknown = table.attrs['recordType'];
  if (typeof name !== 'string') return undefined;
  const type = types.find((each) => each.name === name);
  if (type === undefined || type.key !== undefined) return undefined;
  const header = table.firstChild;
  if (header === null) return undefined;
  for (let at = 0; at < header.childCount; at += 1) {
    if (header.child(at).textContent.trim().toLowerCase() === KEY_FIELD_NAME) return at;
  }
  return undefined;
}

function rowKey(text: string): HTMLElement {
  const key = document.createElement('span');
  key.className = ROW_KEY_CLASS;
  key.contentEditable = 'false';
  key.textContent = text;
  key.title = 'The ID that Stanza gave this row; it is not shown in the document';
  return key;
}

function build(doc: EditorNode, types: readonly RecordType[], shown: boolean): State {
  const found: Decoration[] = [];
  const hidden: (readonly [number, number])[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== 'table') return node.isBlock && !node.isTextblock;
    const column = ownKeyColumnOf(node, types);
    if (column === undefined) return false;
    let rowPos = pos + 1;
    node.forEach((row, _offset, index) => {
      let cellPos = rowPos + 1;
      let first: number | undefined;
      let key = '';
      row.forEach((cell, _cellOffset, at) => {
        if (at === column) {
          found.push(Decoration.node(cellPos, cellPos + cell.nodeSize, { class: OWN_KEY_CLASS }));
          hidden.push([cellPos, cellPos + cell.nodeSize]);
          key = cell.textContent.trim();
        } else {
          first ??= cellPos;
        }
        cellPos += cell.nodeSize;
      });
      if (shown && index > 0 && first !== undefined && key !== '') {
        const text = key;
        found.push(
          Decoration.widget(first + 1, () => rowKey(text), {
            side: -1,
            key: `row-key-${text}`,
            ignoreSelection: true,
          }),
        );
      }
      rowPos += row.nodeSize;
    });
    return false;
  });
  return { shown, decorations: DecorationSet.create(doc, found), hidden };
}

/**
 * The cursor out of a hidden cell: on to the next cell when it moved forward, as Tab from the last
 * column shown does, else back to the end of the cell before.
 */
function outOfHidden(state: EditorState, previous: number, hidden: State['hidden']) {
  const { selection } = state;
  if (!selection.empty) return undefined;
  const head = selection.head;
  const cell = hidden.find(([from, to]) => head > from && head < to);
  if (cell === undefined) return undefined;
  const forward = head >= previous;
  const target = forward
    ? TextSelection.findFrom(state.doc.resolve(cell[1]), 1, true)
    : TextSelection.findFrom(state.doc.resolve(cell[0]), -1, true);
  return target ?? undefined;
}

/**
 * The ranges of the document after a change that its steps wrote, each mapped through the steps
 * after it, so that they are places in the document as it is now.
 */
function touchedRanges(maps: readonly StepMap[]): (readonly [number, number])[] {
  const mapping = new Mapping(maps);
  const ranges: (readonly [number, number])[] = [];
  maps.forEach((map, index) => {
    const rest = mapping.slice(index + 1);
    map.forEach((_oldStart, _oldEnd, from, to) => {
      ranges.push([rest.map(from, -1), rest.map(to, 1)]);
    });
  });
  return ranges;
}

/**
 * A key for each row, in each table with Stanza's own key that a change touched, whose key cell is
 * empty or repeats the key of a row above it; as a transaction on the state, or undefined when no
 * row needs one.
 */
function newKeys(
  state: EditorState,
  maps: readonly StepMap[],
  types: readonly RecordType[],
  newKey: () => string,
): Transaction | undefined {
  const ranges = touchedRanges(maps);
  const cells: number[] = [];
  state.doc.descendants((node, pos) => {
    if (node.type.name !== 'table') return node.isBlock && !node.isTextblock;
    const end = pos + node.nodeSize;
    if (!ranges.some(([from, to]) => from <= end && to >= pos)) return false;
    const column = ownKeyColumnOf(node, types);
    if (column === undefined) return false;
    const seen = new Set<string>();
    let rowPos = pos + 1;
    node.forEach((row, _offset, index) => {
      let cellPos = rowPos + 1;
      row.forEach((cell, _cellOffset, at) => {
        if (at === column && index > 0) {
          const key = cell.textContent.trim();
          if (key === '' || seen.has(key)) cells.push(cellPos);
          else seen.add(key);
        }
        cellPos += cell.nodeSize;
      });
      rowPos += row.nodeSize;
    });
    return false;
  });
  if (cells.length === 0) return undefined;
  const tr = state.tr;
  const { schema } = state;
  // From the last, so that the positions before it stay where they are.
  for (const cellPos of cells.reverse()) {
    const cell = state.doc.nodeAt(cellPos);
    if (cell === null) continue;
    const paragraph = schema.nodes['paragraph']?.create(null, schema.text(newKey()));
    if (paragraph !== undefined)
      tr.replaceWith(cellPos + 1, cellPos + cell.nodeSize - 1, paragraph);
  }
  return tr;
}

export const OwnKeys = Extension.create<OwnKeysOptions>({
  name: 'stanzaOwnKeys',
  addOptions: () => ({
    recordTypes: () => [],
    shown: false,
    replacing: () => false,
    newKey: () => nodeIdFromRandomBytes(crypto.getRandomValues(new Uint8Array(10))),
  }),
  addProseMirrorPlugins() {
    const { recordTypes, shown, replacing, newKey } = this.options;
    return [
      new Plugin<State>({
        key: KEY,
        state: {
          init: (_config, state) => build(state.doc, recordTypes(), shown),
          apply: (tr, previous, _old, state) => {
            const show = tr.getMeta(SHOW_KEYS_META) as boolean | undefined;
            if (!tr.docChanged && show === undefined && tr.getMeta(RECORD_TYPES_META) !== true) {
              return previous;
            }
            return build(state.doc, recordTypes(), show ?? previous.shown);
          },
        },
        appendTransaction: (transactions, old, state) => {
          if (!transactions.some((tr) => tr.selectionSet || tr.docChanged)) return null;
          const hidden = KEY.getState(state)?.hidden ?? [];
          if (hidden.length === 0) return null;
          const target = outOfHidden(state, old.selection.head, hidden);
          const changed = transactions.filter((tr) => tr.docChanged);
          if (changed.length === 0 || replacing()) {
            return target === undefined ? null : state.tr.setSelection(target);
          }
          const maps = changed.flatMap((tr) => tr.mapping.maps);
          const tr = newKeys(state, maps, recordTypes(), newKey);
          if (tr === undefined) return target === undefined ? null : state.tr.setSelection(target);
          if (target !== undefined) tr.setSelection(target.map(tr.doc, tr.mapping));
          return tr;
        },
        props: {
          decorations: (state) => KEY.getState(state)?.decorations ?? DecorationSet.empty,
        },
      }),
    ];
  },
});

/** The transaction that turns Show keys on or off. */
export const setShowKeys = (state: EditorState, shown: boolean): Transaction =>
  state.tr.setMeta(SHOW_KEYS_META, shown);

/** Whether Show keys is on. */
export const keysShown = (state: EditorState): boolean => KEY.getState(state)?.shown ?? false;
