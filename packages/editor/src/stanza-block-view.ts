import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorView, NodeView } from '@tiptap/pm/view';
import {
  BODY_STYLE,
  RESERVED_TABLE_STYLE,
  TABLE_OF_FIGURES_STYLE,
  TOC_STANZA_KIND,
  VIEW_STANZA_KIND,
  isStyleName,
  resolveTableStyle,
  type RecordSource,
  captionStyle,
  type CaptionKind,
  collectTocEntries,
  numberHeadings,
  readTocOptions,
  tocStyleName,
  type Block,
  type ColumnAlign,
  type HeadingLevel,
  type Stylesheet,
  RECORD_HEADING_STYLE,
  labelColumn,
} from '@stanza/core';
import { isRecordHeading, type EditorRecords } from './records-source.js';
import {
  GROUP_CELL_CLASS,
  GROUP_ROW_CLASS,
  paragraphClass,
  tableClass,
  cellClass,
  labelWidthCss,
} from '@stanza/css';
import { styleOf } from './block-styles.js';
import { captionText, editorNumbers, numberedCaptions } from './captions.js';
import { alignClasses } from './column-align.js';
import { DRAWN_CLASS } from './drawn.js';
import { drawGlossary, type EditorTerm } from './glossary.js';
import { STANZA_BLOCK_CLASS } from './schema.js';

/**
 * How a stanza block looks in the editor: drawn content (ADR 0115), in the wash, without a label;
 * where it comes from is its title and its accessible name, and the inspector says it too. A
 * table of contents shows its entries as they would be written, from the headings of the document
 * and the numbers of the stylesheet, without page numbers (Word adds them, ADR 0018). This is a
 * view of the document and is never stored in it, and the blocks themselves are kept as they are.
 */

export const STANZA_BLOCK_EMPTY_CLASS = 'stanza-block-empty';
/** A row of a drawn view that opens its record's source with Ctrl or Cmd and a click. */
export const VIEW_RECORD_CLASS = 'stanza-view-record';
export const VIEW_PROBLEM_CLASS = 'stanza-view-problem';
/** The button that writes what a view shows by hand; off while the document cannot be edited. */
export const VIEW_SAVE_CLASS = 'stanza-view-save';

/** A row of the table a view draws: its cells, each as the lines of its text, and its record. */
export interface DrawnViewRow {
  readonly cells: readonly (readonly string[])[];
  /** The cell style of each cell whose value has one (ADR 0181), by its place in the row. */
  readonly styles?: readonly (string | undefined)[];
  /** Where its record is, in a grid. */
  readonly source?: RecordSource;
}

/** The groups of a drawn view (ADR 0184), in the order of its rows. */
export interface DrawnViewGroups {
  /** The label of the field, the header of the first column of merged cells. */
  readonly label: string;
  readonly as: 'rows' | 'cells';
  readonly groups: readonly {
    /** The lines of the merged cell. */
    readonly cell: readonly string[];
    readonly style?: string;
    /** The text of the row above the group. */
    readonly heading: string;
    readonly rows: number;
  }[];
}

/**
 * The table a view draws (ADR 0111), as the host of the editor reads, checks and draws it from the
 * project's data: the editor only shows it.
 */
export interface DrawnView {
  /** What the label says: the set it shows, as the view names it. */
  readonly data?: string;
  readonly layout: 'grid' | 'key-value';
  /** The labels of a grid's header row; a key-value table has its labels in its first column. */
  readonly header: readonly string[];
  /** The alignment of each column of a grid, when some have one. */
  readonly align?: readonly ColumnAlign[];
  readonly rows: readonly DrawnViewRow[];
  /** The groups of a grid that has them; its header and rows leave out the field. */
  readonly group?: DrawnViewGroups;
  /** Where the one record of a key-value view is. */
  readonly source?: RecordSource;
  /** What is wrong with the view or its data, said under the table. */
  readonly problems: readonly string[];
}

/** Reads, checks and draws the view with this YAML; the host of the editor gives it. */
export type ViewDrawer = (text: string) => DrawnView;

