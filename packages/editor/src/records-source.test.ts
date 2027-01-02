// @vitest-environment jsdom
import { TextSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RecordType } from '@stanza/core';
import { parseDocument, parseStylesheet, serializeDocument } from '@stanza/format';
import { RECORD_FIELDS_CLASS, RECORD_LABEL_CLASS } from '@stanza/css';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { PROPERTY_NAME_CLASS, RECORD_OFFER_CLASS } from './new-property.js';
import type { EditorRecords } from './records-source.js';
import { COMMANDS_STYLESHEET, COMMANDS_STYLESHEET_TEXT } from './styles.testing.js';

/** Records under a heading that says so (ADR 0176), in a document of prose. */

const REQUIREMENT: RecordType = {
  name: 'requirement',
  label: 'Requirement',
  key: 'id',
  fields: [
    { name: 'id', label: 'ID', type: { kind: 'text' }, required: true, sequence: 'REQ-0' },
    { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
    {
      name: 'priority',
      label: 'Priority',
      type: { kind: 'choice', values: ['high', 'low'] },
      required: true,
    },
    { name: 'owner', label: 'Owner', type: { kind: 'text' }, required: false },
    { name: 'text', label: 'Text', type: { kind: 'rich-text' }, required: false },
  ],
};

const RISK: RecordType = {
  name: 'risk',
  label: 'Risk',
  fields: [
    { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
    {
      name: 'priority',
      label: 'Weight',
      type: { kind: 'choice', values: ['1', '2'] },
      required: false,
    },
  ],
};

const RECORDS: EditorRecords = {
  types: [REQUIREMENT, RISK],
  setKeys: (set) => (set === 'needs' ? ['REQ-7'] : []),
};

/** The stylesheet with numbers before the headings of the first three levels. */
const NUMBERED = COMMANDS_STYLESHEET_TEXT.replace(
  /( {2}heading-[123]: \{)/g,
  '$1 numbered: true, ',
);

const TEXT = `---
keimeno-format: 3
---

<!-- keimeno: #a000000001 -->
# Design note

<!-- keimeno: #a000000002 -->
## Background

<!-- keimeno: #a000000003 -->
### Why

<!-- keimeno: #a000000004 -->
- priority: high

<!-- keimeno: #a000000005 records="requirement" set="needs" -->
## Requirements

<!-- keimeno: #a000000006 -->
Agreed on 12 May.

<!-- keimeno: #a000000007 -->
### REQ-1: Single sign-on

<!-- keimeno: #a000000008 -->
- priority: high
- owner: Ann

<!-- keimeno: #a000000009 -->
A user signs in once.

<!-- keimeno: #a000000010 records="risk" -->
## Risks

<!-- keimeno: #a000000011 -->
### Late

<!-- keimeno: #a000000012 -->
- priority: 2

<!-- keimeno: #a000000013 -->
## Closing

<!-- keimeno: #a000000014 -->
### Next steps
`;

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

function open(records: EditorRecords = RECORDS): StanzaEditor {
  const parsed = parseDocument(TEXT);
  expect(parsed.diagnostics).toEqual([]);
  editor = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parsed.document,
    recordTypes: [REQUIREMENT, RISK],
    records,
    onNewProperty: () => ({ refused: 'Not here.' }),
  });
  return editor;
}

const text = (api: StanzaEditor): string => {
  const { document: back, diagnostics } = api.getDocument();
  if (back === undefined) throw new Error(JSON.stringify(diagnostics));
  return serializeDocument(back);
};

const all = (selector: string): HTMLElement[] => [
  ...element.querySelectorAll<HTMLElement>(selector),
];

const viewOf = (): EditorView =>
  (element.querySelector('.ProseMirror') as unknown as { editor: { view: EditorView } }).editor
    .view;

/** Puts the cursor at the start of the block with this text, and gives its position. */
function cursorIn(line: string): number {
  const view = viewOf();
  let found = -1;
  view.state.doc.descendants((node, pos) => {
    if (found < 0 && node.isTextblock && node.textContent === line) found = pos;
  });
  if (found < 0) throw new Error(`no block ${line}`);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, found + 1)));
  return found;
}

