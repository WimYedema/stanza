import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import {
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import {
  BODY_STYLE,
  HEADING_KEY_SEPARATOR,
  RECORD_TITLE_FIELD,
  RESERVED_TABLE_STYLE,
  fieldLine,
  headingKeyField,
  newFieldPlace,
  nextInSequence,
  parseSequence,
  readFieldValue,
  resolveTableStyle,
  splitRecordHeading,
  type RawValue,
  type RecordField,
  type RecordType,
  type RecordsRule,
  type Stylesheet,
} from '@stanza/core';
import { RECORD_FIELDS_CLASS, RECORD_LABEL_CLASS, paragraphClass, tableClass } from '@stanza/css';
import { DRAWN_CLASS } from './drawn.js';
import { recordsSourceKey } from './records-source.js';
import {
  FORM_ACTIVE_CLASS,
  FORM_CONTROL_CLASS,
  FORM_INVALID_CLASS,
  FORM_REQUIRED_CLASS,
} from './forms.js';

/**
 * Records in sections in the editor (ADR 0118, item 318). In a document whose type has `records`,
 * the list of fields under the heading of a record is edited as a form is (ADR 0113): each line
 * shows the label of its field and hides the name it is written with, which cannot be typed over;
 * a choice is chosen from its values and yes or no with a check box; a required empty field and a
 * value that does not fit are marked. Lines are not added by typing: the record that holds the
 * cursor offers its missing fields, and Insert record adds a record with the next number.
 */

/** The records of the document's type, and what the editor needs to know of them. */
export interface EditorRecords {
  readonly rule: RecordsRule;
  readonly recordType: RecordType;
  /** The headings at the level of the records that are sections of the type, not records. */
  readonly named?: readonly string[];
  /** The keys of the records of the set, as the project was last read, for the next number. */
  readonly keys?: readonly string[];
}

/** The name of a field as it is written, hidden behind the label. */
export const RECORD_NAME_CLASS = 'stanza-record-name';
/** The fields a record does not have yet, offered under the record that holds the cursor. */
export const RECORD_OFFER_CLASS = 'stanza-record-offer';

/** The meta of a transaction that may add lines to a list of fields: the offer, Insert record. */
export const RECORD_FIELDS_STRUCTURE = 'record-fields-structure';
/** The meta of a transaction that redraws the records, after the type or the rule changed. */
export const RECORDS_META = 'records';

/** A line of a list of fields, with its positions. */
interface LineAt {
  readonly itemPos: number;
  readonly item: EditorNode;
  /** The position of the first character of the paragraph, and of its end. */
  readonly start: number;
  readonly end: number;
  /** The name, when the line is one of `name: value`. */
  readonly name?: string;
  readonly value: string;
  /** The position where the value starts, after `name:` and its space. */
  readonly valueStart: number;
}

/** A record in a section: its heading and its list of fields, if it has one. */
export interface RecordAt {
  readonly headingPos: number;
  readonly heading: EditorNode;
  readonly listPos?: number;
  readonly list?: EditorNode;
  readonly lines: readonly LineAt[];
  /** The position after the record's last block. */
  readonly end: number;
}

const level = (node: EditorNode): number => Number(node.attrs['level']);

/** The line of a list item: one paragraph of text only, read as the checks read it. */
function lineOf(item: EditorNode, itemPos: number): LineAt {
  const paragraph = item.firstChild;
  const start = itemPos + 2;
  const end = start + (paragraph?.content.size ?? 0);
  const plain =
    item.childCount === 1 &&
    paragraph?.type.name === 'paragraph' &&
    paragraph.content.content.every((child) => child.isText);
  const text = paragraph?.textContent ?? '';
  const line = plain ? fieldLine(text) : undefined;
  if (line?.ok !== true) return { itemPos, item, start, end, value: '', valueStart: start };
  const prefix = /^\s*[^:]*:\s*/.exec(text)?.[0].length ?? 0;
  return {
    itemPos,
    item,
    start,
    end,
    name: line.name,
    value: line.value,
    valueStart: start + prefix,
  };
}

/** The records of a document: each heading at the level of the rule, except the named ones. */
export function recordsOf(doc: EditorNode, records: EditorRecords): readonly RecordAt[] {
  const { rule } = records;
  const named = new Set(records.named ?? []);
  const blocks: { node: EditorNode; pos: number }[] = [];
  doc.forEach((node, pos) => blocks.push({ node, pos }));
  const found: RecordAt[] = [];
  blocks.forEach(({ node, pos }, index) => {
    if (node.type.name !== 'heading' || level(node) !== rule.level) return;
    if (named.has(node.textContent.trim())) return;
    let last = index;
    while (last + 1 < blocks.length) {
      const next = blocks[last + 1];
      if (
        next === undefined ||
        (next.node.type.name === 'heading' && level(next.node) <= rule.level)
      )
        break;
      last += 1;
    }
    const after = blocks[last];
    const end = after === undefined ? pos + node.nodeSize : after.pos + after.node.nodeSize;
    const first = blocks[index + 1];
    const list = index < last && first?.node.type.name === 'bulletList' ? first : undefined;
    const lines: LineAt[] = [];
    list?.node.forEach((item, offset) => lines.push(lineOf(item, list.pos + 1 + offset)));
    found.push({
      headingPos: pos,
      heading: node,
      ...(list !== undefined ? { listPos: list.pos, list: list.node } : {}),
      lines,
      end,
    });
  });
  return found;
}

/** The fields that a list may not hold, since the heading, the group or the body gives them. */
function givenFields(rule: RecordsRule): ReadonlySet<string> {
  const given = new Set([RECORD_TITLE_FIELD]);
  if (rule.group !== undefined) given.add(rule.group.field);
  if (rule.body !== undefined) given.add(rule.body);
  const key = headingKey(rule);
  if (key !== undefined) given.add(key);
  return given;
}

/** The key field that the headings of the records hold, if they hold one (ADR 0126). */
function headingKey(rule: RecordsRule): string | undefined {
  return rule.heading === undefined ? undefined : headingKeyField(rule.heading);
}

/** The fields a list of fields can hold, in the order of the type. */
function listFields(records: EditorRecords): readonly RecordField[] {
  const given = givenFields(records.rule);
  return records.recordType.fields.filter(
    (field) => !given.has(field.name) && field.builtIn !== true,
  );
}

const rawValue = (field: RecordField, value: string): RawValue =>
  field.type.kind === 'list'
    ? value
        .split(',')
        .map((each) => each.trim())
        .filter((each) => each !== '')
    : value;

/** Writes a value into a line, keeping its name. */
function writeValue(view: EditorView, pos: number, name: string, value: string): void {
  const { state } = view;
  const $pos = state.doc.resolve(pos);
  if ($pos.parent.type.name !== 'paragraph') return;
  const text = value === '' ? `${name}:` : `${name}: ${value}`;
  view.dispatch(state.tr.insertText(text, $pos.start(), $pos.end()));
}

function choiceControl(field: RecordField, values: readonly string[], current: string) {
  return (view: EditorView, getPos: () => number | undefined): HTMLElement => {
    const select = view.dom.ownerDocument.createElement('select');
    select.className = FORM_CONTROL_CLASS;
    select.setAttribute('aria-label', field.label);
    for (const value of ['', ...values]) {
      const option = view.dom.ownerDocument.createElement('option');
      option.value = value;
      option.textContent = value === '' ? '—' : value;
      select.append(option);
    }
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
      if (pos !== undefined) writeValue(view, pos, field.name, select.value);
    });
    return select;
  };
}

