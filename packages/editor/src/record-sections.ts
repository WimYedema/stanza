import { Extension } from '@tiptap/core';
import type { Node as EditorNode, Schema, Slice } from '@tiptap/pm/model';
import {
  NodeSelection,
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView, type NodeView } from '@tiptap/pm/view';
import {
  BODY_STYLE,
  HEADING_KEY_SEPARATOR,
  titleField,
  RESERVED_TABLE_STYLE,
  fieldLine,
  headingKeyField,
  newFieldPlace,
  nextInSequence,
  parseSequence,
  readFieldValue,
  referenceTo,
  resolveTableStyle,
  splitRecordHeading,
  valueCellStyle,
  type RawValue,
  type RecordField,
  type RecordSource,
  type RecordType,
  type RecordsRule,
  type Stylesheet,
  labelColumn,
} from '@stanza/core';
import {
  LABEL_WIDTH_VARIABLE,
  RECORD_LABEL_CLASS,
  cellClass,
  labelWidthCss,
  markClass,
  paragraphClass,
} from '@stanza/css';
import { DRAWN_CLASS } from './drawn.js';
import {
  recordPartAt,
  recordParts,
  recordsSourceKey,
  type EditorRecords,
  type RecordList,
} from './records-source.js';
import {
  FORM_ACTIVE_CLASS,
  FORM_CONTROL_CLASS,
  FORM_INVALID_CLASS,
  FORM_REQUIRED_CLASS,
} from './forms.js';
import {
  RECORD_CHOICE_NODE,
  RECORD_FIELDS_NODE,
  RECORD_FIELD_NODE,
  recordLineText,
} from './schema.js';

/**
 * Records in sections in the editor (ADR 0118, item 318). In a document whose type has `records`,
 * and under a heading that says its sections are records (ADR 0176), the list of fields under the heading of a record is edited as a form is (ADR 0113): each line
 * shows the label of its field; a choice is chosen from its values and yes or no with a check box;
 * a required empty field and a value that does not fit are marked. Lines are not added by typing:
 * the record that holds the cursor offers its missing fields, and Insert record adds a record with
 * the next number.
 *
 * The list is a node of fields (ADR 0137): a line that names a field of the type holds the name as
 * an attribute and its value as text, or a chosen value as an attribute with no text, so no edit can
 * change a name or type into a chosen value. The editor turns a record's list into fields, and back
 * into a list when the section stops being a record; a list whose lines are not all plain text
 * stays a list.
 */

export type { EditorRecords, RecordList, RecordPlace } from './records-source.js';

/** A key in a reference field that names a record, drawn as a link to it (ADR 0142). */
export const RECORD_LINK_CLASS = 'stanza-record-link';
const LINK_TYPE_ATTRIBUTE = 'data-stanza-record-type';
const LINK_KEY_ATTRIBUTE = 'data-stanza-record-key';

/** The fields a record does not have yet, offered under the record that holds the cursor. */
export const RECORD_OFFER_CLASS = 'stanza-record-offer';

/** An empty line that names no field, drawn with `name: value` in grey (ADR 0148). */
export const RECORD_NEW_LINE_CLASS = 'stanza-record-new-line';

/**
 * The meta of a transaction that turns lists into fields and back (ADR 0137): it changes how the
 * editor holds the document, not the document, so a read-only editor makes it too.
 */
export const RECORD_FIELDS_META = 'record-fields';

/** The meta of a transaction that redraws the records, after the type or the rule changed. */
export const RECORDS_META = 'records';

/** A line of a list of fields, with its positions. */
interface LineAt {
  readonly itemPos: number;
  readonly item: EditorNode;
  /** The position of the first character of its text, and of its end. */
  readonly start: number;
  readonly end: number;
  /** The name, when the line is one of `name: value`. */
  readonly name?: string;
  readonly value: string;
  /** Whether the name is held by the line, not written in its text (ADR 0137). */
  readonly held: boolean;
}

/** A record in a section: its heading and its list of fields, if it has one. */
export interface RecordAt {
  /** The list of records it is in. */
  readonly of: RecordList;
  readonly headingPos: number;
  readonly heading: EditorNode;
  readonly listPos?: number;
  readonly list?: EditorNode;
  readonly lines: readonly LineAt[];
  /** The position after the record's last block. */
  readonly end: number;
}

const level = (node: EditorNode): number => Number(node.attrs['level']);
const isFields = (node: EditorNode | null | undefined): boolean =>
  node?.type.name === RECORD_FIELDS_NODE;

/** The text of a list item that is one paragraph of text only, or undefined. */
function plainText(item: EditorNode): string | undefined {
  const paragraph = item.firstChild;
  const plain =
    item.childCount === 1 &&
    paragraph?.type.name === 'paragraph' &&
    paragraph.content.content.every((child) => child.isText && child.marks.length === 0);
  return plain ? paragraph.textContent : undefined;
}

/**
 * The text of a line of a reference field whose text has links and no other marks: a written link
 * in such a field is its key (ADR 0142), so the line is a field that holds its text.
 */
