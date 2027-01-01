/**
 * Enter and buttons in a table (ADR 0166): Enter goes down a row and adds one at the end, Enter in
 * an empty row leaves the table, an empty row goes when the cursor leaves it, and "+ Row",
 * "+ Column" and "+ Caption" stand at the edges of the table while the cursor is in it. A selected
 * figure or view without a caption has "+ Caption" too (ADR 0170). They are drawn over the page and
 * take no space, so no text moves when they come or go (ADR 0199).
 */
import { Extension } from '@tiptap/core';
import type { RecordType, Stylesheet } from '@stanza/core';
import type { Node as EditorNode, ResolvedPos } from '@tiptap/pm/model';
import {
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import { addColumnAfter, TableMap } from '@tiptap/pm/tables';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { captionIndex } from './captions.js';
import { isSpaceToFillNode } from './column-fill.js';
import { planInsertCaption, selectedFigure } from './commands/figures.js';
import { selectedView } from './commands/blocks.js';
import { isRefusal } from './commands/plan.js';
import { planTable } from './commands/tables.js';
import { rowKindOf } from './marked-rows.js';
import { numberSuggestionsAt } from './number-suggestions.js';
import { ownKeyColumnOf } from './own-keys.js';
import { captionSide } from './schema.js';
import { VIEW_LOCK_CLASS } from './stanza-block-view.js';

/** The buttons at the edges of a table, a figure or a view, over the page (ADR 0199). */
export const TABLE_OFFER_CLASS = 'stanza-table-offer';

/** The size of the round + of a row and a column, and its distance from the table, in px. */
export const OFFER_SIZE = 16;
const OFFER_GAP = 6;

/** Where a data table's + Column adds a property, which the host writes (ADR 0160). */
export interface TableColumnRequest {
  /** The ID of the table. */
  readonly table: string;
  /** The place of the new column, from 0: after the last one. */
  readonly column: number;
}

export interface TableEnterOptions {
  readonly stylesheet: () => Stylesheet;
  readonly recordTypes: () => readonly RecordType[];
  /** Whether the content is being replaced from outside, when no empty row is taken away. */
  readonly replacing: () => boolean;
  /**
   * Adds a column to a table of data, as a property of its type (ADR 0160); true when the host
   * takes it. A table without a type gets its column in the editor.
   */
  readonly addColumn?: (request: TableColumnRequest) => boolean;
}

/** The table, row and cell that hold a position, the innermost table where tables nest. */
interface CellAt {
  readonly table: EditorNode;
  /** The position of the table node. */
  readonly tablePos: number;
  readonly tableDepth: number;
  /** The row of the cell, from 0, and its column, from 0, in the table's map. */
  readonly row: number;
  readonly column: number;
  readonly cell: EditorNode;
  readonly cellPos: number;
  readonly cellDepth: number;
}

const isCellNode = (node: EditorNode): boolean => {
  const role: unknown = node.type.spec.tableRole;
  return role === 'cell' || role === 'header_cell';
};

function cellAt($pos: ResolvedPos): CellAt | undefined {
  for (let depth = $pos.depth; depth > 1; depth -= 1) {
    const cell = $pos.node(depth);
    if (!isCellNode(cell)) continue;
    const tableDepth = depth - 2;
    const table = $pos.node(tableDepth);
    if (table.type.name !== 'table') return undefined;
    const tablePos = $pos.before(tableDepth);
    const tableStart = $pos.start(tableDepth);
    const cellPos = $pos.before(depth);
    const rect = TableMap.get(table).findCell(cellPos - tableStart);
    return {
      table,
      tablePos,
      tableDepth,
      row: rect.top,
      column: rect.left,
      cell,
      cellPos,
      cellDepth: depth,
    };
  }
  return undefined;
}

const firstRowIsHeader = (table: EditorNode): boolean =>
  table.firstChild?.firstChild?.type.name === 'tableHeader';

/** Whether a cell holds nothing the author wrote: no text but spaces, and no picture or other leaf. */
export function cellIsEmpty(cell: EditorNode): boolean {
  let empty = true;
  cell.descendants((node) => {
    if (!empty) return false;
    if (node.isText) {
      if ((node.text ?? '').trim() !== '') empty = false;
    } else if (node.isLeaf) empty = false;
    return true;
  });
  return empty;
}

/** The record type of a table of data, if the project has it. */
const typeOf = (table: EditorNode, types: readonly RecordType[]): RecordType | undefined => {
  const name: unknown = table.attrs['recordType'];
  return typeof name === 'string' ? types.find((each) => each.name === name) : undefined;
};

/** The field of a column of a table of data, by the text of its header. */
function fieldOf(table: EditorNode, column: number, type: RecordType) {
  const header = table.firstChild;
  if (header === null || column >= header.childCount) return undefined;
  const text = header.child(column).textContent.trim();
  return type.fields.find((field) => field.label === text || field.name === text);
}

/**
 * The columns whose text Stanza writes and the author does not: the key of a table of data, its
 * own (ADR 0145) or one written from a sequence (B-393). They do not make a row written in.
 */
function keyColumns(table: EditorNode, types: readonly RecordType[]): ReadonlySet<number> {
  const found = new Set<number>();
  const own = ownKeyColumnOf(table, types);
  if (own !== undefined) found.add(own);
  const type = typeOf(table, types);
  if (type?.key !== undefined) {
    const header = table.firstChild;
    const key = type.fields.find((field) => field.name === type.key);
    header?.forEach((cell, _offset, index) => {
      const text = cell.textContent.trim();
      if (key !== undefined && (text === key.label || text === key.name)) found.add(index);
    });
  }
  return found;
}

/**
 * Whether the row at `index` holds no text the author wrote (ADR 0166). A row with space to fill in
 * by hand is not empty (ADR 0172).
 */
export function rowIsEmpty(
  table: EditorNode,
  index: number,
  types: readonly RecordType[],
): boolean {
  if (index < 0 || index >= table.childCount) return false;
  const keys = keyColumns(table, types);
  let empty = true;
  table.child(index).forEach((cell, _offset, column) => {
    // Space to fill in by hand is meant to be empty, so a row of it is kept (ADR 0172).
    if (isSpaceToFillNode(table, cell, column)) empty = false;
    else if (!keys.has(column) && !cellIsEmpty(cell)) empty = false;
  });
  return empty;
}

/**
 * Whether a cell holds text alone, so that Enter goes down at once: a column of a table of data
 * whose property is not rich text. The cells of a table without a type are rich text (ADR 0048).
 */
export function holdsTextAlone(
  table: EditorNode,
  column: number,
  types: readonly RecordType[],
): boolean {
  const type = typeOf(table, types);
  if (type === undefined) return false;
  const field = fieldOf(table, column, type);
  if (field === undefined) return false;
  const kind = field.type.kind === 'list' ? field.type.of.kind : field.type.kind;
  return kind !== 'rich-text';
}

/** The rows of a table besides its header. */
const bodyRows = (table: EditorNode): number =>
  table.childCount - (firstRowIsHeader(table) ? 1 : 0);

/** Whether an empty row at `index` may be taken away: not the header, the footer, the only body row or a
 * form's. */
function removable(table: EditorNode, index: number): boolean {
  if (table.attrs['form'] != null) return false;
  if (index === 0 && firstRowIsHeader(table)) return false;
  // Without it, the row above would be the footer (ADR 0184).
  if (rowKindOf(table, index) === 'footer') return false;
  return bodyRows(table) > 1;
}

/** The position of the row at `index` of the table at `tablePos`. */
function rowPos(table: EditorNode, tablePos: number, index: number): number {
  let pos = tablePos + 1;
  for (let at = 0; at < index; at += 1) pos += table.child(at).nodeSize;
  return pos;
}

/** Puts the cursor at the end of the text of the cell at (`row`, `column`) of a table. */
function toCell(tr: Transaction, tablePos: number, row: number, column: number): boolean {
  const table = tr.doc.nodeAt(tablePos);
  if (table === null) return false;
  const map = TableMap.get(table);
  if (row >= map.height || column >= map.width) return false;
  const cellPos = tablePos + 1 + map.positionAt(row, column, table);
  const cell = tr.doc.nodeAt(cellPos);
  if (cell === null) return false;
  tr.setSelection(TextSelection.near(tr.doc.resolve(cellPos + cell.nodeSize - 1), -1));
  return true;
}

/**
 * Leaves the table at `tablePos`: to the caption when it is drawn below the table, else to the
 * paragraph after it, made when the next block is not one (ADR 0166).
 */
function leaveTable(tr: Transaction, tablePos: number): void {
  const table = tr.doc.nodeAt(tablePos);
  if (table === null) return;
  const after = tablePos + table.nodeSize;
  const $after = tr.doc.resolve(after);
  const next = $after.nodeAfter;
  if (next !== null && captionSide(next) === 'below') {
    tr.setSelection(TextSelection.create(tr.doc, after + next.nodeSize - 1));
    return;
  }
  if (next?.type.name === 'paragraph') {
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
    return;
  }
  const paragraph = tr.doc.type.schema.nodes['paragraph'];
  if (paragraph === undefined) return;
  tr.insert(after, paragraph.create());
  tr.setSelection(TextSelection.create(tr.doc, after + 1));
}

/**
 * Enter in a table (ADR 0166). In an empty row it removes the row, where it may go, and leaves the
 * table. In a cell of text alone it goes down at once; in a cell of rich text, from an empty
 * paragraph, which it removes when the cell has more. Going down goes to the same column in the
 * next row, and from the last row adds a row as + Row does; a form adds none and is left.
 * Anywhere else in a cell, Enter is not taken, and splits the paragraph.
 */
export function enterInTable(
  state: EditorState,
  dispatch: (tr: Transaction) => void,
  types: readonly RecordType[],
): boolean {
  const { selection } = state;
  if (!selection.empty) return false;
  const { $from } = selection;
  const at = cellAt($from);
  // A list or a quote in a cell keeps its own Enter.
  if (at === undefined || $from.depth !== at.cellDepth + 1) return false;
  const { table, tablePos, row, column } = at;
  const form = table.attrs['form'] != null;
  const header = row === 0 && firstRowIsHeader(table);
  const tr = state.tr;

  if (!header && !form && rowIsEmpty(table, row, types)) {
    if (removable(table, row)) {
      const from = rowPos(table, tablePos, row);
      tr.delete(from, from + table.child(row).nodeSize);
    }
    leaveTable(tr, tablePos);
    dispatch(tr.scrollIntoView());
    return true;
  }

  const paragraph = $from.parent;
  if (!holdsTextAlone(table, column, types)) {
    if (paragraph.content.size > 0) return false;
    if (at.cell.childCount > 1) {
      tr.delete($from.before(), $from.after());
      // The end of the last cell is followed by the next block, where the cursor would go (B-477).
      toCell(tr, tablePos, row, column);
    }
  }

  const map = TableMap.get(table);
  if (row + 1 < map.height) {
    toCell(tr, tablePos, row + 1, column);
    dispatch(tr.scrollIntoView());
    return true;
  }
  if (form) {
    leaveTable(tr, tablePos);
    dispatch(tr.scrollIntoView());
    return true;
  }
  // The last row: a row at the end, with its next key and the cursor where it is filled in, in
  // the one transaction, so that one Undo takes it back.
  const plan = planTable(state.apply(tr), {
    type: 'add-row',
    where: 'after',
    recordTypes: types,
  });
  if (isRefusal(plan)) return true;
  for (const each of plan.transactions) {
    for (const step of each.steps) tr.step(step);
    tr.setSelection(Selection.fromJSON(tr.doc, each.selection.toJSON()));
  }
  dispatch(tr.scrollIntoView());
  return true;
}

/**
 * Enter in an empty caption of a table removes it (ADR 0166): from a caption above, the cursor
 * goes to the first cell; from one below, to the paragraph after the table.
 */
export function enterInEmptyCaption(
  state: EditorState,
  dispatch: (tr: Transaction) => void,
): boolean {
  const { selection, doc } = state;
  const { $from } = selection;
  if (!selection.empty || $from.depth !== 1) return false;
  const caption = $from.parent;
  const side = captionSide(caption);
  if (side === undefined || caption.content.size > 0) return false;
  const index = $from.index(0);
  const owner = side === 'above' ? index + 1 : index - 1;
  if (owner < 0 || owner >= doc.childCount || doc.child(owner).type.name !== 'table') return false;
  if (captionIndex(doc, owner) !== index) return false;
  const from = $from.before(1);
  const tr = state.tr.delete(from, from + caption.nodeSize);
  if (side === 'above') {
    tr.setSelection(TextSelection.near(tr.doc.resolve(from + 1)));
  } else {
    const tableNode = doc.child(owner);
    leaveTable(tr, from - tableNode.nodeSize);
  }
  dispatch(tr.scrollIntoView());
  return true;
}

/**
 * The transaction that takes away the empty row the cursor has left (ADR 0166), or none. Not the
 * header row, the only body row, or the rows of a form; the content replaced from outside takes
 * none away.
 */
export function emptyRowLeft(
  transactions: readonly Transaction[],
  before: EditorState,
  after: EditorState,
  types: readonly RecordType[],
): Transaction | undefined {
  if (!transactions.some((tr) => tr.selectionSet || tr.docChanged)) return undefined;
  const was = cellAt(before.selection.$head);
  if (was === undefined || !before.selection.empty) return undefined;
  const fromRow = rowPos(was.table, was.tablePos, was.row);
  let mapped = fromRow;
  for (const tr of transactions) {
    const result = tr.mapping.mapResult(mapped, 1);
    if (result.deleted) return undefined;
    mapped = result.pos;
  }
  const rowNode = after.doc.nodeAt(mapped);
  if (rowNode === null || rowNode.type.name !== 'tableRow') return undefined;
  const { head } = after.selection;
  if (head > mapped && head < mapped + rowNode.nodeSize) return undefined;
  const $row = after.doc.resolve(mapped);
  const table = $row.parent;
  const index = $row.index();
  if (table.type.name !== 'table' || !removable(table, index)) return undefined;
  if (!rowIsEmpty(table, index, types)) return undefined;
  return after.tr.delete(mapped, mapped + rowNode.nodeSize);
}

/** The table that holds the cursor, for the buttons at its edges. */
function tableAtCursor(state: EditorState): CellAt | undefined {
  return cellAt(state.selection.$head);
}

/** Runs a planned command with the cursor first put in a cell of the table at `tablePos`. */
function inCell(view: EditorView, tablePos: number, row: number, column: number): boolean {
  const tr = view.state.tr;
  if (!toCell(tr, tablePos, row, column)) return false;
  view.dispatch(tr);
  return true;
}

function addRowAtEnd(view: EditorView, tablePos: number, types: readonly RecordType[]): void {
  const table = view.state.doc.nodeAt(tablePos);
  if (table === null) return;
  const map = TableMap.get(table);
  if (!inCell(view, tablePos, map.height - 1, 0)) return;
  const plan = planTable(view.state, { type: 'add-row', where: 'after', recordTypes: types });
  if (!isRefusal(plan)) for (const tr of plan.transactions) view.dispatch(tr.scrollIntoView());
  view.focus();
}

function addColumnAtEnd(view: EditorView, tablePos: number, options: TableEnterOptions): void {
  const table = view.state.doc.nodeAt(tablePos);
  if (table === null) return;
  const map = TableMap.get(table);
  const id: unknown = table.attrs['id'];
  if (
    typeOf(table, options.recordTypes()) !== undefined &&
    typeof id === 'string' &&
    options.addColumn?.({ table: id, column: map.width }) === true
  ) {
    return;
  }
  if (!inCell(view, tablePos, 0, map.width - 1)) return;
  addColumnAfter(view.state, (tr) => {
    view.dispatch(tr);
  });
  // The cursor goes to the header of the new column, to name it.
  const tr = view.state.tr;
  if (toCell(tr, tablePos, 0, map.width)) view.dispatch(tr.scrollIntoView());
  view.focus();
}

function addCaption(view: EditorView, tablePos: number, stylesheet: Stylesheet): void {
  if (!inCell(view, tablePos, 0, 0)) return;
  const plan = planInsertCaption(view.state, stylesheet);
  if (!isRefusal(plan)) for (const tr of plan.transactions) view.dispatch(tr.scrollIntoView());
  view.focus();
}

function offerButton(
  owner: Document,
  view: EditorView,
  place: 'row' | 'column' | 'caption',
  title: string,
  click: () => void,
): HTMLButtonElement {
  const button = owner.createElement('button');
  button.type = 'button';
  // The place of a + says what it adds, and its title says it in words (ADR 0199).
  button.textContent = place === 'caption' ? '+ Caption' : '+';
  button.dataset['place'] = place;
  button.title = title;
  button.setAttribute('aria-label', title);
  button.disabled = !view.editable;
  button.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });
  button.addEventListener('click', click);
  return button;
}

