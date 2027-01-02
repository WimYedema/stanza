/**
 * The widths of the columns of a table (B-524, ADR 0221): drawn in the editor as the DOCX has them,
 * and set by dragging the border between two columns. A width is a share of the table, in percent.
 * The column of Stanza's own key, which is not shown, has no part in them.
 */
import { Extension } from '@tiptap/core';
import type { RecordType } from '@stanza/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, TextSelection, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { RECORD_TYPES_META } from './forms.js';
import { ownKeyColumnOf } from './own-keys.js';
import { type Plan, done, refuse } from './commands/plan.js';

/** On the page while the pointer is at a border that can be dragged, or drags it. */
export const AT_COLUMN_BORDER_CLASS = 'stanza-at-column-border';
/** The line over the border that is dragged, or can be. */
export const COLUMN_BORDER_CLASS = 'stanza-column-border';

/** The least a column can be given, in percent: written, and by dragging. */
const LEAST = 1;
const LEAST_DRAGGED = 4;
/** How near the pointer is to a border to take it, and how far it goes to drag it, in pixels. */
const NEAR = 4;
const DRAG_START = 3;

/** The columns of a table as they are shown, and their widths. */
export interface ColumnWidths {
  /** The text of the header of each column. */
  readonly headers: readonly string[];
  /** In percent, adding up to 100; undefined when the columns fit their text. */
  readonly widths?: readonly number[];
  /** The widths that the columns have on the page now, in whole percents. */
  readonly drawn: readonly number[];
}

/** Weights as percents with at most `decimals` decimals that add up to 100, each at least one step. */
function percents(weights: readonly number[], decimals: 0 | 1): readonly number[] {
  const steps = decimals === 0 ? 100 : 1000;
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const shares = weights.map((weight) =>
    total > 0 ? (weight / total) * steps : steps / weights.length,
  );
  const whole = shares.map((share) => Math.max(1, Math.floor(share + 1e-6)));
  let rest = steps - whole.reduce((sum, each) => sum + each, 0);
  // What rounding left goes to the columns that lost the most by it; what it took, to the widest.
  const byLoss = shares
    .map((share, index) => ({ index, loss: share - (whole[index] ?? 0) }))
    .sort((a, b) => b.loss - a.loss || a.index - b.index);
  for (let at = 0; rest > 0; at = (at + 1) % byLoss.length, rest -= 1) {
    const index = byLoss[at]?.index ?? 0;
    whole[index] = (whole[index] ?? 0) + 1;
  }
  for (; rest < 0; rest += 1) {
    const widest = whole.indexOf(Math.max(...whole));
    whole[widest] = (whole[widest] ?? 0) - 1;
  }
  return whole.map((each) => (each * 100) / steps);
}

const tenths = (value: number): number => Math.round(value * 10) / 10;

/** The most that a column can be given, so that the others that share the rest keep some width. */
export function mostFor(widths: readonly number[], column: number): number {
  const last = column === widths.length - 1;
  const fixed = last ? 0 : widths.slice(0, column).reduce((sum, width) => sum + width, 0);
  const sharing = last ? widths.length - 1 : widths.length - 1 - column;
  return tenths(100 - fixed - sharing * LEAST);
}

/**
 * The widths with a column at `value` percent. The columns after it share the rest in the ratio they
 * have, so that widths given from left to right stay; for the last column, those before it do.
 * Undefined when the value leaves no room for them.
 */
export function withWidth(
  widths: readonly number[],
  column: number,
  value: number,
): readonly number[] | undefined {
  if (widths.length < 2 || !(value >= LEAST) || value > mostFor(widths, column)) return undefined;
  const given = tenths(value);
  const last = column === widths.length - 1;
  const sharing = (at: number): boolean => (last ? at < column : at > column);
  const fixed = widths.filter((_width, at) => !sharing(at) && at !== column);
  const rest = 100 - given - fixed.reduce((sum, width) => sum + width, 0);
  const shared = widths.filter((_width, at) => sharing(at));
  const total = shared.reduce((sum, width) => sum + width, 0);
  // In their ratio; where that gives one less than the least, each gets the least and a part of what
  // is then left.
  const spare = rest - shared.length * LEAST;
  const over = total - shared.length * LEAST;
  const inRatio = shared.every((width) => (rest * width) / total >= LEAST);
  const part = (width: number): number =>
    inRatio
      ? (rest * width) / total
      : LEAST + spare * (over > 0 ? Math.max(0, width - LEAST) / over : 1 / shared.length);
  const next = widths.map((width, at) =>
    at === column ? given : sharing(at) ? tenths(part(width)) : width,
  );
  // Rounding goes to the widest of them.
  const off = 100 - next.reduce((sum, width) => sum + width, 0);
  const widest = next.reduce(
    (found, width, at) => (sharing(at) && (found < 0 || width > (next[found] ?? 0)) ? at : found),
    -1,
  );
  return next.map((width, at) => (at === widest ? tenths(width + off) : width));
}