function yesNoControl(field: RecordField, current: string) {
  return (view: EditorView, getPos: () => number | undefined): HTMLElement => {
    const box = view.dom.ownerDocument.createElement('input');
    box.type = 'checkbox';
    box.className = FORM_CONTROL_CLASS;
    box.setAttribute('aria-label', field.label);
    box.checked = current === 'yes' || current === 'true';
    box.disabled = !view.editable;
    box.addEventListener('change', () => {
      const pos = getPos();
      if (pos !== undefined) writeValue(view, pos, field.name, box.checked ? 'yes' : 'no');
    });
    return box;
  };
}

/** Whether a line is chosen with a control and not typed: a choice, or yes or no. */
const chosen = (field: RecordField | undefined): boolean =>
  field?.type.kind === 'choice' || field?.type.kind === 'yes-no';

function labelWidget(field: RecordField, type: RecordType) {
  return (view: EditorView): HTMLElement => {
    const label = view.dom.ownerDocument.createElement('span');
    label.className = `${RECORD_LABEL_CLASS} ${DRAWN_CLASS}`;
    label.contentEditable = 'false';
    label.textContent = field.label;
    label.title = `The label of the field ${field.name}, drawn from the record type ${type.label}. Change the type to change it.`;
    return label;
  };
}

function decorations(
  doc: EditorNode,
  records: EditorRecords | undefined,
  stylesheet: Stylesheet,
): DecorationSet {
  if (records === undefined) return DecorationSet.empty;
  const { recordType: type } = records;
  const given = givenFields(records.rule);
  const cellStyle = resolveTableStyle(stylesheet, RESERVED_TABLE_STYLE)?.cellStyle ?? BODY_STYLE;
  const found: Decoration[] = [];
  for (const record of recordsOf(doc, records)) {
    if (record.list === undefined || record.listPos === undefined) continue;
    found.push(
      Decoration.node(record.listPos, record.listPos + record.list.nodeSize, {
        class: `${RECORD_FIELDS_CLASS} ${tableClass(RESERVED_TABLE_STYLE)}`,
        title: `The fields of a record of ${type.label}`,
      }),
    );
    const seen = new Set<string>();
    for (const line of record.lines) {
      const itemEnd = line.itemPos + line.item.nodeSize;
      const field =
        line.name === undefined || given.has(line.name)
          ? undefined
          : type.fields.find((each) => each.name === line.name);
      const classes: string[] = [];
      let title: string | undefined;
      if (line.name === undefined) {
        classes.push(FORM_INVALID_CLASS);
        title = 'A line of the fields is "name: value".';
      } else if (field === undefined) {
        classes.push(FORM_INVALID_CLASS);
        title = given.has(line.name)
          ? `The field ${line.name} is not written in the list; the ${line.name === RECORD_TITLE_FIELD || line.name === headingKey(records.rule) ? 'heading' : line.name === records.rule.body ? 'text under the list' : 'heading above'} gives it.`
          : `"${line.name}" is no field of ${type.name}.`;
      } else if (seen.has(field.name)) {
        classes.push(FORM_INVALID_CLASS);
        title = `${field.label} is in the list twice.`;
      } else if (line.value === '') {
        if (field.required) {
          classes.push(FORM_REQUIRED_CLASS);
          title = `${field.label} is required.`;
        }
      } else {
        const read = readFieldValue(field.type, rawValue(field, line.value));
        if (!read.ok) {
          classes.push(FORM_INVALID_CLASS);
          title = `${field.label} ${read.problem.message}`;
        }
      }
      if (field !== undefined) seen.add(field.name);
      if (classes.length > 0 || title !== undefined) {
        found.push(
          Decoration.node(line.itemPos, itemEnd, {
            ...(classes.length > 0 ? { class: classes.join(' ') } : {}),
            ...(title !== undefined ? { title } : {}),
          }),
        );
      }
      if (line.item.firstChild?.type.name === 'paragraph') {
        found.push(
          Decoration.node(line.itemPos + 1, line.end + 1, { class: paragraphClass(cellStyle) }),
        );
      }
      if (field === undefined) continue;
      found.push(
        Decoration.widget(line.start, labelWidget(field, type), {
          key: `record-label-${field.label}`,
          side: -1,
          ignoreSelection: true,
          stopEvent: () => true,
        }),
      );
      // The name and its colon are hidden behind the label; a chosen value behind its control.
      const hiddenEnd = chosen(field) ? line.end : line.valueStart;
      if (hiddenEnd > line.start) {
        found.push(Decoration.inline(line.start, hiddenEnd, { class: RECORD_NAME_CLASS }));
      }
      const control =
        field.type.kind === 'choice'
          ? choiceControl(field, field.type.values, line.value)
          : field.type.kind === 'yes-no'
            ? yesNoControl(field, line.value)
            : undefined;
      if (control !== undefined) {
        found.push(
          Decoration.widget(line.end, control, {
            key: `record-control-${field.name}-${line.value}`,
            side: 1,
            ignoreSelection: true,
            stopEvent: () => true,
          }),
        );
      }
    }
  }
  return DecorationSet.create(doc, found);
}