function referenceText(item: EditorNode, records: RecordList): string | undefined {
  const paragraph = item.firstChild;
  if (item.childCount !== 1 || paragraph?.type.name !== 'paragraph') return undefined;
  const linksOnly = paragraph.content.content.every(
    (child) => child.isText && child.marks.every((mark) => mark.type.name === 'link'),
  );
  if (!linksOnly) return undefined;
  const line = fieldLine(paragraph.textContent);
  if (!line.ok || referenceTo(records.recordType, line.name) === undefined) return undefined;
  return paragraph.textContent;
}

/** A line of a list, read as the checks read it. */
function lineOf(item: EditorNode, itemPos: number): LineAt {
  if (item.type.name === RECORD_FIELD_NODE || item.type.name === RECORD_CHOICE_NODE) {
    const start = itemPos + 1;
    const end = start + item.content.size;
    const name = String(item.attrs['name']);
    if (name !== '') {
      const value =
        item.type.name === RECORD_CHOICE_NODE ? String(item.attrs['value']) : item.textContent;
      return { itemPos, item, start, end, name, value, held: true };
    }
    const line = fieldLine(item.textContent);
    return line.ok
      ? { itemPos, item, start, end, name: line.name, value: line.value, held: false }
      : { itemPos, item, start, end, value: '', held: false };
  }
  // A list that stays a list: its item's paragraph.
  const start = itemPos + 2;
  const end = start + (item.firstChild?.content.size ?? 0);
  const text = plainText(item);
  const line = text === undefined ? undefined : fieldLine(text);
  return line?.ok === true
    ? { itemPos, item, start, end, name: line.name, value: line.value, held: false }
    : { itemPos, item, start, end, value: '', held: false };
}

/** The records of a document, in order: those of each part of it that has them. */
export function recordsOf(
  doc: EditorNode,
  records: EditorRecords | undefined,
): readonly RecordAt[] {
  const parts = recordParts(doc, records);
  if (parts.length === 0) return [];
  const blocks: { node: EditorNode; pos: number }[] = [];
  doc.forEach((node, pos) => blocks.push({ node, pos }));
  return parts.flatMap((part) => recordsIn(blocks.slice(part.first, part.last), part.of));
}