/**
 * The buttons of the table at the cursor (ADR 0166): + Row, + Column and + Caption, the last only
 * for a table at the top level that has no caption. A form has only + Caption.
 */
function offer(state: EditorState, options: TableEnterOptions): DecorationSet {
  const at = tableAtCursor(state);
  if (at === undefined) return captionOffer(state, options);
  const { table, tablePos, tableDepth } = at;
  const form = table.attrs['form'] != null;
  const types = options.recordTypes();
  const type = typeOf(table, types);
  const captionable =
    tableDepth === 1 && captionIndex(state.doc, state.doc.resolve(tablePos).index(0)) === undefined;
  if (form && !captionable) return DecorationSet.empty;
  const end = tablePos + table.nodeSize;
  const widget = Decoration.widget(
    end,
    (view) => {
      const owner = view.dom.ownerDocument;
      const bar = owner.createElement('div');
      bar.className = TABLE_OFFER_CLASS;
      bar.contentEditable = 'false';
      bar.setAttribute('aria-label', 'Add to the table');
      if (!form) {
        bar.append(
          offerButton(owner, view, 'row', 'Add a row at the end', () => {
            addRowAtEnd(view, tablePos, options.recordTypes());
          }),
          offerButton(
            owner,
            view,
            'column',
            type === undefined
              ? 'Add a column at the end'
              : `Add a column, and its property to ${type.label}`,
            () => {
              addColumnAtEnd(view, tablePos, options);
            },
          ),
        );
      }
      if (captionable) {
        bar.append(
          offerButton(owner, view, 'caption', 'Add a caption', () => {
            addCaption(view, tablePos, options.stylesheet());
          }),
        );
      }
      return bar;
    },
    {
      key: `table-offer-${String(tablePos)}-${form ? 'f' : ''}${captionable ? 'c' : ''}-${type?.name ?? ''}`,
      side: -1,
      ignoreSelection: true,
      stopEvent: () => true,
    },
  );
  return DecorationSet.create(state.doc, [widget]);
}