/** The record that holds the cursor, if any. */
function recordAtCursor(state: EditorState, records: EditorRecords): RecordAt | undefined {
  const { from } = state.selection;
  return recordsOf(state.doc, records).find(
    (record) => from >= record.headingPos && from < record.end,
  );
}

/** Adds a line for a field to a record, in the order of the type, with the cursor after it. */
function addField(
  view: EditorView,
  records: EditorRecords,
  headingPos: number,
  field: RecordField,
): void {
  const { state } = view;
  const record = recordsOf(state.doc, records).find((each) => each.headingPos === headingPos);
  const { bulletList, listItem, paragraph } = state.schema.nodes;
  if (record === undefined || bulletList === undefined || listItem === undefined) return;
  if (paragraph === undefined) return;
  const item = listItem.create(null, paragraph.create(null, state.schema.text(`${field.name}:`)));
  const order = listFields(records).map((each) => each.name);
  const rank = order.indexOf(field.name);
  let tr: Transaction;
  let cursor: number;
  if (record.list === undefined || record.listPos === undefined) {
    const at = headingPos + record.heading.nodeSize;
    tr = state.tr.insert(at, bulletList.create(null, item));
    cursor = at + item.nodeSize - 1;
  } else {
    const before = record.lines.find(
      (line) => line.name !== undefined && order.indexOf(line.name) > rank,
    );
    const at = before?.itemPos ?? record.listPos + record.list.nodeSize - 1;
    tr = state.tr.insert(at, item);
    cursor = at + item.nodeSize - 2;
  }
  tr.setMeta(RECORD_FIELDS_STRUCTURE, true);
  if (!chosen(field)) {
    tr.insertText(' ', cursor);
    cursor += 1;
  }
  tr.setSelection(TextSelection.create(tr.doc, cursor));
  view.dispatch(tr.scrollIntoView());
  view.focus();
}

