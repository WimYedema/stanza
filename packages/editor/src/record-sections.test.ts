// @vitest-environment jsdom
import { getSchema } from '@tiptap/core';
import { EditorState } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RECORD_HEADING_STYLE, type RecordType } from '@stanza/core';
import { parseDocument, parseStylesheet, serializeDocument } from '@stanza/format';
import { RECORD_FIELDS_CLASS, RECORD_LABEL_CLASS, paragraphClass } from '@stanza/css';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { FORM_ACTIVE_CLASS, FORM_INVALID_CLASS, FORM_REQUIRED_CLASS } from './forms.js';
import { toEditorContent } from './convert.js';
import {
  RECORD_FIELDS_STRUCTURE,
  RECORD_NAME_CLASS,
  RECORD_OFFER_CLASS,
  keepsRecordFields,
  type EditorRecords,
} from './record-sections.js';
import { schemaExtensions } from './schema.js';
import { COMMANDS_STYLESHEET, COMMANDS_STYLESHEET_TEXT } from './styles.testing.js';

const ITEM: RecordType = {
  name: 'backlog-item',
  label: 'Backlog item',
  key: 'number',
  fields: [
    { name: 'number', label: 'Number', type: { kind: 'text' }, required: true, sequence: '0' },
    { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
    {
      name: 'size',
      label: 'Size',
      type: { kind: 'choice', values: ['S', 'M', 'L'] },
      required: true,
    },
    { name: 'theme', label: 'Theme', type: { kind: 'text' }, required: false },
    { name: 'estimate', label: 'Estimate', type: { kind: 'number' }, required: false },
    { name: 'text', label: 'Text', type: { kind: 'rich-text' }, required: false },
  ],
};

const RECORDS: EditorRecords = {
  rule: { type: 'backlog-item', level: 2, body: 'text', group: { level: 1, field: 'theme' } },
  recordType: ITEM,
  named: ['Notes'],
  keys: ['7', '12'],
};

const FRONT = '---\nstanza-format: 1\n---\n\n';

const BODY = [
  '<!-- stanza: #a000000001 -->',
  '# Editor',
  '',
  '<!-- stanza: #a000000002 -->',
  '## First item',
  '',
  '<!-- stanza: #a000000003 -->',
  '- number: 3',
  '- size: M',
  '- estimate: many',
  '',
  '<!-- stanza: #a000000004 -->',
  'The text of the first item.',
  '',
  '<!-- stanza: #a000000005 -->',
  '## Second item',
  '',
  '<!-- stanza: #a000000006 -->',
  '- number: 4',
  '- size:',
  '',
  '<!-- stanza: #a000000007 -->',
  '## Notes',
  '',
  '<!-- stanza: #a000000008 -->',
  '- a list that is no record',
  '',
].join('\n');

let element: HTMLElement;
let editor: StanzaEditor | undefined;

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
});

afterEach(() => {
  editor?.destroy();
  editor = undefined;
  element.remove();
});

function open(body = BODY, records: EditorRecords | null = RECORDS): StanzaEditor {
  const parsed = parseDocument(`${FRONT}${body}`);
  expect(parsed.diagnostics).toEqual([]);
  editor = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parsed.document,
    recordTypes: [ITEM],
    ...(records !== null ? { records } : {}),
  });
  return editor;
}

const text = (api: StanzaEditor): string => {
  const { document: back } = api.getDocument();
  if (back === undefined) throw new Error('no document');
  return serializeDocument(back);
};

const all = (selector: string): HTMLElement[] => [
  ...element.querySelectorAll<HTMLElement>(selector),
];

/** The position of the first character of a paragraph with this text in the editor. */
function lineStart(api: StanzaEditor, line: string): number {
  for (let pos = 0; pos < 2000; pos += 1) {
    if (api.textAt(pos) === line) return pos + 1;
  }
  throw new Error(`no line ${line}`);
}

