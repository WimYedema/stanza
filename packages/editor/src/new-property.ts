/**
 * The + at the properties of a section, and the row of a new property (ADR 0204). The + stands in
 * the left margin on the bottom edge of the properties of the section at the cursor, over the page,
 * and adds a property that the section does not have yet, or a new one. A new one starts as a row
 * with a field for its name in the column of the labels, which is no part of the document: leaving
 * the name makes the property for all sections of the type and adds its line, as one edit.
 */
import { Extension } from '@tiptap/core';
import { RECORD_FIELDS_CLASS, RECORD_LABEL_CLASS, tableClass } from '@stanza/css';
import { RESERVED_TABLE_STYLE, newFieldPlace, type Stylesheet } from '@stanza/core';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { FORM_INVALID_CLASS, FORM_REQUIRED_CLASS } from './forms.js';
import {
  RECORDS_META,
  addField,
  lineLook,
  listFields,
  recordAtCursor,
  recordsOf,
  type RecordAt,
} from './record-sections.js';
import type { EditorRecords } from './records-source.js';
import { RECORD_FIELD_NODE } from './schema.js';
import { OFFER_SIZE, OfferPlaces, placeIn } from './table-enter.js';

/** What holds the + of the section at the cursor. */
export const RECORD_OFFER_CLASS = 'stanza-record-offer';

/** The field for the name of a new property, in the column of the labels. */
export const PROPERTY_NAME_CLASS = 'stanza-property-name';

/** Why the name in that field cannot be one, where the value would be. */
export const PROPERTY_PROBLEM_CLASS = 'stanza-property-problem';

/** A property that the type of a section does not have, by the name its author gave it. */
export interface NewPropertyRequest {
  readonly recordType: string;
  /** The name as it was typed, which the editor shows. */
  readonly label: string;
  /** Its place among the fields of the type, from 0. */
  readonly place: number;
}

/** The field the property is in the type, which the records hold by now; or why there is none. */
export type NewPropertyAnswer = { readonly field: string } | { readonly refused: string };

/** What the + offers, for a menu at it. */
export interface PropertyMenuRequest {
  readonly anchor: HTMLElement;
  /** The properties of the type that the section does not have, in the order of the type. */
  readonly missing: readonly { readonly label: string; readonly required: boolean }[];
  /** Adds the missing property at this index, with the cursor in its value. */
  readonly fill: (index: number) => void;
  /** Adds the row of a new property, with the cursor in its name. */
  readonly add: () => void;
}

export interface NewPropertyOptions {
  readonly records: () => EditorRecords | undefined;
  readonly stylesheet: () => Stylesheet;
  /** Makes a property of the type; without it, only the properties of the type are offered. */
  readonly make?: (request: NewPropertyRequest) => NewPropertyAnswer;
  /** Opens the list of what the + offers; without it, the + adds a new property. */
  readonly menu?: (request: PropertyMenuRequest) => void;
}

interface NewPropertyState {
  /** The heading of the section whose new property is being named. */
  readonly naming: number | undefined;
  readonly drawn: DecorationSet;
}

const KEY = new PluginKey<NewPropertyState>('new-property');
/** The metas of this plugin: the heading whose new property is named from now on, or none. */
const naming = (headingPos: number | undefined) => ({ naming: headingPos });

/**
 * How long after the name lost the focus it counts as left: by then the editor has the cursor where
 * the author clicked, and a name that was only drawn again has the focus back.
 */
const LEFT_MS = 50;

const ADD_TITLE = 'Add a property';

const recordAt = (
  state: EditorState,
  records: EditorRecords | undefined,
  headingPos: number | undefined,
): RecordAt | undefined =>
  headingPos === undefined
    ? undefined
    : recordsOf(state.doc, records).find((each) => each.headingPos === headingPos);

/** The position after the list of a record, or after its heading when it has no list. */
const afterList = (record: RecordAt): number =>
  record.list !== undefined && record.listPos !== undefined
    ? record.listPos + record.list.nodeSize
    : record.headingPos + record.heading.nodeSize;