/** The offer of the fields that the record at the cursor does not have, under its list. */
function offer(state: EditorState, records: EditorRecords | undefined): Decoration | undefined {
  if (records === undefined) return undefined;
  const record = recordAtCursor(state, records);
  if (record === undefined) return undefined;
  const have = new Set(record.lines.map((line) => line.name));
  const missing = listFields(records).filter((field) => !have.has(field.name));
  if (missing.length === 0) return undefined;
  const at =
    record.list !== undefined && record.listPos !== undefined
      ? record.listPos + record.list.nodeSize
      : record.headingPos + record.heading.nodeSize;
  const { headingPos } = record;
  return Decoration.widget(
    at,
    (view) => {
      const owner = view.dom.ownerDocument;
      const bar = owner.createElement('div');
      bar.className = RECORD_OFFER_CLASS;
      bar.contentEditable = 'false';
      bar.setAttribute('aria-label', 'Fields to fill in');
      for (const field of missing) {
        const button = owner.createElement('button');
        button.type = 'button';
        button.textContent = `+ ${field.label}`;
        if (field.required) {
          button.classList.add(FORM_REQUIRED_CLASS);
          button.title = `${field.label} is required.`;
        } else button.title = `Fill in ${field.label}.`;
        button.disabled = !view.editable;
        button.addEventListener('mousedown', (event) => {
          event.preventDefault();
        });
        button.addEventListener('click', () => {
          addField(view, records, headingPos, field);
        });
        bar.append(button);
      }
      return bar;
    },
    {
      key: `record-offer-${String(headingPos)}-${missing.map((f) => f.name).join(',')}`,
      side: -1,
      ignoreSelection: true,
      stopEvent: () => true,
    },
  );
}

/** The names of the lines of each record with a heading ID, a line that is none `undefined`. */
function shapes(
  doc: EditorNode,
  records: EditorRecords,
): ReadonlyMap<string, readonly (string | undefined)[]> {
  const found = new Map<string, readonly (string | undefined)[]>();
  for (const record of recordsOf(doc, records)) {
    const id: unknown = record.heading.attrs['id'];
    if (typeof id !== 'string' || record.list === undefined) continue;
    found.set(
      id,
      record.lines.map((line) => line.name),
    );
  }
  return found;
}