describe('records in sections in the editor (ADR 0118)', () => {
  it('draws the lists of the records with labels, and leaves other lists alone', () => {
    open();
    const lists = all(`ul.${RECORD_FIELDS_CLASS}`);
    expect(lists).toHaveLength(2);
    expect(all(`.${RECORD_LABEL_CLASS}`).map((label) => label.textContent)).toEqual([
      'Number',
      'Size',
      'Estimate',
      'Number',
      'Size',
    ]);
    expect(all(`.${RECORD_NAME_CLASS}`).map((name) => name.textContent)).toEqual([
      'number: ',
      'size: M',
      'estimate: ',
      'number: ',
      'size:',
    ]);
    expect(element.querySelectorAll('ul')).toHaveLength(3);
  });

  it('marks a value that does not fit and a required field that is empty', () => {
    open();
    const items = all(`ul.${RECORD_FIELDS_CLASS} > li`);
    expect(items[2]?.classList.contains(FORM_INVALID_CLASS)).toBe(true);
    expect(items[4]?.classList.contains(FORM_REQUIRED_CLASS)).toBe(true);
    expect(items[4]?.title).toBe('Size is required.');
    expect(items[0]?.classList.contains(FORM_INVALID_CLASS)).toBe(false);
  });

  it('marks a line that is no field, and a field the heading gives', () => {
    open(
      [
        '<!-- stanza: #a000000002 -->',
        '## Item',
        '',
        '<!-- stanza: #a000000003 -->',
        '- colour: blue',
        '- title: Item',
        '- just text',
        '',
      ].join('\n'),
    );
    const items = all(`ul.${RECORD_FIELDS_CLASS} > li`);
    expect(items.map((item) => item.title)).toEqual([
      '"colour" is no field of backlog-item.',
      'The field title is not written in the list; the heading gives it.',
      'A line of the fields is "name: value".',
    ]);
    expect(all(`.${RECORD_LABEL_CLASS}`)).toHaveLength(0);
  });

  it('chooses a choice from its values', () => {
    const api = open();
    const [first, second] = all('select') as HTMLSelectElement[];
    expect([...(first?.options ?? [])].map((each) => each.value)).toEqual(['', 'S', 'M', 'L']);
    expect(first?.value).toBe('M');
    expect(second?.value).toBe('');
    if (second === undefined) throw new Error('no select');
    second.value = 'L';
    second.dispatchEvent(new Event('change'));
    expect(text(api)).toContain('- number: 4\n- size: L\n');
  });

  it('enables a choice drawn while the editor was read-only, once it becomes editable (B-381)', () => {
    const parsed = parseDocument(`${FRONT}${BODY}`);
    editor = createStanzaEditor({
      element,
      stylesheet: COMMANDS_STYLESHEET.stylesheet,
      document: parsed.document,
      recordTypes: [ITEM],
      records: RECORDS,
      editable: false,
    });
    const selects = (): HTMLSelectElement[] => all('select') as HTMLSelectElement[];
    expect(selects().length).toBeGreaterThan(0);
    expect(selects().every((select) => select.disabled)).toBe(true);
    editor.setEditable(true);
    expect(selects().every((select) => !select.disabled)).toBe(true);
    expect(all('button').every((button) => !(button as HTMLButtonElement).disabled)).toBe(true);
  });

  it('keeps a value chosen with a list from typing, but not from the list (B-394)', () => {
    const api = open();
    const { view } = (
      element.querySelector('.ProseMirror') as unknown as { editor: { view: EditorView } }
    ).editor;
    // Typed as the view types: the props may take the text, else it is inserted.
    const typeAt = (pos: number): void => {
      const taken = view.someProp('handleTextInput', (handle) =>
        handle(view, pos, pos, 'x', () => view.state.tr.insertText('x', pos)),
      );
      if (taken !== true) view.dispatch(view.state.tr.insertText('x', pos));
    };
    const end = lineStart(api, 'size: M') + 'size: M'.length + 1;
    typeAt(end);
    expect(text(api)).toContain('- size: M\n');
    // A value that is typed, not chosen, still takes the letter.
    const estimate = lineStart(api, 'estimate: many') + 'estimate: many'.length + 1;
    typeAt(estimate);
    expect(text(api)).toContain('- estimate: manyx\n');
    const [first] = all('select') as HTMLSelectElement[];
    if (first === undefined) throw new Error('no select');
    first.value = 'L';
    first.dispatchEvent(new Event('change'));
    expect(text(api)).toContain('- size: L\n');
  });

  it('keeps the names: a value may be typed, a name not, and no line is added', () => {
    const parsed = parseDocument(`${FRONT}${BODY}`);
    const schema = getSchema(schemaExtensions());
    const doc = schema.nodeFromJSON(toEditorContent(parsed.document));
    const state = EditorState.create({ doc });
    let start = -1;
    doc.descendants((node, pos) => {
      if (start < 0 && node.isText && node.text === 'number: 3') start = pos;
    });
    const end = start + 'number: 3'.length;
    expect(keepsRecordFields(state.tr.insertText('1', end), RECORDS)).toBe(true);
    expect(keepsRecordFields(state.tr.insertText('x', start), RECORDS)).toBe(false);
    expect(keepsRecordFields(state.tr.delete(end - 2, end - 1), RECORDS)).toBe(false);
    expect(keepsRecordFields(state.tr.split(end, 2), RECORDS)).toBe(false);
    expect(
      keepsRecordFields(state.tr.split(end, 2).setMeta(RECORD_FIELDS_STRUCTURE, true), RECORDS),
    ).toBe(true);
    expect(keepsRecordFields(state.tr.insertText('x', start), undefined)).toBe(true);
    // A line can go as a whole.
    const item = state.doc.resolve(start).before(2);
    const size = state.doc.nodeAt(item)?.nodeSize ?? 0;
    expect(keepsRecordFields(state.tr.delete(item, item + size), RECORDS)).toBe(true);
  });

  it('offers the fields the record at the cursor does not have, and adds one in order', () => {
    const api = open();
    expect(all(`.${RECORD_OFFER_CLASS}`)).toHaveLength(0);
    api.selectAt(lineStart(api, 'number: 4') + 'number: 4'.length);
    expect(all(`ul.${RECORD_FIELDS_CLASS}`)[1]?.classList.contains(FORM_ACTIVE_CLASS)).toBe(true);
    const buttons = all(`.${RECORD_OFFER_CLASS} button`);
    expect(buttons.map((button) => button.textContent)).toEqual(['+ Estimate']);
    buttons[0]?.click();
    expect(text(api)).toContain('- number: 4\n- size:\n- estimate:\n');
  });

  it('inserts a record after the one at the cursor, with the next number', () => {
    const api = open();
    api.selectAt(lineStart(api, 'The text of the first item.'));
    expect(api.run({ type: 'insert-record', records: RECORDS }).ok).toBe(true);
    const written = text(api);
    const at = written.indexOf('- number: 13\n- size:\n');
    expect(at).toBeGreaterThan(written.indexOf('The text of the first item.'));
    expect(at).toBeLessThan(written.indexOf('## Second item'));
  });

  it('inserts a record with the next key in its heading, when the heading holds the key (ADR 0126)', () => {
    const keyed: EditorRecords = {
      ...RECORDS,
      recordType: {
        ...ITEM,
        fields: ITEM.fields.map((field) =>
          field.name === 'number' ? { ...field, sequence: 'B-0' } : field,
        ),
      },
      rule: { ...RECORDS.rule, heading: '{number}: {title}' },
      keys: ['B-7'],
    };
    const body = BODY.replace(
      '## First item\n\n<!-- stanza: #a000000003 -->\n- number: 3\n',
      '## B-12: First item\n\n<!-- stanza: #a000000003 -->\n',
    );
    const api = open(body, keyed);
    api.selectAt(lineStart(api, 'The text of the first item.'));
    expect(api.run({ type: 'insert-record', records: keyed }).ok).toBe(true);
    const written = text(api);
    expect(written).toContain('## B-13:');
    expect(written).not.toContain('- number: B-13');
  });

  it('gives the headings of records the style record-heading, and other headings theirs (ADR 0126)', () => {
    open();
    const classes = all('h1, h2').map((heading) => [heading.textContent, heading.className]);
    const recordClass = paragraphClass(RECORD_HEADING_STYLE);
    expect(classes.find(([text]) => text?.includes('First item'))?.[1]).toContain(recordClass);
    expect(classes.find(([text]) => text?.includes('Notes'))?.[1]).not.toContain(recordClass);
    expect(classes.find(([text]) => text?.includes('Editor'))?.[1]).not.toContain(recordClass);
  });

  it('allows the marks of record-heading in a record heading, not those of its level (B-362)', () => {
    const stylesheet = parseStylesheet(
      COMMANDS_STYLESHEET_TEXT.replace(
        '  heading-6: {}\n',
        '  heading-6: {}\n  record-heading: { based-on: body, variants: { strong: false } }\n',
      ),
    ).stylesheet;
    const api = open();
    api.setStylesheet(stylesheet);
    api.setPosition({ block: 1, offset: 2 });
    expect(api.getContext().textStyle).toBe(RECORD_HEADING_STYLE);
    expect(api.getContext().marks.strong.allowed).toBe(false);
    expect(api.run({ type: 'toggle-mark', mark: 'strong' }).ok).toBe(false);
    // A named section at the level of the records is no record: its heading has its level's style.
    api.setPosition({ block: 6, offset: 2 });
    expect(api.getContext().textStyle).toBe('heading-2');
    expect(api.getContext().marks.strong.allowed).toBe(true);
  });

  it('draws nothing in a document whose type has no records', () => {
    open(BODY, null);
    expect(all(`.${RECORD_LABEL_CLASS}`)).toHaveLength(0);
    expect(all(`ul.${RECORD_FIELDS_CLASS}`)).toHaveLength(0);
  });
});