/** The records in the blocks of a part: each heading at the level of the rule, but the named ones. */
function recordsIn(
  blocks: readonly { readonly node: EditorNode; readonly pos: number }[],
  of: RecordList,
): readonly RecordAt[] {
  const { rule } = of;
  const named = new Set(of.named ?? []);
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
    const list =
      index < last && (first?.node.type.name === 'bulletList' || isFields(first?.node))
        ? first
        : undefined;
    const lines: LineAt[] = [];
    list?.node.forEach((item, offset) => lines.push(lineOf(item, list.pos + 1 + offset)));
    found.push({
      of,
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
  const given = new Set([titleField(rule)]);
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
function listFields(records: RecordList): readonly RecordField[] {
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

/** Whether a line is chosen with a control and not typed: a choice, or yes or no. */
const chosen = (field: RecordField | undefined): boolean =>
  field?.type.kind === 'choice' || field?.type.kind === 'yes-no';

/** The written start of a line, `name: `, with a space for a value to come. */
const prefixOf = (name: string): string => `${name}: `;

/**
 * The node of a line of fields for its text (ADR 0137): a field of the list holds its name, and its
 * value as text or, when chosen, as an attribute; any other line is its text. `cut` is how much of
 * the text the name takes.
 */
function lineFor(
  schema: Schema,
  text: string,
  records: RecordList,
): { readonly node: EditorNode; readonly cut: number } {
  const free = (): { node: EditorNode; cut: number } => ({
    node: schemaNode(schema, RECORD_FIELD_NODE).create(
      { name: '', prefix: '' },
      text === '' ? undefined : schema.text(text),
    ),
    cut: 0,
  });
  const line = fieldLine(text);
  if (!line.ok) return free();
  const field = listFields(records).find((each) => each.name === line.name);
  if (field === undefined) return free();
  const cut = /^\s*[^:]*:\s*/.exec(text)?.[0].length ?? 0;
  const written = text.slice(0, cut);
  // An empty value keeps a space after the colon for the value that is typed.
  const prefix = line.value === '' ? `${written.trimEnd()} ` : written;
  if (chosen(field)) {
    const node = schemaNode(schema, RECORD_CHOICE_NODE).create({
      name: field.name,
      prefix,
      value: line.value,
    });
    return { node, cut };
  }
  const value = text.slice(cut);
  const node = schemaNode(schema, RECORD_FIELD_NODE).create(
    { name: field.name, prefix },
    value === '' ? undefined : schema.text(value),
  );
  return { node, cut };
}

function schemaNode(schema: Schema, name: string) {
  const type = schema.nodes[name];
  if (type === undefined) throw new Error(`The schema has no ${name}.`);
  return type;
}

/** The node of fields for a bulleted list whose items are all one paragraph of plain text. */
function fieldsFor(schema: Schema, list: EditorNode, records: RecordList): EditorNode | undefined {
  const texts: string[] = [];
  for (let index = 0; index < list.childCount; index += 1) {
    const item = list.child(index);
    const text = plainText(item) ?? referenceText(item, records);
    if (text === undefined) return undefined;
    texts.push(text);
  }
  return schemaNode(schema, RECORD_FIELDS_NODE).create(
    list.attrs,
    texts.map((text) => lineFor(schema, text, records).node),
  );
}

/** The bulleted list a node of fields is written as. */
function listFor(schema: Schema, fields: EditorNode): EditorNode {
  const items: EditorNode[] = [];
  fields.forEach((line) => {
    const text = recordLineText(line);
    items.push(
      schemaNode(schema, 'listItem').create(
        null,
        schemaNode(schema, 'paragraph').create(null, text === '' ? undefined : schema.text(text)),
      ),
    );
  });
  return schemaNode(schema, 'bulletList').create(fields.attrs, items);
}

/**
 * Turns the lists of the records into fields and back (ADR 0137): a record's bulleted list of plain
 * lines becomes fields, fields that are no record's list become a list, and a line whose text names
 * a field of the type, or no longer does, is made again. The line that holds the cursor is left
 * while it is typed in, unless the records changed. The cursor keeps its place in the text.
 */
export function fieldsTransaction(
  state: EditorState,
  records: EditorRecords | undefined,
  all: boolean,
): Transaction | undefined {
  const { doc, schema } = state;
  const head = state.selection.head;
  type Change =
    | { readonly kind: 'replace'; readonly from: number; readonly to: number; node: EditorNode }
    | {
        readonly kind: 'line';
        readonly pos: number;
        readonly line: EditorNode;
        readonly of: RecordList;
      };
  const changes: Change[] = [];
  const theirs = new Set<number>();
  for (const record of recordsOf(doc, records)) {
    const { list, listPos, of } = record;
    if (list === undefined || listPos === undefined) continue;
    theirs.add(listPos);
    if (list.type.name === 'bulletList') {
      const node = fieldsFor(schema, list, of);
      if (node !== undefined) {
        changes.push({ kind: 'replace', from: listPos, to: listPos + list.nodeSize, node });
      }
      continue;
    }
    for (const line of record.lines) {
      if (!all && head >= line.itemPos && head <= line.itemPos + line.item.nodeSize) continue;
      changes.push({ kind: 'line', pos: line.itemPos, line: line.item, of });
    }
  }
  doc.forEach((node, pos) => {
    if (isFields(node) && !theirs.has(pos)) {
      changes.push({
        kind: 'replace',
        from: pos,
        to: pos + node.nodeSize,
        node: listFor(schema, node),
      });
    }
  });
  if (changes.length === 0) return undefined;

  const tr = state.tr;
  let fix: { from: number; at: number; index: number; offset: number } | undefined;
  // From the end, so that the positions before each change stay as they are.
  changes.sort(
    (a, b) => (b.kind === 'line' ? b.pos : b.from) - (a.kind === 'line' ? a.pos : a.from),
  );
  for (const change of changes) {
    if (change.kind === 'replace') {
      const old = tr.doc.nodeAt(change.from);
      const cursor = old === null ? undefined : cursorInList(old, change.from, head);
      tr.replaceWith(change.from, change.to, change.node);
      // The cursor stays in its line, where it would otherwise go after the list.
      if (cursor !== undefined) fix = { from: change.from, at: tr.steps.length, ...cursor };
      continue;
    }
    const { pos, line, of } = change;
    const wanted = lineFor(schema, recordLineText(line), of);
    const next = wanted.node;
    const same =
      next.type === line.type &&
      next.attrs['name'] === line.attrs['name'] &&
      next.attrs['prefix'] === line.attrs['prefix'] &&
      next.attrs['value'] === line.attrs['value'] &&
      next.textContent === line.textContent;
    if (same) continue;
    if (next.type === line.type && next.type.name === RECORD_FIELD_NODE) {
      // The same kind of line: the name goes into or out of the text, and the value stays put, so
      // that what was typed in it keeps its place.
      const wasHeld = line.attrs['name'] !== '';
      if (wasHeld) tr.insertText(String(line.attrs['prefix']), pos + 1);
      else if (wanted.cut > 0) tr.delete(pos + 1, pos + 1 + wanted.cut);
      tr.setNodeMarkup(pos, undefined, next.attrs);
      continue;
    }
    tr.replaceWith(pos, pos + line.nodeSize, next);
  }
  if (!tr.docChanged) return undefined;
  if (fix !== undefined) {
    const listPos = tr.mapping.slice(fix.at).map(fix.from);
    const selection = selectionInList(tr.doc, listPos, fix.index, fix.offset);
    if (selection !== undefined) tr.setSelection(selection);
  }
  return tr.setMeta('addToHistory', false).setMeta(RECORD_FIELDS_META, true);
}

/** Where the cursor is in a list: the line, and how far into its text as the file writes it. */
function cursorInList(list: EditorNode, listPos: number, head: number) {
  let pos = listPos + 1;
  for (let index = 0; index < list.childCount; index += 1) {
    const line = list.child(index);
    if (head >= pos && head <= pos + line.nodeSize) {
      // The text of an item is in its paragraph; a held name comes before the text.
      const inner = line.type.name === 'listItem' ? head - pos - 2 : head - pos - 1;
      const held = line.type.name === RECORD_FIELD_NODE && line.attrs['name'] !== '';
      const before = held ? String(line.attrs['prefix']).length : 0;
      return { index, offset: Math.max(0, inner) + before };
    }
    pos += line.nodeSize;
  }
  return undefined;
}

/** The selection at a line of a list, at an offset in its text as the file writes it. */
function selectionInList(doc: EditorNode, listPos: number, index: number, offset: number) {
  const list = doc.nodeAt(listPos);
  if (list === null || index >= list.childCount) return undefined;
  let pos = listPos + 1;
  for (let at = 0; at < index; at += 1) pos += list.child(at).nodeSize;
  const line = list.child(index);
  if (line.type.name === RECORD_CHOICE_NODE) return NodeSelection.create(doc, pos);
  if (line.type.name === 'listItem') {
    const size = line.firstChild?.content.size ?? 0;
    return TextSelection.create(doc, pos + 2 + Math.min(offset, size));
  }
  const held = line.attrs['name'] !== '';
  const into = held ? offset - String(line.attrs['prefix']).length : offset;
  return TextSelection.create(doc, pos + 1 + Math.min(Math.max(0, into), line.content.size));
}

function decorations(
  doc: EditorNode,
  records: EditorRecords | undefined,
  stylesheet: Stylesheet,
): DecorationSet {
  if (records === undefined) return DecorationSet.empty;
  const cellStyle = resolveTableStyle(stylesheet, RESERVED_TABLE_STYLE)?.cellStyle ?? BODY_STYLE;
  const found: Decoration[] = [];
  for (const record of recordsOf(doc, records)) {
    if (!isFields(record.list)) continue;
    const { rule, recordType: type } = record.of;
    const given = givenFields(rule);
    const seen = new Set<string>();
    // As wide for every record of the type (ADR 0182).
    const width = labelWidthCss(
      labelColumn(
        stylesheet,
        RESERVED_TABLE_STYLE,
        type.fields.map((each) => each.label),
      ),
    );
    for (const line of record.lines) {
      const itemEnd = line.itemPos + line.item.nodeSize;
      const field =
        line.name === undefined || given.has(line.name) || !line.held
          ? undefined
          : type.fields.find((each) => each.name === line.name);
      const classes = [paragraphClass(cellStyle)];
      let title: string | undefined;
      // A line typed into a field is made one when the cursor leaves it; till then it is text.
      const typing = !line.held && listFields(record.of).some((each) => each.name === line.name);
      // An empty line, as + New property adds, shows what to write in it (ADR 0148).
      const empty =
        line.name === undefined &&
        line.item.type.name === RECORD_FIELD_NODE &&
        line.item.content.size === 0;
      if (typing) {
        // Nothing to mark yet.
      } else if (empty) {
        classes.push(RECORD_NEW_LINE_CLASS);
        title = 'Write a property as "name: value".';
      } else if (line.name === undefined) {
        classes.push(FORM_INVALID_CLASS);
        title = 'A property is written "name: value".';
      } else if (field === undefined) {
        classes.push(FORM_INVALID_CLASS);
        title = given.has(line.name)
          ? `The field ${line.name} is not written in the list; the ${line.name === titleField(rule) || line.name === headingKey(rule) ? 'heading' : line.name === rule.body ? 'text under the list' : 'heading above'} gives it.`
          : `"${line.name}" is not a property of ${type.label}.`;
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
      if (field !== undefined && line.item.type.name === RECORD_FIELD_NODE) {
        found.push(...keyLinks(line, referenceTo(type, field.name), records));
      }
      found.push(
        Decoration.node(
          line.itemPos,
          itemEnd,
          {
            class: classes.join(' '),
            style: `${LABEL_WIDTH_VARIABLE}: ${width}`,
            ...(title !== undefined ? { title } : {}),
          },
          // A chosen line is drawn with the values of its type (`choiceView`).
          { [LINE_TYPE_SPEC]: type },
        ),
      );
      // A chosen line draws its label with its control.
      if (field === undefined || line.item.type.name === RECORD_CHOICE_NODE) continue;
      found.push(
        Decoration.widget(line.start, labelWidget(field, type), {
          key: `record-label-${type.name}-${field.label}`,
          side: -1,
          ignoreSelection: true,
          stopEvent: () => true,
        }),
      );
    }
  }
  return DecorationSet.create(doc, found);
}

/**
 * The keys of a line of a reference field that name a record of the project, drawn as links to it
 * (ADR 0142): with the record's title on hover, opened with Ctrl or Cmd and a click.
 */
function keyLinks(
  line: LineAt,
  to: string | undefined,
  records: EditorRecords,
): readonly Decoration[] {
  const { places } = records;
  if (to === undefined || places === undefined) return [];
  const found: Decoration[] = [];
  const text = line.item.textContent;
  for (const match of text.matchAll(/[^,]+/g)) {
    const key = match[0].trim();
    if (key === '') continue;
    const place = places(to, key);
    if (place === undefined) continue;
    const from = line.start + match.index + match[0].indexOf(key);
    const shown = place.title === undefined ? key : `${key}: ${place.title}`;
    found.push(
      Decoration.inline(
        from,
        from + key.length,
        {
          class: `${markClass('link')} ${RECORD_LINK_CLASS}`,
          title: `${shown}. Ctrl+click to open it in ${place.source.path}.`,
          [LINK_TYPE_ATTRIBUTE]: to,
          [LINK_KEY_ATTRIBUTE]: key,
        },
        KEY_LINK_SPEC,
      ),
    );
  }
  return found;
}

/** The record type of a line of fields, in the spec of its decoration. */
const LINE_TYPE_SPEC = 'recordType';

/** Marks the decoration of a key drawn as a link, to find the one the cursor is in. */
const KEY_LINK_SPEC = { keyLink: true };

/**
 * The links of keys without the one the cursor is in or at the end of: a key being typed, such as
 * "B-2" on the way to "B-207", becomes a link when the word is done, at a comma, a space or when the
 * cursor leaves it, so that nothing changes under the cursor while it is typed (B-439).
 */
function withoutKeyAtCursor(set: DecorationSet, state: EditorState): DecorationSet {
  const { selection } = state;
  if (!selection.empty) return set;
  const typing = set.find(selection.head, selection.head, (spec) => spec === KEY_LINK_SPEC);
  return typing.length === 0 ? set : set.remove(typing);
}

/** Opens the record of a key drawn as a link, on Ctrl or Cmd and a click (ADR 0142). */
function openKeyLink(
  event: MouseEvent,
  records: EditorRecords | undefined,
  open: ((source: RecordSource) => void) | undefined,
): boolean {
  if (!event.ctrlKey && !event.metaKey) return false;
  const target = event.target instanceof Element ? event.target : null;
  const link = target?.closest(`.${RECORD_LINK_CLASS}`);
  const type = link?.getAttribute(LINK_TYPE_ATTRIBUTE);
  const key = link?.getAttribute(LINK_KEY_ATTRIBUTE);
  if (type == null || key == null || open === undefined) return false;
  const place = records?.places?.(type, key);
  if (place === undefined) return false;
  event.preventDefault();
  open(place.source);
  return true;
}

/** Writes a chosen value into its line. */
function writeValue(view: EditorView, pos: number, value: string): void {
  const node = view.state.doc.nodeAt(pos);
  if (node?.type.name !== RECORD_CHOICE_NODE) return;
  view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, value }));
}

function choiceControl(
  view: EditorView,
  getPos: () => number | undefined,
  field: RecordField,
  values: readonly string[],
  current: string,
): HTMLElement {
  const select = view.dom.ownerDocument.createElement('select');
  // The value looks as its cell does in the document that is built (ADR 0181).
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
    if (pos !== undefined) writeValue(view, pos, select.value);
  });
  return select;
}

