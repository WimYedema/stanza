/**
 * Numbers with units in the editor (ADR 0188). A cell of a number field holds the plain number;
 * the zeros up to its decimals, the padding that puts the decimal marks of the column in line, and
 * the unit are drawn beside it, in a table of data, a form and the properties of a record. A value
 * typed with the unit of its field, "12.5 kg", loses it when the cursor leaves it.
 */
import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import {
  afterNumbers,
  alignColumns,
  DEFAULT_VALUE_FORMATS,
  labelledField,
  unitInHeader,
  withoutUnit,
  type AfterNumber,
  type ColumnAlign,
  type NumberType,
  type RecordType,
  type Stylesheet,
} from '@stanza/core';
import { DRAWN_CLASS } from './drawn.js';
import { formOf, formRowsAt, RECORD_TYPES_META } from './forms.js';
import { RECORDS_META, recordsOf, type EditorRecords } from './record-sections.js';

/** What is drawn after a number, or after the label of its column. */
export const AFTER_NUMBER_CLASS = 'stanza-after-number';

/** Asks the editor to draw the numbers again, after the stylesheet changed. */
export const NUMBER_FIELDS_META = 'number-fields';

/** The text of a value of a number field: where it starts and ends, and the type of its field. */
interface NumberText {
  readonly from: number;
  readonly to: number;
  readonly text: string;
  readonly type: NumberType;
}

/** The values of a number field that are drawn together: those of a column, or one alone. */
interface NumberGroup {
  readonly values: readonly NumberText[];
  /** Whether the column is aligned right, so that its decimal marks are put in line. */
  readonly padded: boolean;
  /** Whether it is a column, whose header can have the unit; its label ends at `header`. */
  readonly column: boolean;
  readonly header?: number;
}

export interface NumberFieldsOptions {
  readonly recordTypes: () => readonly RecordType[];
  readonly records: () => EditorRecords | undefined;
  readonly stylesheet: () => Stylesheet | undefined;
  /** True while the content is replaced from outside, when nothing typed is left. */
  readonly replacing: () => boolean;
}

/** The place of the text of a cell that holds one block of text, or undefined for any other. */
function textIn(cell: EditorNode, cellPos: number): { from: number; to: number } | undefined {
  const block = cell.childCount === 1 ? cell.firstChild : null;
  if (block?.isTextblock !== true) return undefined;
  const from = cellPos + 2;
  return { from, to: from + block.content.size };
}

/** The groups of a table of data: a group for each column of a number field. */
function columnGroups(table: EditorNode, pos: number, type: RecordType): NumberGroup[] {
  const headers: string[] = [];
  table.firstChild?.forEach((cell) => headers.push(cell.textContent));
  const own: unknown = table.attrs['align'];
  const align = alignColumns(
    Array.isArray(own) ? (own as ColumnAlign[]) : undefined,
    headers,
    type,
  );
  const groups = new Map<number, { values: NumberText[]; header?: number; type: NumberType }>();
  headers.forEach((label, column) => {
    const field = labelledField(type, label);
    if (field?.type.kind === 'number') groups.set(column, { values: [], type: field.type });
  });
  if (groups.size === 0) return [];
  table.forEach((row, rowOffset, index) => {
    row.forEach((cell, offset, column) => {
      const group = groups.get(column);
      const at = textIn(cell, pos + 1 + rowOffset + 1 + offset);
      if (group === undefined || at === undefined) return;
      if (index === 0) group.header = at.to;
      else group.values.push({ ...at, text: cell.textContent.trim(), type: group.type });
    });
  });
  return [...groups].map(([column, { values, header }]) => ({
    values,
    padded: align[column] === 'right',
    column: true,
    ...(header !== undefined ? { header } : {}),
  }));
}

const alone = (value: NumberText): NumberGroup => ({
  values: [value],
  padded: false,
  column: false,
});

/** Every value of a number field in the document: in tables of data, forms and records. */
function numberGroups(
  doc: EditorNode,
  types: readonly RecordType[],
  records: EditorRecords | undefined,
): readonly NumberGroup[] {
  const found: NumberGroup[] = [];
  const withNumbers = types.filter((type) => type.fields.some((f) => f.type.kind === 'number'));
  if (withNumbers.length > 0) {
    doc.descendants((node, pos) => {
      if (node.type.name !== 'table') return true;
      const form = formOf(node);
      const type = withNumbers.find((each) => each.name === (form ?? node.attrs['recordType']));
      if (type === undefined) return false;
      if (form === undefined) {
        found.push(...columnGroups(node, pos, type));
        return false;
      }
      for (const { field, valuePos, valueCell } of formRowsAt(node, pos, type)) {
        if (field?.type.kind !== 'number' || valuePos === undefined || valueCell === undefined) {
          continue;
        }
        const at = textIn(valueCell, valuePos);
        if (at === undefined) continue;
        found.push(alone({ ...at, text: valueCell.textContent.trim(), type: field.type }));
      }
      return false;
    });
  }
  for (const record of recordsOf(doc, records)) {
    for (const line of record.lines) {
      const field = record.of.recordType.fields.find((each) => each.name === line.name);
      if (!line.held || field?.type.kind !== 'number') continue;
      found.push(alone({ from: line.start, to: line.end, text: line.value, type: field.type }));
    }
  }
  return found;
}