/** What a view shows, for the controls that sort and filter it by hand (ADR 0195). */
export interface ViewByHand {
  /** The table as drawn, whose header cells take the controls. */
  readonly table: HTMLTableElement;
  /** The YAML of the view in the document. */
  readonly saved: string;
  /** The YAML it is drawn from now: another one when it is sorted or filtered by hand. */
  readonly shown: string;
  /** Draws the view from other YAML, on the page only; `saved` gives the document's back. */
  readonly show: (text: string) => void;
  /** Writes what is shown into the document, as one step that can be undone. */
  readonly save: () => void;
  /** Whether the document can be edited now, so that it can be saved. */
  readonly editable: boolean;
}

/**
 * Puts the controls in the header cells of a grid, and gives the line to show under it, if any;
 * the host of the editor gives it, since it reads the YAML and knows the fields.
 */
export type ViewControls = (view: ViewByHand) => HTMLElement | undefined;

const HEADING_LEVELS: readonly number[] = [1, 2, 3, 4, 5, 6];

/** The blocks of the document as far as the entries need them: the headings, in their places. */
function headingBlocks(
  doc: EditorNode,
  stylesheet: Stylesheet,
  records: EditorRecords | undefined,
): Block[] {
  const blocks: Block[] = [];
  // A reference with computed text in a heading shows its number, as in the DOCX (ADR 0102).
  const numbers = editorNumbers(doc, stylesheet, records);
  doc.forEach((node, pos) => {
    const level: unknown = node.attrs['level'];
    if (
      node.type.name !== 'heading' ||
      typeof level !== 'number' ||
      !HEADING_LEVELS.includes(level)
    ) {
      blocks.push({ type: 'paragraph', content: [] });
      return;
    }
    const style =
      styleOf(node) ??
      (isRecordHeading(doc, pos, node, records) ? RECORD_HEADING_STYLE : undefined);
    blocks.push({
      type: 'heading',
      level: level as HeadingLevel,
      ...(style !== undefined ? { style } : {}),
      content: [{ type: 'text', text: captionText(node, numbers), marks: [] }],
    });
  });
  return blocks;
}

function drawToc(
  root: HTMLElement,
  node: EditorNode,
  doc: EditorNode,
  stylesheet: Stylesheet,
  views: ViewOptions,
): void {
  const { depth, of, terms } = readTocOptions(String(node.attrs['text'])).options;
  if (terms === true) {
    drawGlossary(root, node, doc, stylesheet, views.terms(), STANZA_BLOCK_EMPTY_CLASS);
    return;
  }
  if (of !== undefined) {
    drawCaptionList(root, of, doc, stylesheet, views.records());
    return;
  }
  const blocks = headingBlocks(doc, stylesheet, views.records());
  const { labels } = numberHeadings({ meta: { fields: {} }, blocks }, stylesheet);
  const entries = collectTocEntries(blocks, labels, depth);
  const owner = root.ownerDocument;
  root.replaceChildren();

  if (entries.length === 0) {
    const empty = owner.createElement('div');
    empty.className = STANZA_BLOCK_EMPTY_CLASS;
    empty.textContent = 'No headings yet.';
    root.append(empty);
    return;
  }
  for (const entry of entries) {
    const line = owner.createElement('p');
    line.className = paragraphClass(tocStyleName(entry.level));
    line.textContent = entry.text;
    root.append(line);
  }
}

/**
 * A list of figures or tables (ADR 0103): the captions of the kind as they are drawn, in order,
 * without page numbers, from the document as it is in the editor.
 */
function drawCaptionList(
  root: HTMLElement,
  kind: CaptionKind,
  doc: EditorNode,
  stylesheet: Stylesheet,
  records: EditorRecords | undefined,
): void {
  const owner = root.ownerDocument;
  root.replaceChildren();
  const { label: word, separator } = captionStyle(stylesheet, kind);
  let count = 0;
  const numbers = editorNumbers(doc, stylesheet, records);
  for (const [index, owned] of numberedCaptions(doc)) {
    if (owned.kind !== kind) continue;
    count += 1;
    const line = owner.createElement('p');
    line.className = paragraphClass(TABLE_OF_FIGURES_STYLE);
    line.textContent = `${`${word} ${String(count)}`.trim()}${separator}${captionText(doc.child(index), numbers)}`;
    root.append(line);
  }
  if (count === 0) {
    const empty = owner.createElement('div');
    empty.className = STANZA_BLOCK_EMPTY_CLASS;
    empty.textContent = `No ${kind === 'figure' ? 'figures' : 'tables'} with a caption yet.`;
    root.append(empty);
  }
}

