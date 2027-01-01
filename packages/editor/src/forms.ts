import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import {
  isEmptyValue,
  RESERVED_TABLE_STYLE,
  isStyleName,
  labelColumn,
  type Stylesheet,
  readFieldValue,
  valueCellStyle,
  type RawValue,
  type RecordField,
  type RecordType,
} from '@stanza/core';
import { FORM_LABEL_CLASS, FORM_VALUE_CLASS, cellClass, labelWidthCss } from '@stanza/css';
import { DRAWN_CLASS } from './drawn.js';

/**
 * Forms in the editor (ADR 0113). A table with `form=` is one record of a record type, a row per
 * field. The labels come from the type and cannot be typed over; a choice is chosen from a list of
 * its values and yes or no with a check box; a value that does not fit its field, and a required
 * field that is empty, are marked. Rows and columns are not added, removed or moved: the record
 * type decides them, and `stanza format` or "Turn into a form" writes them.
 */

export const FORM_CLASS = 'stanza-form';
export const FORM_REQUIRED_CLASS = 'stanza-form-required';
export const FORM_INVALID_CLASS = 'stanza-form-invalid';
/** A value cell that is chosen with a control, not typed. */
export const FORM_CHOSEN_CLASS = 'stanza-form-chosen';
export const FORM_CONTROL_CLASS = 'stanza-form-control';
/** The form that holds the cursor, whose labels show as printed, without the wash (ADR 0115). */
export const FORM_ACTIVE_CLASS = 'stanza-form-active';

/** The meta of a transaction that may change the rows of a form: its commands, and replacing. */
export const FORM_STRUCTURE = 'form-structure';
/** The meta of a transaction that redraws the forms, after the record types changed. */
export const RECORD_TYPES_META = 'record-types';

const fold = (text: string): string => text.trim().toLowerCase();

/** The text of a cell, its blocks joined by spaces. */
export const cellText = (cell: EditorNode): string =>
  cell.textBetween(0, cell.content.size, ' ', ' ').trim();

/** The field each label names, by its name first and then its label; each field once. */
export function matchFields(
  labels: readonly string[],
  type: RecordType,
): readonly (RecordField | undefined)[] {
  const taken = new Set<string>();
  return labels.map((label) => {
    const wanted = fold(label);
    const field =
      type.fields.find((f) => !taken.has(f.name) && fold(f.name) === wanted) ??
      type.fields.find((f) => !taken.has(f.name) && fold(f.label) === wanted);
    if (field !== undefined) taken.add(field.name);
    return field;
  });
}

export interface FormRowAt {
  readonly label: string;
  readonly field?: RecordField;
  /** The position of the label cell. */
  readonly labelPos: number;
  readonly labelCell: EditorNode;
  /** The position and the node of the value cell, when the row has one. */
  readonly valuePos?: number;
  readonly valueCell?: EditorNode;
}

/** The rows of a form at a position, each with the field its label names. */
export function formRowsAt(
  table: EditorNode,
  tablePos: number,
  type: RecordType | undefined,
): readonly FormRowAt[] {
  const rows: {
    label: string;
    labelPos: number;
    labelCell: EditorNode;
    value?: [number, EditorNode];
  }[] = [];
  table.forEach((row, rowOffset) => {
    const rowPos = tablePos + 1 + rowOffset;
    const label = row.firstChild;
    if (label === null) return;
    const second = row.childCount > 1 ? row.child(1) : undefined;
    rows.push({
      label: cellText(label),
      labelPos: rowPos + 1,
      labelCell: label,
      ...(second !== undefined ? { value: [rowPos + 1 + label.nodeSize, second] } : {}),
    });
  });
  const fields =
    type === undefined
      ? []
      : matchFields(
          rows.map((row) => row.label),
          type,
        );
  return rows.map((row, index) => {
    const field = fields[index];
    return {
      label: row.label,
      labelPos: row.labelPos,
      labelCell: row.labelCell,
      ...(field !== undefined ? { field } : {}),
      ...(row.value !== undefined ? { valuePos: row.value[0], valueCell: row.value[1] } : {}),
    };
  });
}

/** The record type of a form, `form=` in its annotation, or undefined for any other node. */
export const formOf = (node: EditorNode): string | undefined => {
  const form: unknown = node.attrs['form'];
  return node.type.name === 'table' && typeof form === 'string' ? form : undefined;
};

/** The forms of a document, with their positions. */
export function formsOf(doc: EditorNode): readonly { node: EditorNode; pos: number }[] {
  const found: { node: EditorNode; pos: number }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== 'table') return true;
    if (formOf(node) !== undefined) found.push({ node, pos });
    return false;
  });
  return found;
}