function yesNoControl(
  view: EditorView,
  getPos: () => number | undefined,
  field: RecordField,
  current: string,
): HTMLElement {
  const box = view.dom.ownerDocument.createElement('input');
  box.type = 'checkbox';
  box.className = FORM_CONTROL_CLASS;
  box.setAttribute('aria-label', field.label);
  box.checked = current === 'yes' || current === 'true';
  box.disabled = !view.editable;
  box.addEventListener('change', () => {
    const pos = getPos();
    if (pos !== undefined) writeValue(view, pos, box.checked ? 'yes' : 'no');
  });
  return box;
}

function labelElement(view: EditorView, field: RecordField, type: RecordType): HTMLElement {
  const label = view.dom.ownerDocument.createElement('span');
  label.className = `${RECORD_LABEL_CLASS} ${DRAWN_CLASS}`;
  label.contentEditable = 'false';
  label.textContent = field.label;
  label.title = `The name of the property ${field.name}, from the type ${type.label}. Change the type to change it.`;
  return label;
}

function labelWidget(field: RecordField, type: RecordType) {
  return (view: EditorView): HTMLElement => labelElement(view, field, type);
}

/** The record type of the line that a node view draws, from its decorations. */
function lineType(decorations: readonly Decoration[]): RecordType | undefined {
  for (const { spec } of decorations) {
    const type = (spec as Readonly<Record<string, unknown>>)[LINE_TYPE_SPEC];
    if (type !== undefined) return type as RecordType;
  }
  return undefined;
}