/** Opens the source of a record on Ctrl or Cmd and a click, as a link in the editor does. */
function linkTo(
  element: HTMLElement,
  source: RecordSource | undefined,
  open: ((source: RecordSource) => void) | undefined,
): void {
  if (source === undefined || open === undefined) return;
  element.classList.add(VIEW_RECORD_CLASS);
  element.title = `Ctrl+click to open it in ${source.path}`;
  element.addEventListener('mousedown', (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    event.stopPropagation();
    open(source);
  });
}

/**
 * A view (ADR 0111): the table it draws, read-only, with the table style of the block, and a note
 * when no record matches or something is wrong. A row of a grid, or the table of a key-value view,
 * opens the source of its record. A grid that is not empty of columns takes the controls to sort and
 * filter it by hand (ADR 0195).
 */
function drawView(
  root: HTMLElement,
  node: EditorNode,
  stylesheet: Stylesheet,
  drawer: ViewDrawer | undefined,
  open: ((source: RecordSource) => void) | undefined,
  hand: HandOfView,
): void {
  const owner = root.ownerDocument;
  const text = hand.shown(node);
  const drawn = drawer?.(text);
  root.replaceChildren();
  if (drawn === undefined) {
    const waiting = owner.createElement('div');
    waiting.className = STANZA_BLOCK_EMPTY_CLASS;
    waiting.textContent = 'The data of the project is not read yet.';
    root.append(waiting);
    return;
  }
  const declared: unknown = node.attrs['style'];
  const style =
    typeof declared === 'string' && isStyleName(declared) ? declared : RESERVED_TABLE_STYLE;
  const cellStyle = resolveTableStyle(stylesheet, style)?.cellStyle ?? BODY_STYLE;
  const table = owner.createElement('table');
  // The first column of merged cells is not among those of the view.
  const beside = drawn.group?.as === 'cells' ? (['default'] as const) : [];
  const aligned = alignClasses([...beside, ...(drawn.align ?? [])]);
  table.className = `${tableClass(style)} ${aligned}`.trim();
  const cell = (tag: 'th' | 'td', lines: readonly string[], look?: string): HTMLElement => {
    const made = owner.createElement(tag);
    if (look !== undefined) made.className = cellClass(look);
    for (const line of lines) {
      const paragraph = owner.createElement('p');
      paragraph.className = paragraphClass(cellStyle);
      paragraph.textContent = line;
      made.append(paragraph);
    }
    return made;
  };
  const body = owner.createElement('tbody');
  if (drawn.layout === 'grid' && drawn.header.length > 0) {
    const head = owner.createElement('tr');
    const { group } = drawn;
    const names = [...(group?.as === 'cells' ? [group.label] : []), ...drawn.header];
    head.append(...names.map((name) => cell('th', [name])));
    body.append(head);
  }
  // Where each group starts, by the place of its first row (ADR 0184).
  const starts = new Map<number, DrawnViewGroups['groups'][number]>();
  let from = 0;
  for (const group of drawn.group?.groups ?? []) {
    starts.set(from, group);
    from += group.rows;
  }
  for (const [place, row] of drawn.rows.entries()) {
    const line = owner.createElement('tr');
    const group = starts.get(place);
    if (group !== undefined && drawn.group?.as === 'rows') {
      const above = cell('td', [group.heading]);
      above.classList.add(GROUP_ROW_CLASS);
      above.setAttribute('colspan', String(drawn.header.length));
      const groupLine = owner.createElement('tr');
      groupLine.append(above);
      body.append(groupLine);
    } else if (group !== undefined) {
      const beside = cell('td', group.cell, group.style);
      beside.classList.add(GROUP_CELL_CLASS);
      beside.setAttribute('rowspan', String(group.rows));
      line.append(beside);
    }
    line.append(
      ...row.cells.map((lines, index) =>
        cell(drawn.layout === 'key-value' && index === 0 ? 'th' : 'td', lines, row.styles?.[index]),
      ),
    );
    if (drawn.layout === 'grid') linkTo(line, row.source, open);
    body.append(line);
  }
  if (drawn.layout === 'key-value') {
    const labels = drawn.rows.map((row) => (row.cells[0] ?? []).join(' '));
    const first = body.querySelector('th');
    if (first !== null) {
      first.style.boxSizing = 'border-box';
      first.style.width = labelWidthCss(labelColumn(stylesheet, style, labels));
    }
  }
  table.append(body);
  if (drawn.layout === 'key-value') linkTo(table, drawn.source, open);
  if (drawn.header.length > 0 || drawn.rows.length > 0) root.append(table);
  const byHand =
    drawn.layout === 'grid' && drawn.header.length > 0 ? hand.controls(node, table) : undefined;
  if (byHand !== undefined) root.append(byHand);
  if (drawn.layout === 'grid' && drawn.rows.length === 0 && drawn.problems.length === 0) {
    const empty = owner.createElement('div');
    empty.className = STANZA_BLOCK_EMPTY_CLASS;
    empty.textContent = 'No record matches; the table has its header row alone.';
    root.append(empty);
  }
  for (const problem of drawn.problems) {
    const note = owner.createElement('div');
    note.className = VIEW_PROBLEM_CLASS;
    note.textContent = problem;
    root.append(note);
  }
}