/**
 * "+ Caption" of a selected figure or view that has none (ADR 0170), as of a table, so that
 * the three captioned kinds add a caption in one way.
 */
function captionOffer(state: EditorState, options: TableEnterOptions): DecorationSet {
  const target = selectedFigure(state) ?? selectedView(state);
  if (target === undefined) return DecorationSet.empty;
  const $at = state.doc.resolve(target.pos);
  if ($at.depth !== 0 || captionIndex(state.doc, $at.index(0)) !== undefined) {
    return DecorationSet.empty;
  }
  const widget = Decoration.widget(
    target.pos + target.node.nodeSize,
    (view) => {
      const owner = view.dom.ownerDocument;
      const bar = owner.createElement('div');
      bar.className = TABLE_OFFER_CLASS;
      bar.contentEditable = 'false';
      bar.setAttribute('aria-label', 'Add to the block');
      bar.append(
        offerButton(owner, view, 'caption', 'Add a caption', () => {
          const plan = planInsertCaption(view.state, options.stylesheet());
          if (!isRefusal(plan))
            for (const tr of plan.transactions) view.dispatch(tr.scrollIntoView());
          view.focus();
        }),
      );
      return bar;
    },
    {
      key: `caption-offer-${String(target.pos)}`,
      side: -1,
      ignoreSelection: true,
      stopEvent: () => true,
    },
  );
  return DecorationSet.create(state.doc, [widget]);
}