/** The element that shows what is after a number: only the padding is without the wash. */
function afterElement(view: EditorView, { zeros, padding, unit }: AfterNumber): HTMLElement {
  const owner = view.dom.ownerDocument;
  const root = owner.createElement('span');
  root.className = AFTER_NUMBER_CLASS;
  root.contentEditable = 'false';
  const part = (text: string, drawn: boolean): void => {
    if (text === '') return;
    const span = owner.createElement('span');
    span.textContent = text;
    if (drawn) span.className = DRAWN_CLASS;
    // Spaces that only move the number say nothing.
    else span.setAttribute('aria-hidden', 'true');
    root.append(span);
  };
  part(zeros, true);
  part(padding, false);
  part(unit, true);
  return root;
}

function widget(at: number, after: AfterNumber): Decoration {
  return Decoration.widget(at, (view) => afterElement(view, after), {
    key: `after-number-${after.zeros}|${after.padding}|${after.unit}`,
    side: 1,
    ignoreSelection: true,
  });
}

function decorate(groups: readonly NumberGroup[], unitInHeaders: boolean): Decoration[] {
  return groups.flatMap(({ values, padded, column, header }) => {
    const [first] = values;
    const inHeader = column && unitInHeaders;
    const found: Decoration[] = [];
    if (first === undefined) return found;
    const after = afterNumbers(
      values.map((value) => value.text),
      first.type,
      { padded, unit: !inHeader },
    );
    values.forEach((value, index) => {
      const own = after[index];
      if (own !== undefined && own.zeros + own.padding + own.unit !== '') {
        found.push(widget(value.to, own));
      }
    });
    const label = inHeader ? unitInHeader(first.type) : '';
    if (header !== undefined && label !== '') {
      found.push(widget(header, { zeros: '', padding: '', unit: label }));
    }
    return found;
  });
}

const KEY = new PluginKey<DecorationSet>('numberFields');

export const NumberFields = Extension.create<NumberFieldsOptions>({
  name: 'numberFields',
  addOptions: () => ({
    recordTypes: () => [],
    records: () => undefined,
    stylesheet: () => undefined,
    replacing: () => false,
  }),
  addProseMirrorPlugins() {
    const { recordTypes, records, stylesheet, replacing } = this.options;
    const groupsOf = (doc: EditorNode): readonly NumberGroup[] =>
      numberGroups(doc, recordTypes(), records());
    const draw = (doc: EditorNode): DecorationSet => {
      const place = (stylesheet()?.values ?? DEFAULT_VALUE_FORMATS).unit;
      return DecorationSet.create(doc, decorate(groupsOf(doc), place === 'header'));
    };
    /** Takes the unit off the value that a position is in. */
    const takeOff = (tr: Transaction, at: number): Transaction | undefined => {
      const value = groupsOf(tr.doc)
        .flatMap((group) => group.values)
        .find(({ from, to }) => at >= from && at <= to);
      const number = value === undefined ? undefined : withoutUnit(value.text, value.type);
      if (value === undefined || number === undefined) return undefined;
      const start =
        value.from + (tr.doc.textBetween(value.from, value.to).match(/^\s*/)?.[0] ?? '').length;
      return tr.delete(start + number.length, value.to);
    };
    return [
      new Plugin<DecorationSet>({
        key: KEY,
        state: {
          init: (_config, state) => draw(state.doc),
          apply: (tr, old) =>
            tr.docChanged ||
            tr.getMeta(NUMBER_FIELDS_META) === true ||
            tr.getMeta(RECORD_TYPES_META) === true ||
            tr.getMeta(RECORDS_META) === true
              ? draw(tr.doc)
              : old,
        },
        // The cursor left the block of text that it was in: "12.5 kg" becomes 12.5 now, not while
        // it is typed.
        appendTransaction: (transactions, before, state) => {
          if (replacing() || before.selection.eq(state.selection)) return null;
          let at = before.selection.head;
          for (const tr of transactions) at = tr.mapping.map(at);
          if (at > state.doc.content.size) return null;
          const { $head } = state.selection;
          const $left = state.doc.resolve(at);
          if (!$left.parent.isTextblock || $left.sameParent($head)) return null;
          return takeOff(state.tr, at) ?? null;
        },
        props: {
          decorations: (state) => KEY.getState(state),
          handleDOMEvents: {
            blur: (view) => {
              if (!view.editable) return false;
              const tr = takeOff(view.state.tr, view.state.selection.head);
              if (tr !== undefined) view.dispatch(tr);
              return false;
            },
          },
        },
      }),
    ];
  },
});