/** The widths with the border after `column` at `left` percent of the table from its left edge. */
export function withBorder(
  widths: readonly number[],
  column: number,
  left: number,
): readonly number[] {
  const before = widths.slice(0, column).reduce((sum, width) => sum + width, 0);
  const both = (widths[column] ?? 0) + (widths[column + 1] ?? 0);
  const least = Math.min(LEAST_DRAGGED, both / 2);
  const width = Math.min(both - least, Math.max(least, Math.round(left - before)));
  return widths.map((each, at) =>
    at === column ? tenths(width) : at === column + 1 ? tenths(both - width) : each,
  );
}

const columnsOf = (table: EditorNode): number => table.firstChild?.childCount ?? 0;

/** The places of the columns that are shown, in the rows of a table node. */
function shownColumns(table: EditorNode, types: readonly RecordType[]): readonly number[] {
  const own = ownKeyColumnOf(table, types);
  return Array.from({ length: columnsOf(table) }, (_, at) => at).filter((at) => at !== own);
}

/** The widths a table node has, for the columns that are shown, or undefined without any. */
function widthsOf(table: EditorNode, shown: readonly number[]): readonly number[] | undefined {
  const value: unknown = table.attrs['widths'];
  if (!Array.isArray(value) || value.length !== columnsOf(table) || shown.length === 0) {
    return undefined;
  }
  const weights = shown.map((at) => Number(value[at]));
  return weights.every((weight) => weight > 0) ? percents(weights, 1) : undefined;
}

/** The cells of the first row of the table at `pos` as drawn, without the column not shown. */
function firstCells(view: EditorView, pos: number, shown: readonly number[]): HTMLElement[] {
  const dom = view.nodeDOM(pos);
  const cells = dom instanceof HTMLTableElement ? [...(dom.rows[0]?.cells ?? [])] : [];
  return shown.flatMap((at) => cells[at] ?? []);
}

/** The columns of the table at a position, or undefined when there is no table of two or more. */
export function columnWidthsAt(
  view: EditorView,
  pos: number,
  types: readonly RecordType[],
): ColumnWidths | undefined {
  const table = view.state.doc.nodeAt(pos);
  if (table?.type.name !== 'table') return undefined;
  const shown = shownColumns(table, types);
  if (shown.length < 2) return undefined;
  const widths = widthsOf(table, shown);
  const cells = firstCells(view, pos, shown);
  return {
    headers: shown.map((at) => table.firstChild?.child(at).textContent.trim() ?? ''),
    ...(widths !== undefined ? { widths } : {}),
    drawn: percents(
      shown.map((_, index) => cells[index]?.getBoundingClientRect().width ?? 0),
      0,
    ),
  };
}

/**
 * Sets the widths of the shown columns of the table at a position, in percent, or none, so that the
 * columns fit their text. A column that is not shown keeps its weight, which nothing draws.
 */
export function planColumnWidths(
  state: EditorState,
  pos: number,
  widths: readonly number[] | null,
  types: readonly RecordType[],
): Plan {
  const table = state.doc.nodeAt(pos);
  if (table?.type.name !== 'table') {
    return refuse('not-applicable', 'The table is not in the document.');
  }
  const before: unknown = table.attrs['widths'];
  const shown = shownColumns(table, types);
  if (
    widths !== null &&
    (widths.length !== shown.length ||
      !widths.every((width) => Number.isFinite(width) && width > 0))
  ) {
    return refuse('invalid-argument', 'Each column needs a width above 0.');
  }
  const value =
    widths === null
      ? null
      : Array.from({ length: columnsOf(table) }, (_, at): number => {
          const kept = Array.isArray(before) ? Number(before[at]) : 1;
          return widths[shown.indexOf(at)] ?? (kept > 0 ? kept : 1);
        });
  if (JSON.stringify(value) === JSON.stringify(before ?? null)) {
    return refuse('not-applicable', 'The columns have these widths already.');
  }
  return done(state.tr.setNodeAttribute(pos, 'widths', value));
}

/** The widths of a table while a border of it is dragged, which are not in the document yet. */
interface Dragged {
  readonly pos: number;
  readonly widths: readonly number[];
}

interface State {
  readonly dragged?: Dragged;
  readonly decorations: DecorationSet;
}

const KEY = new PluginKey<State>('column-widths');