/** Where an element stands in the box that `parent` positions, in its own px, whatever the zoom. */
export function placeIn(
  element: HTMLElement,
  parent: Element | null,
): { left: number; top: number } {
  let left = 0;
  let top = 0;
  for (
    let at: Element | null = element;
    at instanceof HTMLElement && at !== parent;
    at = at.offsetParent
  ) {
    left += at.offsetLeft;
    top += at.offsetTop;
  }
  return { left, top };
}

/** The element at whose edges the buttons stand: the table, the drawn view, or the figure. */
function offerOwner(state: EditorState): number | undefined {
  return tableAtCursor(state)?.tablePos ?? (selectedFigure(state) ?? selectedView(state))?.pos;
}

/**
 * Puts the buttons at the edges of their block (ADR 0199): + Row in the left margin on the bottom
 * edge, + Column outside the right edge beside the first row, and + Caption above the top right
 * corner, or to the left of the button that locks or unlocks a view.
 */
function placeOffer(view: EditorView, block: HTMLElement): void {
  const bar = view.dom.querySelector<HTMLElement>(`.${TABLE_OFFER_CLASS}`);
  if (bar === null) return;
  const parent = bar.offsetParent;
  const { left, top } = placeIn(block, parent);
  const right = left + block.offsetWidth;
  const at = (place: string, x: number, y: number): void => {
    const button = bar.querySelector<HTMLElement>(`[data-place="${place}"]`);
    if (button === null) return;
    button.style.left = `${String(Math.round(x))}px`;
    button.style.top = `${String(Math.round(y))}px`;
  };
  // Clear of the handle of the last row (ADR 0185) and of its key (ADR 0145), which stand higher.
  at('row', left - 10 - OFFER_SIZE, top + block.offsetHeight - 6);
  const first = block.querySelector('tr')?.offsetHeight ?? OFFER_SIZE;
  at('column', right + OFFER_GAP, top + (first - OFFER_SIZE) / 2);
  const caption = bar.querySelector<HTMLElement>('[data-place="caption"]');
  if (caption === null) return;
  const lock = block.querySelector<HTMLElement>(`.${VIEW_LOCK_CLASS}`);
  if (lock === null) {
    at('caption', right - caption.offsetWidth, top - caption.offsetHeight - 2);
    return;
  }
  const beside = placeIn(lock, parent);
  at(
    'caption',
    beside.left - OFFER_GAP - caption.offsetWidth,
    beside.top + (lock.offsetHeight - caption.offsetHeight) / 2,
  );
}