/** How a chosen line is drawn: its label, and its list of values or its check box. */
function choiceView() {
  return (
    initial: EditorNode,
    view: EditorView,
    getPos: () => number | undefined,
    decorations: readonly Decoration[],
  ): NodeView => {
    const dom = view.dom.ownerDocument.createElement('li');
    let node = initial;
    let type = lineType(decorations);
    let drawn: { node: EditorNode; type: RecordType | undefined } | undefined;
    const draw = (): void => {
      if (drawn !== undefined && drawn.node.eq(node) && drawn.type === type) return;
      drawn = { node, type };
      dom.replaceChildren();
      const name = String(node.attrs['name']);
      const value = String(node.attrs['value']);
      dom.dataset['stanzaField'] = name;
      const field = type?.fields.find((each) => each.name === name);
      if (field === undefined || type === undefined) {
        dom.textContent = recordLineText(node);
        return;
      }
      dom.append(labelElement(view, field, type));
      if (field.type.kind === 'choice') {
        dom.append(choiceControl(view, getPos, field, field.type.values, value));
      } else dom.append(yesNoControl(view, getPos, field, value));
    };
    draw();
    return {
      dom,
      update: (next, nextDecorations) => {
        if (next.type !== node.type) return false;
        node = next;
        type = lineType(nextDecorations);
        draw();
        return true;
      },
      stopEvent: (event) => event.target instanceof HTMLElement && event.target !== dom,
      ignoreMutation: () => true,
    };
  };
}