describe('records under a heading that says so (ADR 0176)', () => {
  it('are fields with the labels and the values of their own type, and the rest is prose', () => {
    const api = open();
    expect(all(`ul.${RECORD_FIELDS_CLASS}`)).toHaveLength(2);
    expect(all(`.${RECORD_LABEL_CLASS}`).map((label) => label.textContent)).toEqual([
      'Priority',
      'Owner',
      'Weight',
    ]);
    const options = all('select').map((select) => (select as HTMLSelectElement).textContent);
    expect(options).toEqual(['—highlow', '—12']);
    expect(
      api.getRecords().map(({ recordType, set, key, title }) => [recordType, set, key, title]),
    ).toEqual([
      ['requirement', 'needs', 'REQ-1', 'Single sign-on'],
      ['risk', 'risk', undefined, 'Late'],
    ]);
    expect(text(api)).toBe(TEXT);
  });

  it('are none while the types of the project are not known, and nothing is lost', () => {
    const api = open({});
    expect(all(`ul.${RECORD_FIELDS_CLASS}`)).toHaveLength(0);
    expect(text(api)).toBe(TEXT);
    api.setRecords(RECORDS);
    expect(all(`ul.${RECORD_FIELDS_CLASS}`)).toHaveLength(2);
    expect(text(api)).toBe(TEXT);
  });

  it('are none in a document whose type has records: its rule alone says what is one', () => {
    const api = open({ document: { rule: { type: 'risk', level: 2 }, recordType: RISK } });
    expect(api.getRecords().map((record) => record.title)).toEqual([
      'Background',
      'Requirements',
      'Risks',
      'Closing',
    ]);
  });

  it('offer the fields that the record at the cursor misses, and none in the prose', () => {
    const api = open();
    cursorIn('REQ-1: Single sign-on');
    expect(all(`.${RECORD_OFFER_CLASS} button`).map((button) => button.title)).toEqual([
      'Add a property',
    ]);
    expect(api.getRecordList()?.recordType.name).toBe('requirement');
    cursorIn('Late');
    expect(all(`.${RECORD_OFFER_CLASS} button`).map((button) => button.title)).toEqual([
      'Add a property',
    ]);
    cursorIn('Why');
    expect(all(`.${RECORD_OFFER_CLASS}`)).toHaveLength(0);
    expect(api.getRecordList()).toBeUndefined();
  });

  it('are inserted in the section at the cursor, with the next key of its set', () => {
    const api = open();
    cursorIn('A user signs in once.');
    expect(api.run({ type: 'insert-record', records: RECORDS }).ok).toBe(true);
    const written = text(api);
    expect(written).toMatch(
      /### REQ-8:\s*\n[^#]*- priority:\n[^#]*#\w+ records="risk" -->\n## Risks/,
    );
  });

  it('have no number in the path of the cursor, as in the document', () => {
    const numbered = parseStylesheet(NUMBERED);
    expect(numbered.diagnostics).toEqual([]);
    const api = open();
    api.setStylesheet(numbered.stylesheet);
    cursorIn('A user signs in once.');
    expect(api.getSelectionPath().map((level) => level.label)).toContain('§ REQ-1: Single sign-on');
    cursorIn('Next steps');
    expect(api.getSelectionPath().map((level) => level.label)).toContain('§ 1.4 Closing');
  });

  it('are filled in by their heading and field, on the line they have or a new one', () => {
    const api = open();
    expect(api.fillField({ heading: 'a000000007', field: 'owner' })).toBe(true);
    viewOf().dispatch(viewOf().state.tr.insertText(' Lee'));
    expect(text(api)).toContain('- owner: Ann Lee');
    expect(api.fillField({ heading: 'a000000007', field: 'nothing' })).toBe(false);
    expect(api.fillField({ heading: 'a000000003', field: 'priority' })).toBe(false);
    cursorIn('Late');
    expect(api.addPropertyLine()).toBe(true);
    expect(all(`.${PROPERTY_NAME_CLASS}`)).toHaveLength(1);
    cursorIn('Next steps');
    expect(api.addPropertyLine()).toBe(false);
  });

  it('are left out of the contents, as in the DOCX, till they are records no more', () => {
    const contents = TEXT.replace('## Closing', '## Closing\n\n```keimeno-toc\n```');
    const parsed = parseDocument(contents);
    const api = open();
    api.setStylesheet(parseStylesheet(NUMBERED).stylesheet);
    api.setDocument(parsed.document);
    const lines = (): (string | null)[] =>
      all('[class*="stanza-p-toc"], .stanza-block p').map((line) => line.textContent);
    expect(lines().join()).not.toContain('Single sign-on');
    expect(lines()).toContain('1.4 Closing');
    api.setRecords({});
    expect(lines()).toContain('1.2.1 REQ-1: Single sign-on');
  });

  it('are not inserted in the prose', () => {
    const api = open();
    cursorIn('Next steps');
    expect(api.run({ type: 'insert-record', records: RECORDS })).toMatchObject({
      ok: false,
      message: 'Put the cursor in a section that has properties.',
    });
    expect(text(api)).toBe(TEXT);
  });
});