/** Shows the row of a new property under the record with this heading, with the cursor in it. */
function nameProperty(view: EditorView, headingPos: number): void {
  view.dispatch(view.state.tr.setMeta(KEY, naming(headingPos)));
  view.dom.querySelector<HTMLInputElement>(`.${PROPERTY_NAME_CLASS}`)?.focus();
}

/** + New property on the record at the cursor; false when there is none to add one to. */
export function newPropertyLine(view: EditorView, options: NewPropertyOptions): boolean {
  const record = recordAtCursor(view.state, options.records());
  if (record === undefined || options.make === undefined || !view.editable) return false;
  nameProperty(view, record.headingPos);
  return true;
}

/** The name and the value in what was typed or pasted for a name, `Reviewer` or `Reviewer: Ben`. */
function nameAndValue(text: string): { readonly label: string; readonly value: string } {
  const colon = text.indexOf(':');
  if (colon < 0) return { label: text.trim(), value: '' };
  return { label: text.slice(0, colon).trim(), value: text.slice(colon + 1).trim() };
}

/**
 * Makes the property that the row names and replaces the row with its line; why it cannot be made,
 * when it cannot. `into` puts the cursor in the value, else it stays where the author went.
 */
function makeProperty(
  view: EditorView,
  options: NewPropertyOptions,
  typed: { readonly label: string; readonly value: string },
  into: boolean,
): string | undefined {
  const named = (): RecordAt | undefined =>
    recordAt(view.state, options.records(), KEY.getState(view.state)?.naming);
  const before = named();
  if (before === undefined) return 'The section is not there any more.';
  const { recordType } = before.of;
  const names = before.lines.map((line) => line.name ?? '');
  // Without a line to go by, it is the last of the list, before the text.
  const last = listFields(before.of).at(-1);
  const place = before.lines.some((line) => line.name !== undefined)
    ? newFieldPlace(recordType, names, names.length)
    : last === undefined
      ? recordType.fields.length
      : recordType.fields.indexOf(last) + 1;
  const answer = options.make?.({
    recordType: recordType.name,
    label: typed.label,
    place,
  });
  if (answer === undefined) return 'A property cannot be made here.';
  if ('refused' in answer) return answer.refused;
  // The records have the property by now.
  const record = named();
  const records = options.records();
  const field = record && listFields(record.of).find((each) => each.name === answer.field);
  if (record === undefined || records === undefined || field === undefined) {
    return `The heading or the text of the section gives its ${typed.label}.`;
  }
  if (record.lines.some((line) => line.name === field.name)) {
    return `${field.label} is in the list already.`;
  }
  addField(view, records, record.headingPos, field, {
    value: typed.value,
    stay: !into,
    meta: [KEY, naming(undefined)],
  });
  return undefined;
}

/**
 * The row of a new property: a field for the name where the labels are, and no value yet. It is
 * made once for a property, and drawn again with what is typed in it as the document changes.
 */
interface NameRow {
  readonly line: HTMLElement;
  readonly input: HTMLInputElement;
  /** Whether the name had the cursor when the row was drawn again, which takes it away. */
  refocus: boolean;
}