/**
 * Whether the lines after a change keep the names they had: a line may go, and a line that was
 * not one of `name: value` may become anything, but a name is never changed and no line is added.
 */
function keeps(before: readonly (string | undefined)[], after: readonly (string | undefined)[]) {
  let at = 0;
  for (const name of after) {
    while (at < before.length && before[at] !== undefined && before[at] !== name) at += 1;
    if (at >= before.length) return false;
    at += 1;
  }
  return true;
}

/** Whether `pos` is in a line of fields whose value is chosen with a control, not typed. */
export function inChosenLine(
  state: EditorState,
  pos: number,
  records: EditorRecords | undefined,
): boolean {
  if (records === undefined) return false;
  const given = givenFields(records.rule);
  for (const record of recordsOf(state.doc, records)) {
    if (record.listPos === undefined || pos <= record.listPos || pos >= record.end) continue;
    const line = record.lines.find(
      (each) => pos > each.itemPos && pos < each.itemPos + each.item.nodeSize,
    );
    if (line?.name === undefined || given.has(line.name)) return false;
    return chosen(records.recordType.fields.find((each) => each.name === line.name));
  }
  return false;
}

/** Whether a transaction keeps the names of the fields of every record (ADR 0118). */
export function keepsRecordFields(tr: Transaction, records: EditorRecords | undefined): boolean {
  if (records === undefined || !tr.docChanged) return true;
  if (tr.getMeta(RECORD_FIELDS_STRUCTURE) === true) return true;
  const before = shapes(tr.before, records);
  if (before.size === 0) return true;
  for (const [id, after] of shapes(tr.doc, records)) {
    const was = before.get(id);
    if (was !== undefined && !keeps(was, after)) return false;
  }
  return true;
}

/**
 * Keeps the cursor out of what is hidden: the name of a field, and a value that is chosen. Moving
 * back it goes before the line, else to where the value starts or after the line.
 */
function outOfHidden(
  oldState: EditorState,
  state: EditorState,
  records: EditorRecords | undefined,
): Transaction | undefined {
  if (records === undefined) return undefined;
  const { selection } = state;
  if (!selection.empty || selection.eq(oldState.selection)) return undefined;
  const { $head } = selection;
  if ($head.parent.type.name !== 'paragraph' || $head.depth < 3) return undefined;
  const itemPos = $head.before($head.depth - 1);
  const record = recordsOf(state.doc, records).find(
    (each) => itemPos > (each.listPos ?? Infinity) && itemPos < each.end,
  );
  const line = record?.lines.find((each) => each.itemPos === itemPos);
  if (line?.name === undefined) return undefined;
  const field = records.recordType.fields.find((each) => each.name === line.name);
  if (field === undefined || givenFields(records.rule).has(field.name)) return undefined;
  const pos = $head.pos;
  const isChosen = chosen(field);
  const hiddenEnd = isChosen ? line.end + 1 : line.valueStart;
  if (pos >= hiddenEnd) return undefined;
  const back = oldState.selection.head > pos;
  let target: Selection | null;
  if (back) target = Selection.findFrom(state.doc.resolve(itemPos), -1, true);
  else if (isChosen)
    target = Selection.findFrom(state.doc.resolve(itemPos + line.item.nodeSize), 1, true);
  else target = TextSelection.create(state.doc, line.valueStart);
  return target === null ? undefined : state.tr.setSelection(target);
}

/** The positions of the headings of the records, which take the style `record-heading` (ADR 0126). */
export function recordHeadingPositions(
  doc: EditorNode,
  records: EditorRecords | undefined,
): ReadonlySet<number> {
  if (records === undefined) return new Set();
  return new Set(recordsOf(doc, records).map((record) => record.headingPos));
}