/** The widths on the cells: of the first row, and of each label of a form, which has one too. */
function decorate(
  doc: EditorNode,
  types: readonly RecordType[],
  dragged: Dragged | undefined,
): DecorationSet {
  const found: Decoration[] = [];
  doc.descendants((table, pos) => {
    if (table.type.name !== 'table') return !table.isTextblock;
    const shown = shownColumns(table, types);
    const widths = dragged?.pos === pos ? dragged.widths : widthsOf(table, shown);
    if (widths === undefined) return true;
    const form = table.attrs['form'] != null;
    table.forEach((row, rowOffset, index) => {
      if (index > 0 && !form) return;
      row.forEach((cell, cellOffset, column) => {
        const width = widths[shown.indexOf(column)];
        if (width === undefined) return;
        const at = pos + 1 + rowOffset + 1 + cellOffset;
        // Above the width that a form gives its labels from its style (ADR 0182).
        const style = `box-sizing: border-box; width: ${String(width)}%${form ? ' !important' : ''}`;
        found.push(Decoration.node(at, at + cell.nodeSize, { style }));
      });
    });
    return true;
  });
  return DecorationSet.create(doc, found);
}

/** The border between two columns of a table, by the place of the left one among those shown. */
interface Border {
  readonly pos: number;
  readonly column: number;
}

/** Where a border is drawn: from side to side and from top to bottom, in the window. */
function lineOf(
  view: EditorView,
  { pos, column }: Border,
  types: readonly RecordType[],
): { readonly x: number; readonly top: number; readonly bottom: number } | undefined {
  const table = view.state.doc.nodeAt(pos);
  const dom = view.nodeDOM(pos);
  if (table === null || !(dom instanceof HTMLTableElement)) return undefined;
  const cell = firstCells(view, pos, shownColumns(table, types))[column];
  if (cell === undefined) return undefined;
  const { top, bottom } = dom.getBoundingClientRect();
  return { x: cell.getBoundingClientRect().right, top, bottom };
}

/** The border under the pointer, in a table of the document; the drawn table of a view has none. */
function borderAt(
  view: EditorView,
  event: MouseEvent,
  types: readonly RecordType[],
): Border | undefined {
  const { target } = event;
  if (!(target instanceof Element) || target.closest('button, input, select') !== null) {
    return undefined;
  }
  const dom = target.closest('table');
  if (dom === null || !view.dom.contains(dom)) return undefined;
  const pos = view.posAtDOM(dom, 0) - 1;
  const table = pos < 0 ? null : view.state.doc.nodeAt(pos);
  if (table?.type.name !== 'table' || view.nodeDOM(pos) !== dom) return undefined;
  const cells = firstCells(view, pos, shownColumns(table, types));
  const column = cells
    .slice(0, -1)
    .findIndex((cell) => Math.abs(event.clientX - cell.getBoundingClientRect().right) <= NEAR);
  return column < 0 ? undefined : { pos, column };
}

export interface ColumnWidthOptions {
  readonly editable: () => boolean;
  readonly recordTypes: () => readonly RecordType[];
}

/** The borders of the columns under the pointer: their line, and dragging them. */
class ColumnBorders {
  private line: HTMLElement | undefined;
  private stop: (() => void) | undefined;

  constructor(
    private readonly view: EditorView,
    private readonly options: ColumnWidthOptions,
  ) {
    // The line stands in the window, so it goes when the page moves under it.
    view.dom.ownerDocument.addEventListener('scroll', this.hide, true);
  }

  /** Shows the line at a border, or takes it away. */
  private show(border: Border | undefined): void {
    const { dom } = this.view;
    const at =
      border === undefined ? undefined : lineOf(this.view, border, this.options.recordTypes());
    dom.classList.toggle(AT_COLUMN_BORDER_CLASS, at !== undefined);
    if (at === undefined) {
      this.line?.remove();
      this.line = undefined;
      return;
    }
    if (this.line === undefined) {
      this.line = dom.ownerDocument.createElement('div');
      this.line.className = COLUMN_BORDER_CLASS;
      (dom.parentElement ?? dom.ownerDocument.body).append(this.line);
    }
    this.line.style.left = `${String(at.x - 1)}px`;
    this.line.style.top = `${String(at.top)}px`;
    this.line.style.height = `${String(at.bottom - at.top)}px`;
  }

  private readonly hide = (): void => {
    if (this.stop === undefined) this.show(undefined);
  };

  over(event: MouseEvent): void {
    if (this.stop !== undefined) return;
    const free = event.buttons === 0 && this.options.editable();
    this.show(free ? borderAt(this.view, event, this.options.recordTypes()) : undefined);
  }

  leave(): void {
    this.hide();
  }