/** The record that holds the cursor, if any. */
function recordAtCursor(
  state: EditorState,
  records: EditorRecords | undefined,
): RecordAt | undefined {
  const { from } = state.selection;
  return recordsOf(state.doc, records).find(
    (record) => from >= record.headingPos && from < record.end,
  );
}

/** Adds a line for a field to a record, in the order of the type, with the cursor in it. */
function addField(
  view: EditorView,
  records: EditorRecords,
  headingPos: number,
  field: RecordField,
): void {
  const { state } = view;
  const { schema } = state;
  const record = recordsOf(state.doc, records).find((each) => each.headingPos === headingPos);
  if (record === undefined) return;
  const prefix = prefixOf(field.name);
  const line = chosen(field)
    ? schemaNode(schema, RECORD_CHOICE_NODE).create({ name: field.name, prefix, value: '' })
    : schemaNode(schema, RECORD_FIELD_NODE).create({ name: field.name, prefix });
  const order = listFields(record.of).map((each) => each.name);
  const rank = order.indexOf(field.name);
  const tr = state.tr;
  let at: number;
  if (record.list === undefined || record.listPos === undefined) {
    at = headingPos + record.heading.nodeSize;
    tr.insert(at, schemaNode(schema, RECORD_FIELDS_NODE).create(null, line));
    at += 1;
  } else if (isFields(record.list)) {
    const before = record.lines.find(
      (each) => each.name !== undefined && order.indexOf(each.name) > rank,
    );
    at = before?.itemPos ?? record.listPos + record.list.nodeSize - 1;
    tr.insert(at, line);
  } else {
    // A list that stays a list takes the line as text.
    const item = schemaNode(schema, 'listItem').create(
      null,
      schemaNode(schema, 'paragraph').create(null, schema.text(prefix)),
    );
    const before = record.lines.find(
      (each) => each.name !== undefined && order.indexOf(each.name) > rank,
    );
    at = before?.itemPos ?? record.listPos + record.list.nodeSize - 1;
    tr.insert(at, item);
    tr.setSelection(TextSelection.create(tr.doc, at + 2 + prefix.length));
    view.dispatch(tr.scrollIntoView());
    view.focus();
    return;
  }
  tr.setSelection(
    line.type.name === RECORD_CHOICE_NODE
      ? NodeSelection.create(tr.doc, at)
      : TextSelection.create(tr.doc, at + 1),
  );
  view.dispatch(tr.scrollIntoView());
  view.focus();
}

/**
 * Adds an empty line that names no field at the end of a record's list, or the list with it, with
 * the cursor in it (ADR 0148): what is typed there is a property of the author's, which the hint
 * Add property offers to the type.
 */
function addNewLine(view: EditorView, records: EditorRecords, headingPos: number): void {
  const { state } = view;
  const { schema } = state;
  const record = recordsOf(state.doc, records).find((each) => each.headingPos === headingPos);
  if (record === undefined) return;
  const tr = state.tr;
  if (record.list === undefined || record.listPos === undefined) {
    const at = headingPos + record.heading.nodeSize;
    const line = schemaNode(schema, RECORD_FIELD_NODE).create({ name: '', prefix: '' });
    tr.insert(at, schemaNode(schema, RECORD_FIELDS_NODE).create(null, line));
    tr.setSelection(TextSelection.create(tr.doc, at + 2));
  } else if (isFields(record.list)) {
    const at = record.listPos + record.list.nodeSize - 1;
    tr.insert(at, schemaNode(schema, RECORD_FIELD_NODE).create({ name: '', prefix: '' }));
    tr.setSelection(TextSelection.create(tr.doc, at + 1));
  } else {
    // A list that stays a list takes an empty item.
    const at = record.listPos + record.list.nodeSize - 1;
    const item = schemaNode(schema, 'listItem').create(
      null,
      schemaNode(schema, 'paragraph').create(),
    );
    tr.insert(at, item);
    tr.setSelection(TextSelection.create(tr.doc, at + 2));
  }
  view.dispatch(tr.scrollIntoView());
  view.focus();
}

/**
 * Puts the cursor in the value of a field of the record with this heading, whose line it adds when
 * there is none; false when there is no such record or field.
 */