function makeRow(view: EditorView, options: NewPropertyOptions, record: RecordAt): NameRow {
  const owner = view.dom.ownerDocument;
  const look = lineLook(options.stylesheet(), record.of.recordType);
  const line = owner.createElement('li');
  line.className = look.class;
  // The security policy of the page refuses a style attribute.
  line.style.cssText = look.style;
  const label = owner.createElement('span');
  label.className = RECORD_LABEL_CLASS;
  const input = owner.createElement('input');
  input.type = 'text';
  input.className = PROPERTY_NAME_CLASS;
  input.placeholder = 'Name';
  input.setAttribute('aria-label', 'Name of the new property');
  input.title = `Name the property. Every ${record.of.recordType.label} gets it.`;
  const title = input.title;
  label.append(input);
  line.append(label);

  let done = false;
  const close = (back: boolean): void => {
    done = true;
    view.dispatch(view.state.tr.setMeta(KEY, naming(undefined)));
    if (back) view.focus();
  };
  const finish = (into: boolean): void => {
    if (done) return;
    const typed = nameAndValue(input.value);
    if (typed.label === '') {
      close(into);
      return;
    }
    // Adding the line takes the row away, and the focus with it.
    done = true;
    const refused = makeProperty(view, options, typed, into);
    if (refused === undefined) return;
    done = false;
    input.title = refused;
    input.setAttribute('aria-invalid', 'true');
    line.classList.add(FORM_INVALID_CLASS);
    problem.textContent = refused;
  };
  const problem = owner.createElement('span');
  problem.className = PROPERTY_PROBLEM_CLASS;
  problem.setAttribute('role', 'status');
  line.append(problem);
  input.addEventListener('input', () => {
    input.title = title;
    input.removeAttribute('aria-invalid');
    line.classList.remove(FORM_INVALID_CLASS);
    problem.textContent = '';
    // A colon ends the name, as it does in the file.
    if (input.value.includes(':') && nameAndValue(input.value).label !== '') finish(true);
  });
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === 'Enter' || (event.key === 'Tab' && !event.shiftKey)) {
      event.preventDefault();
      finish(true);
    }
  });
  const left = (): void => {
    setTimeout(() => {
      if (done || owner.activeElement === input || !input.isConnected) return;
      if (owner.hasFocus()) finish(false);
      // Another window has the focus: a name half typed waits till the author is back.
      else owner.defaultView?.addEventListener('focus', left, { once: true });
    }, LEFT_MS);
  };
  input.addEventListener('blur', left);
  return { line, input, refocus: false };
}

/** The round + of the section at the cursor. */
function addButton(view: EditorView, options: NewPropertyOptions, record: RecordAt): HTMLElement {
  const owner = view.dom.ownerDocument;
  const missing = missingOf(record);
  const bar = owner.createElement('div');
  bar.className = RECORD_OFFER_CLASS;
  bar.contentEditable = 'false';
  const button = owner.createElement('button');
  button.type = 'button';
  button.textContent = '+';
  const required = missing.filter((field) => field.required).map((field) => field.label);
  const title =
    required.length === 0
      ? ADD_TITLE
      : `${ADD_TITLE}. Required and not there yet: ${required.join(', ')}.`;
  button.title = title;
  button.setAttribute('aria-label', title);
  button.disabled = !view.editable;
  if (required.length > 0) button.classList.add(FORM_REQUIRED_CLASS);
  const { menu } = options;
  const opens = missing.length > 0 && menu !== undefined;
  if (opens) button.setAttribute('aria-haspopup', 'menu');
  button.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });
  button.addEventListener('click', () => {
    if (!opens) {
      newPropertyLine(view, options);
      return;
    }
    menu({
      anchor: button,
      missing: missing.map((field) => ({ label: field.label, required: field.required })),
      fill: (index) => {
        const records = options.records();
        const at = recordAtCursor(view.state, records);
        const field = missing[index];
        if (records === undefined || at === undefined || field === undefined) return;
        addField(view, records, at.headingPos, field);
      },
      add: () => {
        newPropertyLine(view, options);
      },
    });
  });
  bar.append(button);
  return bar;
}

/** The properties of its type that a record has no line for. */
const missingOf = (record: RecordAt) => {
  const have = new Set(record.lines.map((line) => line.name));
  return listFields(record.of).filter((field) => !have.has(field.name));
};

/** The row of the new property, or else the + of the section at the cursor. */
function draw(
  state: EditorState,
  options: NewPropertyOptions,
  named: RecordAt | undefined,
  rowOf: (view: EditorView, record: RecordAt) => HTMLElement,
): DecorationSet {
  if (named !== undefined) {
    const { list, listPos } = named;
    const inList = list !== undefined && listPos !== undefined;
    return DecorationSet.create(state.doc, [
      Decoration.widget(
        inList ? listPos + list.nodeSize - 1 : afterList(named),
        (view) => {
          const row = rowOf(view, named);
          if (inList) return row;
          // The first property of a section: the list that its line will be in.
          const made = view.dom.ownerDocument.createElement('ul');
          made.className = `${RECORD_FIELDS_CLASS} ${tableClass(RESERVED_TABLE_STYLE)}`;
          made.append(row);
          return made;
        },
        // One key, so that the row stays as it is when the document changes.
        { key: 'property-name', side: 1, ignoreSelection: true, stopEvent: () => true },
      ),
    ]);
  }
  const record = recordAtCursor(state, options.records());
  if (record === undefined) return DecorationSet.empty;
  const missing = missingOf(record);
  if (missing.length === 0 && options.make === undefined) return DecorationSet.empty;
  return DecorationSet.create(state.doc, [
    Decoration.widget(afterList(record), (view) => addButton(view, options, record), {
      key: `record-offer-${record.of.recordType.name}-${missing.map((f) => `${f.name}${f.required ? '!' : ''}`).join(',')}`,
      side: -1,
      ignoreSelection: true,
      stopEvent: () => true,
    }),
  ]);
}

