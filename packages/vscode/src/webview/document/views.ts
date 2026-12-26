import {
  checkView,
  drawView,
  inlineText,
  viewDataFromPlain,
  viewRecords,
  type CheckedRecord,
  type CheckedSet,
  type CellBlock,
  type ListItemBlock,
  type Stylesheet,
  type ShownRecordName,
  type ViewCell,
  type ViewDefinition,
} from '@stanza/core';
import type { DrawnView, ViewDrawer } from '@stanza/editor';
import { parseCellMarkdown, readViewBlock } from '@stanza/format';
import type { DataSetView } from '../../shared/protocol.js';

/**
 * The views of the document in the editor (ADR 0111): each is read, checked and drawn here from the
 * sets of data the host sent, with the stylesheet's formats of values, and the editor shows the
 * table. Nothing of it is written into the document.
 */

/** The lines of a cell: rich text as its paragraphs, and a list item on a line of its own. */
export function cellLines(cell: ViewCell): string[] {
  if (!cell.rich) return cell.text === '' ? [] : [cell.drawn ?? cell.text];
  const lines = (blocks: readonly (CellBlock | ListItemBlock)[], prefix: string): string[] =>
    blocks.flatMap((block) =>
      block.type === 'paragraph'
        ? [prefix + block.content.map(inlineText).join('')]
        : block.type === 'list'
          ? block.items.flatMap((item, index) =>
              lines(
                item.blocks,
                `${prefix}${block.kind === 'numbered' ? `${String(index + 1)}.` : '•'} `,
              ),
            )
          : [],
    );
  return lines(parseCellMarkdown(cell.text), '');
}

/** The rows of an unlocked view, which stay in their places till it is locked (ADR 0191). */
export interface HeldRows {
  readonly records: readonly ShownRecordName[];
  /** Whether a record was changed in the view since it was unlocked. */
  readonly changed: (record: ShownRecordName) => boolean;
}

/**
 * What locking the view does to the rows it shows: one leaves when the filter no longer keeps it,
 * and one moves when its order with another turns round. Of two such rows it is the one that was
 * changed that moves, or both when that does not tell.
 */
export function rowDrifts(
  view: ViewDefinition,
  set: CheckedSet,
  shown: readonly CheckedRecord[],
  changed: (record: CheckedRecord) => boolean,
): ReadonlyMap<CheckedRecord, 'leaves' | 'moves'> {
  const drifts = new Map<CheckedRecord, 'leaves' | 'moves'>();
  const places = new Map(viewRecords(view, set).map((record, index) => [record, index]));
  const staying: { readonly record: CheckedRecord; readonly to: number }[] = [];
  for (const record of shown) {
    const to = places.get(record);
    if (to === undefined) drifts.set(record, 'leaves');
    else staying.push({ record, to });
  }
  if (staying.every(({ to }, index) => index === 0 || to > (staying[index - 1]?.to ?? -1))) {
    return drifts;
  }
  const isChanged = new Set(staying.filter(({ record }) => changed(record)));
  for (const [index, first] of staying.entries()) {
    for (const second of staying.slice(index + 1)) {
      if (first.to < second.to) continue;
      const same = isChanged.has(first) === isChanged.has(second);
      if (same || isChanged.has(first)) drifts.set(first.record, 'moves');
      if (same || isChanged.has(second)) drifts.set(second.record, 'moves');
    }
  }
  return drifts;
}

const nameOf = ({ key, place }: CheckedRecord): ShownRecordName => ({
  ...(key !== undefined ? { key } : {}),
  place,
});

/** Draws views from these sets, with the formats of the stylesheet in force when one is drawn. */
export function viewDrawer(
  sets: readonly DataSetView[],
  stylesheet: () => Stylesheet | undefined,
  /** The rows to keep in place in the view of this block, when it is unlocked. */
  heldRows: (id: string, text: string) => HeldRows | undefined = () => undefined,
): ViewDrawer {
  // The protocol repeats the shape of a set, since it may not import `core`.
  const data = viewDataFromPlain(sets);
  return (text, id): DrawnView => {
    const read = readViewBlock(text);
    const problems = read.diagnostics.map((d) => d.message);
    if (read.view === undefined) return { layout: 'grid', header: [], rows: [], problems };
    const { view } = read;
    problems.push(...checkView(view, data).map((d) => d.message));
    const set = data.sets.get(view.data);
    if (set === undefined) {
      return { data: view.data, layout: view.layout, header: [], rows: [], problems };
    }
    const formats = stylesheet()?.values;
    const held = id === undefined ? undefined : heldRows(id, text);
    const drawn = drawView(view, set, {
      ...(formats !== undefined ? { formats } : {}),
      reference: data.reference,
      ...(held !== undefined ? { held: held.records } : {}),
    });
    problems.push(...drawn.diagnostics.map((d) => d.message));
    const { table } = drawn;
    const drifts =
      held === undefined || table.layout !== 'grid'
        ? undefined
        : rowDrifts(
            view,
            set,
            table.rows.flatMap(({ record }) => record ?? []),
            (record) => held.changed(nameOf(record)),
          );
    const source = table.record === undefined ? undefined : data.sourceOf(table.record);
    return {
      data: view.data,
      layout: table.layout,
      header: table.header,
      ...(table.align !== undefined ? { align: table.align } : {}),
      rows: table.rows.map((row) => {
        const from = row.record === undefined ? undefined : data.sourceOf(row.record);
        const drift = row.record === undefined ? undefined : drifts?.get(row.record);
        return {
          cells: row.cells.map(cellLines),
          ...(row.cells.some((cell) => cell.style !== undefined)
            ? { styles: row.cells.map((cell) => cell.style) }
            : {}),
          ...(from !== undefined ? { source: from } : {}),
          ...(row.record !== undefined ? { record: nameOf(row.record) } : {}),
          ...(drift !== undefined ? { drift } : {}),
        };
      }),
      ...(table.group !== undefined
        ? {
            group: {
              label: table.group.label,
              as: table.group.as,
              groups: table.group.groups.map(({ cell, heading, rows }) => ({
                cell: cellLines(cell),
                ...(cell.style !== undefined ? { style: cell.style } : {}),
                heading,
                rows,
              })),
            },
          }
        : {}),
      ...(source !== undefined ? { source } : {}),
      ...(table.record !== undefined ? { record: nameOf(table.record) } : {}),
      problems,
    };
  };
}

/** The catalogued sets, by name, for the inspector's form of a view. */
export function catalogued(sets: readonly DataSetView[]): ReadonlyMap<string, DataSetView> {
  return new Map(sets.filter((set) => set.catalogued).map((set) => [set.name, set]));
}
