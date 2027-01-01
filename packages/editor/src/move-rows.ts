/**
 * The handle of a row and the keys that move it (ADR 0185): a grip on the left edge of the row under
 * the pointer and of the row with the cursor. A click selects the row, Shift and a click the rows
 * up to there, and dragging moves the row, or the selected rows when it is one of them. Alt+Up and
 * Alt+Down move the rows of the selection by one.
 */
import { Extension } from '@tiptap/core';
import type { RecordType } from '@stanza/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { CellSelection } from '@tiptap/pm/tables';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { selectedView } from './commands/blocks.js';
import { isRefusal } from './commands/plan.js';
import { planTable } from './commands/tables.js';
import { RECORD_TYPES_META } from './forms.js';
import { movableRows, moveRows, rowPosition } from './move-cells.js';
import { ownKeyColumnOf } from './own-keys.js';

/** The handle of a row. */
export const ROW_GRIP_CLASS = 'stanza-row-grip';
/** The row that holds the cursor, whose handle is shown. */
export const ROW_AT_CURSOR_CLASS = 'stanza-row-at-cursor';
/** The line that shows where the dragged rows land. */
export const ROW_LANDING_CLASS = 'stanza-row-landing';

/** How far the pointer goes before a press on the handle is a drag, in pixels. */
const DRAG_START = 4;
/** How near the edge of what is scrolled the pointer makes it scroll, and by how much a frame. */
const SCROLL_EDGE = 56;
const SCROLL_STEP = 12;

/** What came of moving a row, to say it: where the row is now, or why it stays. */
export interface RowMoveAnswer {
  /**
   * `heard` is for a screen reader alone; `told` is shown; `view` is about a view, whose order is
   * that of its Sort.
   */
  readonly kind: 'heard' | 'told' | 'view';
  readonly text: string;
}

export interface MoveRowsOptions {
  readonly editable: () => boolean;
  readonly recordTypes: () => readonly RecordType[];
  readonly answered: (answer: RowMoveAnswer) => void;
}

const KEY = new PluginKey<DecorationSet>('moveRows');

function grip(): HTMLElement {
  const element = document.createElement('span');
  // The sign is drawn by the style, so that it is never part of the text of the cell.
  element.className = ROW_GRIP_CLASS;
  element.contentEditable = 'false';
  element.title = 'Drag to move the row (Alt+Up, Alt+Down)';
  // The keys do the same, and are what a screen reader hears of.
  element.setAttribute('aria-hidden', 'true');
  return element;
}

/** A handle in the first shown cell of each row that can move, in every table but the forms. */
function grips(doc: EditorNode, types: readonly RecordType[]): DecorationSet {
  const found: Decoration[] = [];
  doc.descendants((table, pos) => {
    if (table.type.name !== 'table') return !table.isTextblock;
    if (table.attrs['form'] != null) return false;
    const { first, end } = movableRows(table);
    const own = ownKeyColumnOf(table, types);
    table.forEach((row, offset, index) => {
      if (index < first || index >= end) return;
      const hidden = own === 0 ? (row.firstChild?.nodeSize ?? 0) : 0;
      found.push(
        Decoration.widget(pos + 1 + offset + 1 + hidden + 1, grip, {
          side: -2,
          key: 'row-grip',
          ignoreSelection: true,
          stopEvent: () => true,
        }),
      );
    });
    return true;
  });
  return DecorationSet.create(doc, found);
}

/** The row that holds the head of the selection, marked so that its handle is shown. */
function rowAtCursor(state: EditorState): Decoration | undefined {
  const { $head } = state.selection;
  for (let depth = $head.depth; depth > 0; depth -= 1) {
    if ($head.node(depth).type.name !== 'tableRow') continue;
    return Decoration.node($head.before(depth), $head.after(depth), { class: ROW_AT_CURSOR_CLASS });
  }
  return undefined;
}

/** A row of a table in the document. */
interface RowAt {
  readonly tablePos: number;
  readonly table: EditorNode;
  readonly index: number;
}

/** The row that a handle belongs to. */
function rowOf(view: EditorView, handle: Element): RowAt | undefined {
  const row = handle.closest('tr');
  if (row === null) return undefined;
  const $pos = view.state.doc.resolve(view.posAtDOM(row, 0));
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    if ($pos.node(depth).type.name !== 'table') continue;
    return { tablePos: $pos.before(depth), table: $pos.node(depth), index: $pos.index(depth) };
  }
  return undefined;
}

/** The rows of the table at `tablePos` that are selected as cells, first and last. */
function selectedRows(state: EditorState, tablePos: number): readonly [number, number] | undefined {
  const { selection } = state;
  if (!(selection instanceof CellSelection)) return undefined;
  const { $anchorCell, $headCell } = selection;
  if ($anchorCell.before(-1) !== tablePos) return undefined;
  const ends = [$anchorCell.index(-1), $headCell.index(-1)] as const;
  return [Math.min(...ends), Math.max(...ends)];
}