/** The block that the + stands at: the properties of the section at the cursor, or its heading. */
function offerOwner(state: EditorState, options: NewPropertyOptions): number | undefined {
  const record = recordAtCursor(state, options.records());
  return record?.listPos ?? record?.headingPos;
}

/** Puts the + in the left margin on the bottom edge of the properties, as that of a table row. */
function place(view: EditorView, block: HTMLElement): void {
  const button = view.dom.querySelector<HTMLElement>(`.${RECORD_OFFER_CLASS} button`);
  if (button === null) return;
  const { left, top } = placeIn(block, button.parentElement?.offsetParent ?? null);
  button.style.left = `${String(Math.round(left - 10 - OFFER_SIZE))}px`;
  button.style.top = `${String(Math.round(top + block.offsetHeight - 6))}px`;
}

export const NewProperty = Extension.create<NewPropertyOptions>({
  name: 'stanzaNewProperty',
  addOptions: () => ({
    records: () => undefined,
    stylesheet: () => {
      throw new Error('NewProperty needs a stylesheet.');
    },
  }),
  addProseMirrorPlugins() {
    const { options } = this;
    let row: NameRow | undefined;
    const rowOf = (view: EditorView, record: RecordAt): HTMLElement => {
      row ??= makeRow(view, options, record);
      row.refocus = view.dom.ownerDocument.activeElement === row.input;
      return row.line;
    };
    const next = (state: EditorState, record: RecordAt | undefined): NewPropertyState => ({
      naming: record?.headingPos,
      drawn: draw(state, options, record, rowOf),
    });
    return [
      new Plugin<NewPropertyState>({
        key: KEY,
        state: {
          init: (_config, state) => next(state, undefined),
          apply: (tr, old, before, state) => {
            const meta = tr.getMeta(KEY) as ReturnType<typeof naming> | undefined;
            const again = tr.docChanged || tr.selectionSet || tr.getMeta(RECORDS_META) === true;
            if (meta === undefined && !again) return old;
            const records = options.records();
            if (meta !== undefined) {
              row = undefined;
              return next(state, recordAt(state, records, meta.naming));
            }
            if (old.naming === undefined) return next(state, undefined);
            const at = tr.mapping.mapResult(old.naming, 1);
            if (!at.deletedAfter) return next(state, recordAt(state, records, at.pos));
            // A text from outside replaces every block: the section has its ID.
            const id: unknown = before.doc.nodeAt(old.naming)?.attrs['id'];
            const same = (each: RecordAt): boolean => each.heading.attrs['id'] === id;
            return next(
              state,
              typeof id === 'string' ? recordsOf(state.doc, records).find(same) : undefined,
            );
          },
        },
        props: {
          decorations: (state) => KEY.getState(state)?.drawn,
          // The space that a habit types after the colon of a name is no part of the value.
          handleTextInput: (view, _from, _to, text) => {
            const { $from, empty } = view.state.selection;
            const line = $from.parent;
            return (
              text === ' ' &&
              empty &&
              line.type.name === RECORD_FIELD_NODE &&
              line.attrs['name'] !== '' &&
              line.content.size === 0
            );
          },
        },
        view: (view) => {
          const places = new OfferPlaces(view, (state) => offerOwner(state, options), place);
          return {
            update: () => {
              places.update();
              if (row?.refocus !== true) return;
              row.refocus = false;
              row.input.focus();
            },
            destroy: () => {
              places.destroy();
            },
          };
        },
      }),
    ];
  },
});