/** A record in a section as the inspector shows it (B-356). */
export interface RecordView {
  /** The name of its record type. */
  readonly recordType: string;
  /** Its key: from the heading (ADR 0126) or its list; undefined when it has none. */
  readonly key?: string;
  /** Its title, the heading without the key. */
  readonly title: string;
  /** The lines of its list of fields that name a field, with their values, as written. */
  readonly fields: readonly { readonly name: string; readonly value: string }[];
  /** Whether it has text after its list of fields. */
  readonly body: boolean;
  /** The text of the group heading above it, when the type has groups (ADR 0118). */
  readonly group?: { readonly field: string; readonly value: string };
  /**
   * The lines that name no field of the type, with the place among the type's fields that a field
   * made from one would have (ADR 0127).
   */
  readonly unknown: readonly {
    readonly name: string;
    readonly value: string;
    readonly place: number;
  }[];
  /** The ID and the position of its heading. */
  readonly headingId?: string;
  readonly headingPos: number;
}

/** What a record of the document is, as `recordsOf` finds it. */
function recordView(doc: EditorNode, record: RecordAt, records: EditorRecords): RecordView {
  const { rule, recordType } = records;
  const text = record.heading.textContent.trim();
  const inHeading = headingKey(rule);
  const split = inHeading === undefined ? undefined : splitRecordHeading(text);
  const fields = record.lines.flatMap((line) =>
    line.name === undefined ? [] : [{ name: line.name, value: line.value }],
  );
  const given = givenFields(rule);
  const names = record.lines.map((line) => line.name ?? '');
  const unknown = record.lines.flatMap((line, index) =>
    line.name === undefined ||
    given.has(line.name) ||
    recordType.fields.some((field) => field.name === line.name)
      ? []
      : [{ name: line.name, value: line.value, place: newFieldPlace(recordType, names, index) }],
  );
  const listed = fields.find((field) => field.name === recordType.key)?.value;
  const key = split?.key ?? (listed === '' ? undefined : listed);
  const id: unknown = record.heading.attrs['id'];
  const after =
    record.listPos === undefined || record.list === undefined
      ? record.headingPos + record.heading.nodeSize
      : record.listPos + record.list.nodeSize;
  let group: RecordView['group'];
  if (rule.group !== undefined) {
    const { field, level: groupLevel } = rule.group;
    doc.forEach((node, pos) => {
      if (pos >= record.headingPos || node.type.name !== 'heading') return;
      if (level(node) > groupLevel) return;
      group = level(node) === groupLevel ? { field, value: node.textContent.trim() } : undefined;
    });
  }
  return {
    recordType: recordType.name,
    ...(key !== undefined ? { key } : {}),
    ...(group !== undefined ? { group } : {}),
    title: split?.title ?? text,
    fields,
    unknown,
    body: after < record.end,
    ...(typeof id === 'string' && id !== '' ? { headingId: id } : {}),
    headingPos: record.headingPos,
  };
}

/** The records of the document, as the inspector shows them. */
export function recordViews(doc: EditorNode, records: EditorRecords): readonly RecordView[] {
  return recordsOf(doc, records).map((record) => recordView(doc, record, records));
}

/** The record that holds a position, from its heading to the end of its body. */
export function recordViewAt(
  doc: EditorNode,
  records: EditorRecords,
  pos: number,
): RecordView | undefined {
  const record = recordsOf(doc, records).find((each) => pos >= each.headingPos && pos < each.end);
  return record === undefined ? undefined : recordView(doc, record, records);
}