/** Selects whole rows of a table, from `anchor` to `head`. */
function selectRows(view: EditorView, tablePos: number, anchor: number, head: number): void {
  const { doc, tr } = view.state;
  const table = doc.nodeAt(tablePos);
  if (table === null) return;
  const cell = (index: number) => doc.resolve(rowPosition(table, tablePos, index) + 1);
  view.dispatch(tr.setSelection(CellSelection.rowSelection(cell(anchor), cell(head))));
}

/** The element that scrolls the page: the nearest that can, or the window's. */
function scrollerOf(element: Element): Element | null {
  for (let at = element.parentElement; at !== null; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if ((overflowY === 'auto' || overflowY === 'scroll') && at.scrollHeight > at.clientHeight) {
      return at;
    }
  }
  return element.ownerDocument.scrollingElement;
}

/**
 * A press on a handle until it is let go: a click, which selects, or a drag, which moves the rows.
 * Returns what stops it.
 */
function press(
  view: EditorView,
  row: RowAt,
  event: PointerEvent,
  answered: MoveRowsOptions['answered'],
): () => void {
  const owner = view.dom.ownerDocument;
  const { tablePos } = row;
  const pressed = view.state.doc;
  const chosen = selectedRows(view.state, tablePos);
  const inChosen = chosen !== undefined && row.index >= chosen[0] && row.index <= chosen[1];
  const [from, last] = inChosen ? chosen : [row.index, row.index];
  const { first, end } = movableRows(row.table);
  let line: HTMLElement | undefined;
  let target: number | undefined;
  let pointer = event.clientY;
  let frame = 0;

  const rows = (): HTMLElement[] => {
    const table = view.nodeDOM(tablePos);
    return table instanceof HTMLTableElement ? [...table.rows] : [];
  };
  /** Shows where the rows would land for the pointer as it is now. */
  const land = (): void => {
    const boxes = rows().map((each) => each.getBoundingClientRect());
    const below = boxes.findIndex((box) => pointer < (box.top + box.bottom) / 2);
    target = Math.min(end, Math.max(first, below < 0 ? boxes.length : below));
    const box = boxes[target] ?? boxes[target - 1];
    if (line === undefined || box === undefined) return;
    line.style.left = `${String(box.left)}px`;
    line.style.width = `${String(box.width)}px`;
    line.style.top = `${String((target < boxes.length ? box.top : box.bottom) - 1)}px`;
  };
  const scroll = (): void => {
    const scroller = scrollerOf(view.dom);
    const window = owner.defaultView;
    if (scroller !== null && window !== null) {
      const page = scroller === owner.scrollingElement;
      const box = scroller.getBoundingClientRect();
      const top = page ? 0 : Math.max(0, box.top);
      const bottom = page ? window.innerHeight : Math.min(window.innerHeight, box.bottom);
      const by =
        pointer < top + SCROLL_EDGE
          ? -SCROLL_STEP
          : pointer > bottom - SCROLL_EDGE
            ? SCROLL_STEP
            : 0;
      if (by !== 0) {
        scroller.scrollBy(0, by);
        land();
      }
    }
    frame = requestAnimationFrame(scroll);
  };
  const move = (moved: PointerEvent): void => {
    pointer = moved.clientY;
    if (line === undefined) {
      if (Math.abs(pointer - event.clientY) < DRAG_START) return;
      line = owner.createElement('div');
      line.className = ROW_LANDING_CLASS;
      (view.dom.parentElement ?? owner.body).append(line);
      view.dom.classList.add('stanza-moving-row');
      frame = requestAnimationFrame(scroll);
    }
    land();
  };
  const stop = (): void => {
    cancelAnimationFrame(frame);
    line?.remove();
    view.dom.classList.remove('stanza-moving-row');
    owner.removeEventListener('pointermove', move);
    owner.removeEventListener('pointerup', up);
    owner.removeEventListener('pointercancel', stop);
    owner.removeEventListener('keydown', key, true);
  };
  const up = (): void => {
    const dragged = line !== undefined;
    stop();
    // A change from outside while the button was down can have put other rows there.
    if (view.state.doc !== pressed) return;
    if (!dragged) {
      const { selection } = view.state;
      const anchor =
        !event.shiftKey || selection.$anchor.depth < 1
          ? row.index
          : (rowIndexIn(selection.$anchor, tablePos) ?? row.index);
      selectRows(view, tablePos, anchor, row.index);
      view.focus();
      return;
    }
    if (target === undefined) return;
    const tr = moveRows(view.state, tablePos, from, last + 1, target);
    view.focus();
    if (tr === undefined) return;
    view.dispatch(tr);
    const start = target > from ? target - (last + 1 - from) : target;
    selectRows(view, tablePos, start, start + last - from);
    const table = view.state.doc.nodeAt(tablePos);
    if (table !== null) {
      answered({ kind: 'heard', text: rowsMoved(table, start, start + last - from) });
    }
  };
  const key = (pressedKey: KeyboardEvent): void => {
    if (pressedKey.key !== 'Escape') return;
    pressedKey.preventDefault();
    pressedKey.stopPropagation();
    stop();
  };
  owner.addEventListener('pointermove', move);
  owner.addEventListener('pointerup', up);
  owner.addEventListener('pointercancel', stop);
  owner.addEventListener('keydown', key, true);
  return stop;
}