/**
 * Where a stanza block comes from and how to change it, in one sentence (ADR 0115): its title, its
 * accessible name, and the Source of the inspector.
 */
export function drawnSource(
  node: EditorNode,
  stylesheet: Stylesheet,
  drawer: ViewDrawer | undefined,
): string {
  const kind = String(node.attrs['kind']);
  const text = String(node.attrs['text']);
  const pages = stylesheet.tableOfContents.pageNumbers ? ' Word adds the page numbers.' : '';
  if (kind === TOC_STANZA_KIND) {
    const { depth, of, terms } = readTocOptions(text).options;
    if (terms === true) {
      return 'A glossary, drawn from the terms of the project that the document uses. Define a term, or change its definition in the list of terms, to change it.';
    }
    if (of !== undefined) {
      return `A list of ${of}s, drawn from their captions. Change a caption to change it.${pages}`;
    }
    return `A table of contents, drawn from the headings down to level ${String(depth)}. Change a heading to change it.${pages}`;
  }
  if (kind === VIEW_STANZA_KIND) {
    const data = drawer?.(text).data;
    return data === undefined
      ? 'A table drawn from the project. Change a row where it is written to change it.'
      : `A table of ${data}, drawn from its rows. Change a row where it is written to change it.`;
  }
  return `A block of the kind "${kind}", kept as it is written in the file.`;
}

function draw(
  root: HTMLElement,
  node: EditorNode,
  doc: EditorNode,
  stylesheet: Stylesheet,
  views: ViewOptions,
  hand: HandOfView,
): void {
  const kind = String(node.attrs['kind']);
  const drawer = views.drawer();
  if (kind === TOC_STANZA_KIND) drawToc(root, node, doc, stylesheet, views);
  else if (kind === VIEW_STANZA_KIND) {
    drawView(root, node, stylesheet, drawer, views.open, hand);
  } else root.textContent = `Stanza block "${kind}"`;
  const source = drawnSource(node, stylesheet, drawer);
  root.title = source;
  root.setAttribute('aria-label', source);
}

/** What one block of a view shows by hand: which YAML, and the controls that change it. */
interface HandOfView {
  readonly shown: (node: EditorNode) => string;
  readonly controls: (node: EditorNode, table: HTMLTableElement) => HTMLElement | undefined;
}

/** The YAML a view is drawn from by hand, for as long as the document's is what it was then. */
type HandDrawn = Map<string, { readonly saved: string; readonly shown: string }>;

/**
 * The hand of a block (ADR 0195). What is shown is kept by the ID of the block, so that it stays
 * when the block is made again, as after a change from outside elsewhere in the document.
 */
function handOf(
  drawn: HandDrawn,
  controls: ViewControls | undefined,
  view: EditorView,
  getPos: () => number | undefined,
  redraw: () => void,
): HandOfView {
  const keyOf = (node: EditorNode): string => {
    const id: unknown = node.attrs['id'];
    return typeof id === 'string' ? id : String(node.attrs['text']);
  };
  const shown = (node: EditorNode): string => {
    const saved = String(node.attrs['text']);
    const kept = drawn.get(keyOf(node));
    if (kept?.saved === saved) return kept.shown;
    // The view changed, so what was shown by hand is over, also when Undo brings the old one back.
    drawn.delete(keyOf(node));
    return saved;
  };
  /** The view stays selected, as after any click on it, so that the inspector shows it. */
  const select = (text?: string): void => {
    const pos = getPos();
    const node = pos === undefined ? null : view.state.doc.nodeAt(pos);
    if (pos === undefined || node === null) return;
    const { tr } = view.state;
    if (text !== undefined) tr.setNodeMarkup(pos, undefined, { ...node.attrs, text });
    view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
  };
  return {
    shown,
    controls: (node, table) =>
      controls?.({
        table,
        saved: String(node.attrs['text']),
        shown: shown(node),
        show: (text) => {
          const saved = String(node.attrs['text']);
          if (text === saved) drawn.delete(keyOf(node));
          else drawn.set(keyOf(node), { saved, shown: text });
          redraw();
          select();
        },
        save: () => {
          if (view.editable) select(shown(node));
        },
        editable: view.editable,
      }),
  };
}