  /** A press on a border until it is let go; false when the press is not on one. */
  press(event: MouseEvent): boolean {
    const { view } = this;
    if (event.button !== 0 || event.shiftKey || !this.options.editable()) return false;
    const border = borderAt(view, event, this.options.recordTypes());
    const columns =
      border === undefined
        ? undefined
        : columnWidthsAt(view, border.pos, this.options.recordTypes());
    const table = border === undefined ? null : view.state.doc.nodeAt(border.pos);
    if (border === undefined || columns === undefined || table === null) return false;
    const cells = firstCells(view, border.pos, shownColumns(table, this.options.recordTypes()));
    const left = cells[0]?.getBoundingClientRect().left ?? 0;
    const across = (cells.at(-1)?.getBoundingClientRect().right ?? 0) - left;
    if (across <= 0) return false;
    this.stop?.();
    const owner = view.dom.ownerDocument;
    const pressed = view.state.doc;
    const start = columns.widths ?? columns.drawn;
    let widths: readonly number[] | undefined;

    const draw = (next: readonly number[] | undefined): void => {
      widths = next;
      view.dispatch(
        view.state.tr
          .setMeta(KEY, next === undefined ? null : { pos: border.pos, widths: next })
          .setMeta('addToHistory', false),
      );
    };
    const stop = (): void => {
      this.stop = undefined;
      owner.removeEventListener('mousemove', move);
      owner.removeEventListener('mouseup', up);
      owner.removeEventListener('keydown', key, true);
    };
    const cancel = (): void => {
      stop();
      if (widths !== undefined) draw(undefined);
      this.show(undefined);
    };
    const move = (moved: MouseEvent): void => {
      // A change from outside while the button was down can have put another table there.
      if (view.state.doc !== pressed) {
        cancel();
        return;
      }
      if (widths === undefined && Math.abs(moved.clientX - event.clientX) < DRAG_START) return;
      const next = withBorder(start, border.column, ((moved.clientX - left) / across) * 100);
      if (JSON.stringify(next) !== JSON.stringify(widths)) draw(next);
      this.show(border);
    };
    const up = (released: MouseEvent): void => {
      const dragged = widths;
      cancel();
      if (view.state.doc !== pressed) return;
      if (dragged === undefined) {
        // A click that did not drag puts the cursor there, as anywhere else in the table.
        const at = view.posAtCoords({ left: released.clientX, top: released.clientY });
        if (at !== null) {
          const near = TextSelection.near(view.state.doc.resolve(at.pos));
          view.dispatch(view.state.tr.setSelection(near));
        }
        view.focus();
        return;
      }
      const plan = planColumnWidths(view.state, border.pos, dragged, this.options.recordTypes());
      if ('transactions' in plan) for (const tr of plan.transactions) view.dispatch(tr);
      view.focus();
    };
    const key = (pressedKey: KeyboardEvent): void => {
      if (pressedKey.key !== 'Escape') return;
      pressedKey.preventDefault();
      pressedKey.stopPropagation();
      cancel();
    };
    this.stop = cancel;
    owner.addEventListener('mousemove', move);
    owner.addEventListener('mouseup', up);
    owner.addEventListener('keydown', key, true);
    event.preventDefault();
    return true;
  }

  destroy(): void {
    this.view.dom.ownerDocument.removeEventListener('scroll', this.hide, true);
    this.stop?.();
    this.line?.remove();
  }
}

export const ColumnWidthsView = Extension.create<ColumnWidthOptions>({
  name: 'columnWidths',
  // Before the tables of the library, whose press in a cell starts a selection of cells.
  priority: 1050,
  addOptions: () => ({ editable: () => true, recordTypes: () => [] }),
  addProseMirrorPlugins() {
    const { options } = this;
    let borders: ColumnBorders | undefined;
    return [
      new Plugin<State>({
        key: KEY,
        state: {
          init: (_config, state) => ({
            decorations: decorate(state.doc, options.recordTypes(), undefined),
          }),
          apply: (tr, old, _before, state) => {
            const meta = tr.getMeta(KEY) as Dragged | null | undefined;
            if (meta === undefined && !tr.docChanged && tr.getMeta(RECORD_TYPES_META) !== true) {
              return old;
            }
            const dragged = meta ?? undefined;
            return {
              ...(dragged !== undefined ? { dragged } : {}),
              decorations: decorate(state.doc, options.recordTypes(), dragged),
            };
          },
        },
        props: {
          decorations: (state) => KEY.getState(state)?.decorations,
          handleDOMEvents: {
            mousemove: (_view, event) => {
              borders?.over(event);
              return false;
            },
            mouseleave: () => {
              borders?.leave();
              return false;
            },
            mousedown: (_view, event) => borders?.press(event) ?? false,
          },
        },
        view: (view) => {
          const made = new ColumnBorders(view, options);
          borders = made;
          return {
            destroy: () => {
              made.destroy();
            },
          };
        },
      }),
    ];
  },
});