/** The row of the table at `tablePos` that holds a position. */
function rowIndexIn(
  $pos: EditorState['selection']['$anchor'],
  tablePos: number,
): number | undefined {
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    if ($pos.before(depth) === tablePos) return $pos.index(depth);
  }
  return undefined;
}

/** Where moved rows are now, among the rows that can move: "Row 3 of 8". */
function rowsMoved(table: EditorNode, from: number, last: number): string {
  const { first, end } = movableRows(table);
  const place = (index: number): string => String(index - first + 1);
  const of = `of ${String(end - first)}`;
  return from === last ? `Row ${place(from)} ${of}` : `Rows ${place(from)} to ${place(last)} ${of}`;
}

/** Alt+Up and Alt+Down: true when they are taken, which is in a table and on a view. */
function moveByKey(
  view: EditorView,
  direction: 'up' | 'down',
  { editable, answered }: MoveRowsOptions,
): boolean {
  const { state } = view;
  if (!editable()) return false;
  if (selectedView(state) !== undefined) {
    answered({
      kind: 'view',
      text: 'This table follows its data. Change its order under Sort.',
    });
    return true;
  }
  const { $head } = state.selection;
  let tablePos: number | undefined;
  for (let depth = $head.depth; depth > 0; depth -= 1) {
    if ($head.node(depth).type.name !== 'table') continue;
    tablePos = $head.before(depth);
    break;
  }
  if (tablePos === undefined) return false;
  const plan = planTable(state, { type: 'move-row', direction });
  if (isRefusal(plan)) {
    const end = plan.reason === 'first-row' || plan.reason === 'last-row';
    answered({ kind: end ? 'heard' : 'told', text: plan.message });
    return true;
  }
  for (const tr of plan.transactions) view.dispatch(tr.scrollIntoView());
  const table = view.state.doc.nodeAt(tablePos);
  const { selection } = view.state;
  const rows = selectedRows(view.state, tablePos);
  const from = rows?.[0] ?? rowIndexIn(selection.$from, tablePos);
  const last = rows?.[1] ?? rowIndexIn(selection.$to, tablePos);
  if (table !== null && from !== undefined && last !== undefined) {
    answered({ kind: 'heard', text: rowsMoved(table, from, last) });
  }
  return true;
}

export const MoveRows = Extension.create<MoveRowsOptions>({
  name: 'moveRows',
  addOptions: () => ({
    editable: () => true,
    recordTypes: () => [],
    answered: () => undefined,
  }),
  addKeyboardShortcuts() {
    const by = (direction: 'up' | 'down') => () =>
      moveByKey(this.editor.view, direction, this.options);
    return { 'Alt-ArrowUp': by('up'), 'Alt-ArrowDown': by('down') };
  },
  addProseMirrorPlugins() {
    const { editable, recordTypes, answered } = this.options;
    return [
      new Plugin<DecorationSet>({
        key: KEY,
        state: {
          init: (_config, state) => grips(state.doc, recordTypes()),
          apply: (tr, old, _before, state) =>
            tr.docChanged || tr.getMeta(RECORD_TYPES_META) === true
              ? grips(state.doc, recordTypes())
              : old,
        },
        props: {
          decorations: (state) => {
            if (!editable()) return DecorationSet.empty;
            const all = KEY.getState(state) ?? DecorationSet.empty;
            const row = rowAtCursor(state);
            return row === undefined ? all : all.add(state.doc, [row]);
          },
        },
        view: (view) => {
          let stop: (() => void) | undefined;
          const onHandle = (event: Event): Element | undefined =>
            event.target instanceof Element && event.target.classList.contains(ROW_GRIP_CLASS)
              ? event.target
              : undefined;
          const down = (event: PointerEvent): void => {
            const handle = onHandle(event);
            if (handle === undefined || event.button !== 0 || !editable()) return;
            const row = rowOf(view, handle);
            if (row === undefined) return;
            stop?.();
            stop = press(view, row, event, answered);
          };
          // The press leaves the cursor and the focus where they are.
          const keep = (event: MouseEvent): void => {
            if (onHandle(event) !== undefined) event.preventDefault();
          };
          view.dom.addEventListener('pointerdown', down);
          view.dom.addEventListener('mousedown', keep);
          return {
            destroy: () => {
              stop?.();
              view.dom.removeEventListener('pointerdown', down);
              view.dom.removeEventListener('mousedown', keep);
            },
          };
        },
      }),
    ];
  },
});