interface ViewOptions {
  readonly drawer: () => ViewDrawer | undefined;
  readonly terms: () => readonly EditorTerm[] | undefined;
  readonly open?: (source: RecordSource) => void;
  readonly records: () => EditorRecords | undefined;
}

export interface StanzaBlockViewOptions {
  /** What finds the records of the document, whose headings have no number in the contents. */
  readonly records?: () => EditorRecords | undefined;
  /** The stylesheet in force, read whenever a block is drawn. */
  readonly stylesheet: () => Stylesheet;
  /** Draws a view from the project's data (ADR 0111); none until the host has the data. */
  readonly views: () => ViewDrawer | undefined;
  /** Opens the source of a record that a view shows. */
  readonly openRecord?: (source: RecordSource) => void;
  /** Sorts and filters a view by hand (ADR 0195); a view has no controls without it. */
  readonly viewControls?: ViewControls;
  /** The project's terms, for a glossary (ADR 0158); none until the host has the data. */
  readonly terms?: () => readonly EditorTerm[] | undefined;
}

export const StanzaBlockView = Extension.create<StanzaBlockViewOptions>({
  name: 'stanzaBlockView',
  addOptions: () => ({
    stylesheet: () => {
      throw new Error('StanzaBlockView needs a stylesheet.');
    },
    views: () => undefined,
  }),
  addProseMirrorPlugins() {
    const { stylesheet, viewControls } = this.options;
    const handDrawn: HandDrawn = new Map();
    const views: ViewOptions = {
      drawer: this.options.views,
      terms: this.options.terms ?? (() => undefined),
      records: this.options.records ?? (() => undefined),
      ...(this.options.openRecord !== undefined ? { open: this.options.openRecord } : {}),
    };
    // The blocks that are on the screen, which the headings and the stylesheet can change.
    const drawn = new Map<NodeView, () => void>();
    let drawnWith: Stylesheet | undefined;
    let drawnViews: ViewDrawer | undefined;
    let drawnTerms: readonly EditorTerm[] | undefined;
    let drawnRecords: EditorRecords | undefined;

    return [
      new Plugin({
        key: new PluginKey('stanza-block-view'),
        props: {
          nodeViews: {
            stanzaBlock: (initial, view, getPos) => {
              const root = view.dom.ownerDocument.createElement('div');
              root.className = `${STANZA_BLOCK_CLASS} ${DRAWN_CLASS}`;
              root.setAttribute('role', 'group');
              let current = initial;
              const redraw = (): void => {
                draw(root, current, view.state.doc, stylesheet(), views, hand);
              };
              const hand = handOf(handDrawn, viewControls, view, getPos, redraw);
              redraw();
              const nodeView: NodeView = {
                dom: root,
                update: (next) => {
                  if (next.type !== current.type) return false;
                  current = next;
                  redraw();
                  return true;
                },
                ignoreMutation: () => true,
                destroy: () => {
                  drawn.delete(nodeView);
                },
              };
              drawn.set(nodeView, redraw);
              return nodeView;
            },
          },
        },
        view: () => ({
          update: (view, previous) => {
            const sheet = stylesheet();
            const drawer = views.drawer();
            const terms = views.terms();
            if (
              view.state.doc === previous.doc &&
              sheet === drawnWith &&
              drawer === drawnViews &&
              terms === drawnTerms &&
              views.records() === drawnRecords
            ) {
              return;
            }
            drawnWith = sheet;
            drawnViews = drawer;
            drawnTerms = terms;
            drawnRecords = views.records();
            for (const redraw of drawn.values()) redraw();
          },
        }),
      }),
    ];
  },
});