export function fillField(
  view: EditorView,
  records: EditorRecords | undefined,
  at: { readonly heading: string; readonly field: string },
): boolean {
  const { doc } = view.state;
  const record = recordsOf(doc, records).find((each) => each.heading.attrs['id'] === at.heading);
  const field = record && listFields(record.of).find((each) => each.name === at.field);
  if (records === undefined || record === undefined || field === undefined) return false;
  const line = record.lines.find((each) => each.name === at.field);
  if (line === undefined) {
    addField(view, records, record.headingPos, field);
    return true;
  }
  const { tr } = view.state;
  tr.setSelection(
    line.item.type.name === RECORD_CHOICE_NODE
      ? NodeSelection.create(tr.doc, line.itemPos)
      : TextSelection.create(tr.doc, line.end),
  );
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/** Adds the line of + New property to the record at the cursor (ADR 0148); false without one. */
export function newPropertyLine(view: EditorView, records: EditorRecords | undefined): boolean {
  const record = recordAtCursor(view.state, records);
  if (records === undefined || record === undefined) return false;
  addNewLine(view, records, record.headingPos);
  return true;
}

/**
 * The offer under the list of the record at the cursor: the fields it does not have, and
 * + New property for one its type does not have (ADR 0148).
 */
function offer(state: EditorState, records: EditorRecords | undefined): Decoration | undefined {
  const record = recordAtCursor(state, records);
  if (records === undefined || record === undefined) return undefined;
  const have = new Set(record.lines.map((line) => line.name));
  const missing = listFields(record.of).filter((field) => !have.has(field.name));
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
      bar.setAttribute('aria-label', 'Properties to fill in');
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
      const own = owner.createElement('button');
      own.type = 'button';
      own.textContent = '+ New property';
      own.title = 'Add a line for a property of your own, written as "name: value".';
      own.disabled = !view.editable;
      own.addEventListener('mousedown', (event) => {
        event.preventDefault();
      });
      own.addEventListener('click', () => {
        addNewLine(view, records, headingPos);
      });
      bar.append(own);
      return bar;
    },
    {
      key: `record-offer-${record.of.recordType.name}-${String(headingPos)}-${missing.map((f) => f.name).join(',')}`,
      side: -1,
      ignoreSelection: true,
      stopEvent: () => true,
    },
  );
}

/** The line of fields at the selection: the line the cursor is in, or a selected chosen line. */
function lineAtSelection(state: EditorState): { pos: number; node: EditorNode } | undefined {
  const { selection } = state;
  if (selection instanceof NodeSelection && selection.node.type.name === RECORD_CHOICE_NODE) {
    return { pos: selection.from, node: selection.node };
  }
  const { $from } = selection;
  if ($from.parent.type.name !== RECORD_FIELD_NODE) return undefined;
  return { pos: $from.before(), node: $from.parent };
}

/**
 * Enter in a line of fields goes to the next line, or after the list, where a paragraph is made
 * if there is no text to go to. No line is added by typing (ADR 0118).
 */
export function enterInFields(state: EditorState, dispatch: (tr: Transaction) => void): boolean {
  const line = lineAtSelection(state);
  if (line === undefined) return false;
  const { doc } = state;
  const next = line.pos + line.node.nodeSize;
  const after = doc.nodeAt(next);
  const tr = state.tr;
  if (after !== null && after.type.name === RECORD_CHOICE_NODE) {
    tr.setSelection(NodeSelection.create(doc, next));
  } else if (after !== null) {
    tr.setSelection(TextSelection.create(doc, next + 1 + after.content.size));
  } else {
    const listEnd = next + 1;
    const block = doc.nodeAt(listEnd);
    if (block?.isTextblock !== true) {
      tr.insert(listEnd, schemaNode(state.schema, 'paragraph').create());
    }
    tr.setSelection(TextSelection.create(tr.doc, listEnd + 1));
  }
  dispatch(tr.scrollIntoView());
  return true;
}

/**
 * Backspace at the start of a line of fields and Delete at its end do not join it with the line
 * next to it, which would take its name; in an empty line they remove it (ADR 0137).
 */
export function deleteInFields(
  state: EditorState,
  dispatch: (tr: Transaction) => void,
  forward: boolean,
): boolean {
  const { selection } = state;
  const { $from } = selection;
  if (!selection.empty || $from.parent.type.name !== RECORD_FIELD_NODE) return false;
  const atEdge = forward
    ? $from.parentOffset === $from.parent.content.size
    : $from.parentOffset === 0;
  if (!atEdge) return false;
  if ($from.parent.content.size > 0) return true;
  const list = $from.node(-1);
  const from = list.childCount === 1 ? $from.before(-1) : $from.before();
  const to = list.childCount === 1 ? $from.after(-1) : $from.after();
  const tr = state.tr.delete(from, to);
  dispatch(
    tr.setSelection(Selection.near(tr.doc.resolve(Math.min(from, tr.doc.content.size)), -1)),
  );
  return true;
}

/** Text pasted into a line of fields goes in as one line of text, without marks or blocks. */
function pasteInFields(view: EditorView, slice: Slice): boolean {
  const line = lineAtSelection(view.state);
  if (line === undefined) return false;
  if (line.node.type.name === RECORD_CHOICE_NODE) return true;
  const text = slice.content.textBetween(0, slice.content.size, ' ', ' ').replace(/\s+/g, ' ');
  const { from, to } = view.state.selection;
  view.dispatch(view.state.tr.insertText(text, from, to).scrollIntoView());
  return true;
}

/** The positions of the headings of the records, which take the style `record-heading` (ADR 0126). */
export function recordHeadingPositions(
  doc: EditorNode,
  records: EditorRecords | undefined,
): ReadonlySet<number> {
  return new Set(recordsOf(doc, records).map((record) => record.headingPos));
}

/** A record in a section as the inspector shows it (B-356). */
export interface RecordView {
  /** The name of its record type. */
  readonly recordType: string;
  /** The name of its set, when a heading makes it a record (ADR 0176). */
  readonly set?: string;
  /** Its key: from the heading (ADR 0126) or its list; undefined when it has none. */
  readonly key?: string;
  /** Its title, the heading without the key. */
  readonly title: string;
  /** The field that the heading holds: `title`, or the one that the section names (ADR 0179). */
  readonly titleField: string;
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
function recordView(doc: EditorNode, record: RecordAt): RecordView {
  const { rule, recordType, set } = record.of;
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
    ...(set !== undefined ? { set } : {}),
    ...(key !== undefined ? { key } : {}),
    ...(group !== undefined ? { group } : {}),
    title: split?.title ?? text,
    titleField: titleField(rule),
    fields,
    unknown,
    body: after < record.end,
    ...(typeof id === 'string' && id !== '' ? { headingId: id } : {}),
    headingPos: record.headingPos,
  };
}