/** Keeps buttons at their block as it changes size, or as what is above it does. */
export class OfferPlaces {
  private readonly sizes: ResizeObserver | undefined;
  private block: HTMLElement | undefined;

  constructor(
    private readonly view: EditorView,
    /** The position of the block that the buttons stand at, if there is one. */
    private readonly owner: (state: EditorState) => number | undefined,
    private readonly put: (view: EditorView, block: HTMLElement) => void,
  ) {
    if (typeof ResizeObserver !== 'undefined') {
      this.sizes = new ResizeObserver(() => {
        this.place();
      });
    }
    this.update();
  }

  update(): void {
    const pos = this.owner(this.view.state);
    const dom = pos === undefined ? undefined : this.view.nodeDOM(pos);
    const block = dom instanceof HTMLElement ? dom : undefined;
    if (block !== this.block) {
      this.sizes?.disconnect();
      this.block = block;
      if (block !== undefined) {
        this.sizes?.observe(block);
        this.sizes?.observe(this.view.dom);
      }
    }
    this.place();
  }

  private place(): void {
    if (this.block !== undefined) this.put(this.view, this.block);
  }

  destroy(): void {
    this.sizes?.disconnect();
  }
}

const KEY = new PluginKey<DecorationSet>('table-enter');

export const TableEnter = Extension.create<TableEnterOptions>({
  name: 'tableEnter',
  // Before Stanza's keys, under which Enter in an empty cell does nothing (ADR 0117).
  priority: 1050,
  addOptions: () => ({
    stylesheet: () => {
      throw new Error('TableEnter needs a stylesheet.');
    },
    recordTypes: () => [],
    replacing: () => false,
  }),
  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        if (!editor.isEditable) return false;
        const state = editor.state;
        // A highlighted "Figure 2" or "Table 1" takes the Enter (item 220).
        if (numberSuggestionsAt(state, this.options.stylesheet())?.highlighted !== undefined) {
          return false;
        }
        const dispatch = (tr: Transaction): void => {
          editor.view.dispatch(tr);
        };
        return (
          enterInEmptyCaption(state, dispatch) ||
          enterInTable(state, dispatch, this.options.recordTypes())
        );
      },
    };
  },
  addProseMirrorPlugins() {
    const options = this.options;
    const editor = this.editor;
    return [
      new Plugin<DecorationSet>({
        key: KEY,
        state: {
          init: (_config, state) => offer(state, options),
          apply: (tr, old, _before, state) =>
            tr.docChanged || tr.selectionSet || tr.getMeta(KEY) !== undefined
              ? offer(state, options)
              : old,
        },
        props: { decorations: (state) => KEY.getState(state) },
        view: (view) => new OfferPlaces(view, offerOwner, placeOffer),
        appendTransaction: (transactions, before, after) =>
          options.replacing() || !editor.isEditable
            ? undefined
            : emptyRowLeft(transactions, before, after, options.recordTypes()),
      }),
    ];
  },
});