/** The raw value of a cell for its field: a list split at `,`, else its text. */
export function rawValue(field: RecordField, cell: EditorNode): RawValue {
  const text = cellText(cell);
  if (field.type.kind !== 'list') return text;
  return text
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

/** The rows of each form with an ID, and its record type, as they must stay. */
function shapes(doc: EditorNode): ReadonlyMap<string, string> {
  const found = new Map<string, string>();
  for (const { node } of formsOf(doc)) {
    const id: unknown = node.attrs['id'];
    if (typeof id !== 'string') continue;
    const rows: string[] = [String(formOf(node))];
    node.forEach((row) => {
      rows.push(
        `${String(row.childCount)}:${row.firstChild === null ? '' : cellText(row.firstChild)}`,
      );
    });
    found.set(id, rows.join('\n'));
  }
  return found;
}

/** Whether a transaction keeps the rows and labels of every form it does not remove. */
export function keepsForms(tr: Transaction): boolean {
  if (!tr.docChanged || tr.getMeta(FORM_STRUCTURE) === true) return true;
  const before = shapes(tr.before);
  if (before.size === 0) return true;
  for (const [id, shape] of shapes(tr.doc)) {
    const was = before.get(id);
    if (was !== undefined && was !== shape) return false;
  }
  return true;
}

/** Writes a value into a cell, as one paragraph, keeping the rows of the form. */
function writeValue(view: EditorView, cellPos: number, text: string): void {
  const { state } = view;
  const cell = state.doc.nodeAt(cellPos);
  const paragraph = state.schema.nodes['paragraph'];
  if (cell === null || paragraph === undefined) return;
  const content = paragraph.create(null, text === '' ? null : state.schema.text(text));
  view.dispatch(state.tr.replaceWith(cellPos + 1, cellPos + cell.nodeSize - 1, content));
}

/** The control of a choice: a list of its values, with nothing chosen first. */
function choiceControl(
  field: RecordField,
  values: readonly string[],
  current: string,
): (view: EditorView, getPos: () => number | undefined) => HTMLElement {
  return (view, getPos) => {
    const select = view.dom.ownerDocument.createElement('select');
    const look = valueCellStyle(field, current);
    select.className =
      look === undefined ? FORM_CONTROL_CLASS : `${FORM_CONTROL_CLASS} ${cellClass(look)}`;
    select.setAttribute('aria-label', field.label);
    for (const value of ['', ...values]) {
      const option = view.dom.ownerDocument.createElement('option');
      option.value = value;
      option.textContent = value === '' ? '—' : value;
      select.append(option);
    }
    // A value that is not one of the choices stays shown until another is chosen.
    if (current !== '' && !values.includes(current)) {
      const option = view.dom.ownerDocument.createElement('option');
      option.value = current;
      option.textContent = `${current} (not allowed)`;
      select.append(option);
    }
    select.value = current;
    select.disabled = !view.editable;
    select.addEventListener('change', () => {
      const pos = getPos();
      if (pos !== undefined) writeValue(view, pos - 1, select.value);
    });
    return select;
  };
}

/** The control of yes or no: a check box. */
function yesNoControl(
  field: RecordField,
  current: string,
): (view: EditorView, getPos: () => number | undefined) => HTMLElement {
  return (view, getPos) => {
    const box = view.dom.ownerDocument.createElement('input');
    box.type = 'checkbox';
    box.className = FORM_CONTROL_CLASS;
    box.setAttribute('aria-label', field.label);
    box.checked = current === 'yes' || current === 'true';
    box.disabled = !view.editable;
    box.addEventListener('change', () => {
      const pos = getPos();
      if (pos !== undefined) writeValue(view, pos - 1, box.checked ? 'yes' : 'no');
    });
    return box;
  };
}

/** The width of the labels of a form: that of its annotation, or of its table style (ADR 0182). */
function formLabelWidth(node: EditorNode, stylesheet: Stylesheet): string {
  const widths: unknown = node.attrs['widths'];
  const given = Array.isArray(widths) ? widths.map(Number) : [];
  const total = given.reduce((sum, weight) => sum + weight, 0);
  if (given[0] !== undefined && total > 0) {
    return labelWidthCss({ kind: 'share', share: given[0] / total });
  }
  const labels: string[] = [];
  node.forEach((row) => {
    if (row.firstChild !== null) labels.push(cellText(row.firstChild));
  });
  const style: unknown = node.attrs['style'];
  const name = typeof style === 'string' && isStyleName(style) ? style : RESERVED_TABLE_STYLE;
  return labelWidthCss(labelColumn(stylesheet, name, labels));
}

function decorations(
  doc: EditorNode,
  types: readonly RecordType[],
  stylesheet: Stylesheet | undefined,
): DecorationSet {
  const found: Decoration[] = [];
  for (const { node, pos } of formsOf(doc)) {
    const name = formOf(node);
    const type = types.find((each) => each.name === name);
    found.push(
      Decoration.node(pos, pos + node.nodeSize, {
        class: FORM_CLASS,
        title:
          type === undefined
            ? `A form of ${String(name)}, which is no type of the project.`
            : `A form of ${type.label}`,
      }),
    );
    const width = stylesheet === undefined ? undefined : formLabelWidth(node, stylesheet);
    for (const row of formRowsAt(node, pos, type)) {
      const { field } = row;
      found.push(
        Decoration.node(row.labelPos, row.labelPos + row.labelCell.nodeSize, {
          class:
            field === undefined && type !== undefined
              ? `${FORM_LABEL_CLASS} ${FORM_INVALID_CLASS}`
              : `${FORM_LABEL_CLASS} ${DRAWN_CLASS}`,
          contenteditable: 'false',
          ...(width !== undefined ? { style: `box-sizing: border-box; width: ${width}` } : {}),
          title:
            field !== undefined && type !== undefined
              ? `The name of the property ${field.name}, from the type ${type.label}. Change the type to change it.`
              : type !== undefined
                ? `"${row.label}" is not a property of ${type.label}.`
                : 'The label of a field',
        }),
      );
      if (row.valuePos === undefined || row.valueCell === undefined) continue;
      const classes = [FORM_VALUE_CLASS];
      const attributes: Record<string, string> = {};
      const end = row.valuePos + row.valueCell.nodeSize;
      if (field !== undefined) {
        const raw = rawValue(field, row.valueCell);
        if (isEmptyValue(raw)) {
          if (field.required) {
            classes.push(FORM_REQUIRED_CLASS);
            attributes['title'] = `${field.label} is required.`;
          }
        } else {
          const read = readFieldValue(field.type, raw);
          if (!read.ok) {
            classes.push(FORM_INVALID_CLASS);
            attributes['title'] = `${field.label} ${read.problem.message}`;
          }
        }
        const current = cellText(row.valueCell);
        const look = valueCellStyle(field, current);
        if (look !== undefined) classes.push(cellClass(look));
        const control =
          field.type.kind === 'choice'
            ? choiceControl(field, field.type.values, current)
            : field.type.kind === 'yes-no'
              ? yesNoControl(field, current)
              : undefined;
        if (control !== undefined) {
          classes.push(FORM_CHOSEN_CLASS);
          attributes['contenteditable'] = 'false';
          found.push(
            Decoration.widget(row.valuePos + 1, control, {
              key: `form-${field.name}-${current}`,
              side: -1,
              ignoreSelection: true,
              stopEvent: () => true,
            }),
          );
        }
      }
      found.push(Decoration.node(row.valuePos, end, { ...attributes, class: classes.join(' ') }));
    }
  }
  return DecorationSet.create(doc, found);
}

const formsKey = new PluginKey<DecorationSet>('stanza-forms');

/** The decorations of the forms, and the form that holds the cursor marked as active. */
function withActive(state: EditorState): DecorationSet | undefined {
  const set = formsKey.getState(state);
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (formOf(node) === undefined) continue;
    const pos = $from.before(depth);
    return (set ?? DecorationSet.empty).add(state.doc, [
      Decoration.node(pos, pos + node.nodeSize, { class: FORM_ACTIVE_CLASS }),
    ]);
  }
  return set;
}

export interface FormOptions {
  /** The record types of the project, as they are now. */
  readonly recordTypes: () => readonly RecordType[];
  /** True while the document is replaced as a whole, which may change the rows of a form. */
  readonly replacing: () => boolean;
  /** The stylesheet, which says how wide the labels are (ADR 0182). */
  readonly stylesheet: () => Stylesheet | undefined;
}

export const Forms = Extension.create<FormOptions>({
  name: 'stanzaForms',
  addOptions: () => ({
    recordTypes: () => [],
    replacing: () => false,
    stylesheet: () => undefined,
  }),
  addProseMirrorPlugins() {
    const { recordTypes, replacing, stylesheet } = this.options;
    return [
      new Plugin<DecorationSet>({
        key: formsKey,
        state: {
          init: (_, state) => decorations(state.doc, recordTypes(), stylesheet()),
          apply: (tr, old) =>
            tr.docChanged || tr.getMeta(RECORD_TYPES_META) === true
              ? decorations(tr.doc, recordTypes(), stylesheet())
              : old,
        },
        props: {
          decorations: withActive,
        },
        filterTransaction: (tr) => replacing() || keepsForms(tr),
      }),
    ];
  },
});