describe('a heading that says so (ADR 0176)', () => {
  const heading = (api: StanzaEditor): string | undefined =>
    /<!-- keimeno: #\w+ (records="requirement"[^>]*) -->\n#+ Requirements/.exec(text(api))?.[1];

  it('keeps its record type when its level changes, with its section', () => {
    const api = open();
    cursorIn('Requirements');
    expect(api.run({ type: 'move-level', direction: 'in' }).ok).toBe(true);
    expect(heading(api)).toBe('records="requirement" set="needs"');
    expect(api.getRecords().map((record) => record.title)).toEqual(['Single sign-on', 'Late']);
    expect(api.run({ type: 'set-heading', level: 2 }).ok).toBe(true);
    expect(heading(api)).toBe('records="requirement" set="needs"');
  });

  it('loses it as a paragraph, and Undo gives it back with its fields', () => {
    const api = open();
    cursorIn('Requirements');
    expect(api.run({ type: 'set-paragraph' }).ok).toBe(true);
    expect(text(api)).not.toContain('records="requirement"');
    expect(text(api)).toContain('- priority: high');
    expect(all(`ul.${RECORD_FIELDS_CLASS}`)).toHaveLength(1);
    // Undo is VS Code's: it gives the editor the document as it was.
    api.setDocument(parseDocument(TEXT).document);
    expect(all(`ul.${RECORD_FIELDS_CLASS}`)).toHaveLength(2);
    expect(text(api)).toBe(TEXT);
  });

  it('keeps it on the part with its ID when it is split', () => {
    const api = open();
    const at = cursorIn('Requirements');
    const view = viewOf();
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at + 8)));
    view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    const written = text(api);
    expect(written).toContain('#a000000005 records="requirement" set="needs" -->\n## Require\n');
    expect(written.match(/records="requirement"/g)).toHaveLength(1);
  });

  it('is copied and pasted with its record type', () => {
    const api = open();
    const view = viewOf();
    const from = cursorIn('Requirements');
    const to = cursorIn('Risks');
    const { dom } = view.serializeForClipboard(view.state.doc.slice(from, to));
    const end = view.state.doc.content.size;
    view.dispatch(view.state.tr.insert(end, view.state.schema.node('paragraph')));
    view.dispatch(
      view.state.tr.setSelection(
        TextSelection.create(view.state.doc, view.state.doc.content.size - 1),
      ),
    );
    view.pasteHTML(dom.innerHTML, new Event('paste') as unknown as ClipboardEvent);
    const written = text(api);
    expect(written.match(/records="requirement" set="needs"/g)).toHaveLength(2);
    expect(written.match(/- priority: high\n- owner: Ann\n/g)).toHaveLength(2);
  });
});