/** Insert record: a heading and its list of fields, after the record at the cursor (ADR 0118). */
export function insertRecord(state: EditorState, records: EditorRecords): Transaction | string {
  const { heading, bulletList, listItem, paragraph } = state.schema.nodes;
  if (heading === undefined || bulletList === undefined || listItem === undefined) {
    return 'This editor has no headings or lists.';
  }
  if (paragraph === undefined) return 'This editor has no paragraphs.';
  const { rule, recordType: type } = records;
  // After the block of the cursor and what follows it, up to the next heading of the records'
  // level or above: the end of the record at the cursor, or before the first record that follows.
  const { doc } = state;
  const index = state.selection.$from.index(0);
  let at = doc.content.size;
  let pos = 0;
  for (let child = 0; child < doc.childCount; child += 1) {
    const node = doc.child(child);
    if (child > index && node.type.name === 'heading' && level(node) <= rule.level) {
      at = pos;
      break;
    }
    pos += node.nodeSize;
  }

  const keyField =
    type.key === undefined ? undefined : type.fields.find((f) => f.name === type.key);
  const sequence = keyField?.sequence === undefined ? undefined : parseSequence(keyField.sequence);
  const keys = new Set(records.keys ?? []);
  const inHeading = headingKey(rule) !== undefined && headingKey(rule) === keyField?.name;
  for (const record of recordsOf(doc, records)) {
    const split = inHeading ? splitRecordHeading(record.heading.textContent.trim()) : undefined;
    if (split !== undefined) keys.add(split.key);
    for (const line of record.lines) {
      if (line.name === keyField?.name && line.value !== '') keys.add(line.value);
    }
  }
  const lines = listFields(records).flatMap((field): string[] => {
    if (field === keyField && sequence !== undefined)
      return [`${field.name}: ${nextInSequence(sequence, keys)}`];
    return field.required ? [`${field.name}:`] : [];
  });
  // A heading that holds the key starts with the next key and the separator (ADR 0126).
  const prefix =
    inHeading && sequence !== undefined
      ? nextInSequence(sequence, keys) + HEADING_KEY_SEPARATOR
      : '';
  const made = [
    heading.create({ level: rule.level }, prefix === '' ? undefined : state.schema.text(prefix)),
  ];
  if (lines.length > 0) {
    made.push(
      bulletList.create(
        null,
        lines.map((line) => listItem.create(null, paragraph.create(null, state.schema.text(line)))),
      ),
    );
  }
  const tr = state.tr.insert(at, made).setMeta(RECORD_FIELDS_STRUCTURE, true);
  tr.setSelection(TextSelection.create(tr.doc, at + 1 + prefix.length));
  return tr.scrollIntoView();
}

const recordsKey = new PluginKey<DecorationSet>('stanza-record-sections');

export interface RecordSectionsOptions {
  /** The records of the document's type, if it has them. */
  readonly records: () => EditorRecords | undefined;
  readonly stylesheet: () => Stylesheet;
  /** True while the document is replaced as a whole. */
  readonly replacing: () => boolean;
}

export const RecordSections = Extension.create<RecordSectionsOptions>({
  name: 'stanzaRecordSections',
  addOptions: () => ({
    records: () => undefined,
    stylesheet: () => {
      throw new Error('RecordSections needs a stylesheet.');
    },
    replacing: () => false,
  }),
  addProseMirrorPlugins() {
    const { records, stylesheet, replacing } = this.options;
    return [
      // Which headings are records', for the marks they may carry (B-362).
      new Plugin<() => EditorRecords | undefined>({
        key: recordsSourceKey,
        state: { init: () => records, apply: (_tr, source) => source },
      }),
      new Plugin<DecorationSet>({
        key: recordsKey,
        state: {
          init: (_, state) => decorations(state.doc, records(), stylesheet()),
          apply: (tr, old) =>
            tr.docChanged || tr.getMeta(RECORDS_META) === true
              ? decorations(tr.doc, records(), stylesheet())
              : old,
        },
        props: {
          // A letter typed next to the list of a choice would go into its hidden text (B-394).
          handleTextInput: (view, from) => inChosenLine(view.state, from, records()),
          decorations: (state) => {
            const set = recordsKey.getState(state) ?? DecorationSet.empty;
            const current = records();
            const record = current === undefined ? undefined : recordAtCursor(state, current);
            const extra: Decoration[] = [];
            const offered = offer(state, current);
            if (offered !== undefined) extra.push(offered);
            if (record?.list !== undefined && record.listPos !== undefined) {
              extra.push(
                Decoration.node(record.listPos, record.listPos + record.list.nodeSize, {
                  class: FORM_ACTIVE_CLASS,
                }),
              );
            }
            return extra.length === 0 ? set : set.add(state.doc, extra);
          },
        },
        filterTransaction: (tr) => replacing() || keepsRecordFields(tr, records()),
        appendTransaction: (_, oldState, state) => outOfHidden(oldState, state, records()),
      }),
    ];
  },
});