/** The records of the document, as the inspector shows them. */
export function recordViews(doc: EditorNode, records: EditorRecords): readonly RecordView[] {
  return recordsOf(doc, records).map((record) => recordView(doc, record));
}

/** The record that holds a position, from its heading to the end of its body. */
export function recordViewAt(
  doc: EditorNode,
  records: EditorRecords,
  pos: number,
): RecordView | undefined {
  const record = recordsOf(doc, records).find((each) => pos >= each.headingPos && pos < each.end);
  return record === undefined ? undefined : recordView(doc, record);
}

/**
 * Insert record: a heading and its list of fields, after the record at the cursor (ADR 0118), of
 * the type of the records at the cursor (ADR 0176). The
 * list is written as text, as in the file; the editor turns it into fields (ADR 0137).
 */
export function insertRecord(state: EditorState, records: EditorRecords): Transaction | string {
  const { heading, bulletList, listItem, paragraph } = state.schema.nodes;
  if (heading === undefined || bulletList === undefined || listItem === undefined) {
    return 'This editor has no headings or lists.';
  }
  if (paragraph === undefined) return 'This editor has no paragraphs.';
  const { doc } = state;
  const index = state.selection.$from.index(0);
  const part = recordPartAt(doc, records, index);
  if (part === undefined) return 'Put the cursor in a section that has properties.';
  const { rule, recordType: type } = part.of;
  // After the block of the cursor and what follows it, up to the next heading of the records'
  // level or above: the end of the record at the cursor, or before the first record that follows.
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
  const keys = new Set(part.of.keys ?? []);
  const inHeading = headingKey(rule) !== undefined && headingKey(rule) === keyField?.name;
  for (const record of recordsOf(doc, records)) {
    if (record.of.recordType !== type) continue;
    const split = inHeading ? splitRecordHeading(record.heading.textContent.trim()) : undefined;
    if (split !== undefined) keys.add(split.key);
    for (const line of record.lines) {
      if (line.name === keyField?.name && line.value !== '') keys.add(line.value);
    }
  }
  const lines = listFields(part.of).flatMap((field): string[] => {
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
  const tr = state.tr.insert(at, made);
  tr.setSelection(TextSelection.create(tr.doc, at + 1 + prefix.length));
  return tr.scrollIntoView();
}

const recordsKey = new PluginKey<DecorationSet>('stanza-record-sections');

export interface RecordSectionsOptions {
  /** The records in the sections of the document, if it can have them. */
  readonly records: () => EditorRecords | undefined;
  readonly stylesheet: () => Stylesheet;
  /** Opens a record where it is, for a key in a reference field (ADR 0142). */
  readonly openRecord?: (source: RecordSource) => void;
}

export const RecordSections = Extension.create<RecordSectionsOptions>({
  name: 'stanzaRecordSections',
  // Before the keys of the editor, which would split or join a line of fields.
  priority: 1000,
  addOptions: () => ({
    records: () => undefined,
    stylesheet: () => {
      throw new Error('RecordSections needs a stylesheet.');
    },
  }),
  addKeyboardShortcuts() {
    const run =
      (command: (state: EditorState, dispatch: (tr: Transaction) => void) => boolean) =>
      ({ editor }: { editor: { state: EditorState; view: EditorView } }) =>
        command(editor.state, (tr) => {
          editor.view.dispatch(tr);
        });
    return {
      Enter: run(enterInFields),
      Backspace: run((state, dispatch) => deleteInFields(state, dispatch, false)),
      Delete: run((state, dispatch) => deleteInFields(state, dispatch, true)),
    };
  },
  addProseMirrorPlugins() {
    const { records, stylesheet, openRecord } = this.options;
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
          nodeViews: { [RECORD_CHOICE_NODE]: choiceView() },
          handlePaste: (view, _event, slice) => pasteInFields(view, slice),
          handleDOMEvents: {
            mousedown: (_view, event) => openKeyLink(event, records(), openRecord),
          },
          // Text typed over a selected chosen line would have no line to go in.
          handleTextInput: (view) =>
            view.state.selection instanceof NodeSelection &&
            view.state.selection.node.type.name === RECORD_CHOICE_NODE,
          decorations: (state) => {
            const set = withoutKeyAtCursor(
              recordsKey.getState(state) ?? DecorationSet.empty,
              state,
            );
            const current = records();
            const record = recordAtCursor(state, current);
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
        // The lists of the records become fields, and fields that are no record's list a list.
        appendTransaction: (transactions, _old, state) => {
          const all = transactions.some((tr) => tr.getMeta(RECORDS_META) === true);
          const moved = transactions.some((tr) => tr.docChanged || tr.selectionSet);
          if (!all && !moved) return undefined;
          const tr = fieldsTransaction(state, records(), all);
          return tr;
        },
      }),
    ];
  },
});
