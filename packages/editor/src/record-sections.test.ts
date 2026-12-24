// @vitest-environment jsdom
import { NodeSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RECORD_HEADING_STYLE, type RecordType } from '@stanza/core';
import { parseDocument, parseStylesheet, serializeDocument } from '@stanza/format';
import { RECORD_FIELDS_CLASS, RECORD_LABEL_CLASS, paragraphClass } from '@stanza/css';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { FORM_ACTIVE_CLASS, FORM_INVALID_CLASS, FORM_REQUIRED_CLASS } from './forms.js';
import {
  RECORD_LINK_CLASS,
  RECORD_NEW_LINE_CLASS,
  RECORD_OFFER_CLASS,
  type EditorRecords,
  type RecordList,
} from './record-sections.js';
import { shownHints } from './hints.js';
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

const LIST: RecordList = {
  rule: { type: 'backlog-item', level: 2, body: 'text', group: { level: 1, field: 'theme' } },
  recordType: ITEM,
  named: ['Notes'],
  keys: ['7', '12'],
};

const RECORDS: EditorRecords = { document: LIST };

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

const viewOf = (): EditorView =>
  (element.querySelector('.ProseMirror') as unknown as { editor: { view: EditorView } }).editor
    .view;

/** The position of the nth line of fields with this name, '' for a line that names no field. */
function linePos(name: string, nth = 0): number {
  const found: number[] = [];
  viewOf().state.doc.descendants((node, pos) => {
    if (node.type.name.startsWith('record') && node.attrs['name'] === name) found.push(pos);
  });
  const pos = found[nth];
  if (pos === undefined) throw new Error(`no line ${name}`);
  return pos;
}

const lineNode = (name: string) => viewOf().state.doc.nodeAt(linePos(name));

const key = (name: string): void => {
  element
    .querySelector('.ProseMirror')
    ?.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
};

describe('records in sections in the editor (ADR 0118)', () => {
  it('draws the lists of the records with labels, and leaves other lists alone', () => {
    const api = open();
    const lists = all(`ul.${RECORD_FIELDS_CLASS}`);
    expect(lists).toHaveLength(2);
    expect(all(`.${RECORD_LABEL_CLASS}`).map((label) => label.textContent)).toEqual([
      'Number',
      'Size',
      'Estimate',
      'Number',
      'Size',
    ]);
    // A line holds its value; its name is the line's own, and a chosen value has no text at all.
    expect(
      all(`ul.${RECORD_FIELDS_CLASS} > li`).map((line) => line.dataset['stanzaField']),
    ).toEqual(['number', 'size', 'estimate', 'number', 'size']);
    expect(lineNode('estimate')?.textContent).toBe('many');
    expect(lineNode('size')?.type.name).toBe('recordChoice');
    expect(lineNode('size')?.content.size).toBe(0);
    // The file is written as it was.
    expect(text(api)).toContain('- number: 3\n- size: M\n- estimate: many\n');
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
      '"colour" is not a property of Backlog item.',
      'The field title is not written in the list; the heading gives it.',
      'A property is written "name: value".',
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

  it('keeps a chosen value out of reach of typing: the line holds no text (ADR 0137)', () => {
    const api = open();
    const view = viewOf();
    const size = linePos('size');
    // Typed over the selected line, nothing is made up to hold the text.
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, size)));
    // Typed as the view types: the props may take the text, else it is inserted.
    const taken = view.someProp('handleTextInput', (handle) =>
      handle(view, size, size + 1, 'x', () => view.state.tr.insertText('x')),
    );
    if (taken !== true) view.dispatch(view.state.tr.insertText('x'));
    expect(text(api)).toContain('- size: M\n');
    const [first] = all('select') as HTMLSelectElement[];
    if (first === undefined) throw new Error('no select');
    first.value = 'L';
    first.dispatchEvent(new Event('change'));
    expect(text(api)).toContain('- size: L\n');
  });

  it('keeps the names: a value may be typed, a name not, and no line is added (ADR 0137)', () => {
    const api = open();
    const view = viewOf();
    const number = linePos('number');
    // At the start of the line is the start of the value.
    api.selectAt(number + 1);
    view.dispatch(view.state.tr.insertText('1'));
    expect(text(api)).toContain('- number: 13\n');
    // Backspace there does not join the line with the heading or another line.
    key('Backspace');
    expect(text(api)).toContain('## First item\n\n<!-- stanza: #a000000003 -->\n- number: 13\n');
    // Enter goes to the next line and adds none.
    key('Enter');
    expect(text(api)).toContain('- number: 13\n- size: M\n- estimate: many\n\n');
    expect(view.state.selection).toBeInstanceOf(NodeSelection);
    // Delete at the end of a value does not take the next line.
    api.selectAt(linePos('estimate') + 1 + 'many'.length);
    key('Delete');
    expect(text(api)).toContain('- estimate: many\n\n<!-- stanza: #a000000004 -->\nThe text');
    // Enter in the last line goes to the text after the list.
    key('Enter');
    expect(view.state.selection.$from.parent.textContent).toBe('The text of the first item.');
    // Pasted lines go into a value as one line of text.
    api.selectAt(linePos('estimate') + 1);
    view.pasteHTML('<p>one</p><p>two</p>', new Event('paste') as unknown as ClipboardEvent);
    expect(text(api)).toContain('- estimate: one twomany\n\n');
  });

  it('copies a record with the names of its fields, and a value without its name (B-468)', () => {
    /** The document with what is between two places copied to the end of its last line. */
    const copied = (from: (api: StanzaEditor) => number, to: (api: StanzaEditor) => number) => {
      editor?.destroy();
      const api = open(`${BODY}\nLast.\n`);
      const view = viewOf();
      const { dom } = view.serializeForClipboard(view.state.doc.slice(from(api), to(api)));
      api.selectAt(lineStart(api, 'Last.') + 'Last.'.length);
      view.pasteHTML(dom.innerHTML, new Event('paste') as unknown as ClipboardEvent);
      return text(api);
    };
    const start = (): number => linePos('estimate') + 1;
    const end = (): number => start() + 'many'.length;
    expect(copied(start, end)).toContain('\nLast.many\n');
    // From the first value to the last: the first goes into the text at the cursor, with its name.
    expect(copied(() => linePos('number') + 1, end)).toContain(
      '\nLast.number: 3\n\n- size: M\n- estimate: many\n',
    );
    const record = copied(
      (api) => lineStart(api, 'First item') - 1,
      (api) => lineStart(api, 'Second item') - 1,
    );
    expect(record.match(/- number: 3\n- size: M\n- estimate: many\n/g)).toHaveLength(2);
  });

  it('removes an empty line with Backspace, and the list with its last line (ADR 0137)', () => {
    const api = open();
    const view = viewOf();
    const number = linePos('number', 1);
    // Its value deleted, the line is empty; Backspace then removes it.
    view.dispatch(view.state.tr.delete(number + 1, number + 2));
    api.selectAt(number + 1);
    key('Backspace');
    expect(text(api)).toContain('## Second item\n\n<!-- stanza: #a000000006 -->\n- size:\n');
  });

  it('turns a line typed into a field into one when the cursor leaves it, and keeps a list a list', () => {
    const api = open(
      [
        '<!-- stanza: #a000000002 -->',
        '## Item',
        '',
        '<!-- stanza: #a000000003 -->',
        '- numbr: 9',
        '',
        'Text.',
        '',
      ].join('\n'),
    );
    const view = viewOf();
    const line = linePos('');
    expect(view.state.doc.nodeAt(line)?.textContent).toBe('numbr: 9');
    // Put right, the line is a field once the cursor is elsewhere.
    api.selectAt(line + 1 + 'numb'.length);
    view.dispatch(view.state.tr.insertText('e'));
    expect(view.state.doc.nodeAt(line)?.attrs['name']).toBe('');
    api.selectAt(lineStart(api, 'Text.'));
    expect(lineNode('number')?.textContent).toBe('9');
    expect(text(api)).toContain('- number: 9\n');
    // A heading that is no record any more gives back a list: here a named section.
    view.dispatch(view.state.tr.insertText('Notes', 1, 1 + 'Item'.length));
    expect(all(`ul.${RECORD_FIELDS_CLASS}`)).toHaveLength(0);
    expect(text(api)).toContain('- number: 9\n');
  });

  it('offers the fields the record at the cursor does not have, and adds one in order', () => {
    const api = open();
    expect(all(`.${RECORD_OFFER_CLASS}`)).toHaveLength(0);
    api.selectAt(linePos('number', 1) + 2);
    expect(all(`ul.${RECORD_FIELDS_CLASS}`)[1]?.classList.contains(FORM_ACTIVE_CLASS)).toBe(true);
    const buttons = all(`.${RECORD_OFFER_CLASS} button`);
    expect(buttons.map((button) => button.textContent)).toEqual(['+ Estimate', '+ New property']);
    buttons[0]?.click();
    expect(text(api)).toContain('- number: 4\n- size:\n- estimate:\n');
  });

  it("adds a line for a property of the author's with + New property (ADR 0148)", () => {
    const api = open();
    const view = viewOf();
    // The first item has every property its type lists: only + New property is offered.
    api.selectAt(linePos('number') + 1);
    const buttons = all(`.${RECORD_OFFER_CLASS} button`);
    expect(buttons.map((button) => button.textContent)).toEqual(['+ New property']);
    buttons[0]?.click();
    // An empty line at the end of the list, with the cursor in it, that says what to write.
    const line = linePos('');
    expect(view.state.selection.from).toBe(line + 1);
    const [drawn] = all(`.${RECORD_NEW_LINE_CLASS}`);
    expect(drawn?.classList.contains(FORM_INVALID_CLASS)).toBe(false);
    expect(drawn?.title).toBe('Write a property as "name: value".');
    // Typed, it is a property the type does not have, which the hint offers to add.
    view.dispatch(view.state.tr.insertText('deadline: 2027-03-01'));
    expect(all(`.${RECORD_NEW_LINE_CLASS}`)).toHaveLength(0);
    expect(
      all(`.${FORM_INVALID_CLASS}`).some((li) => li.textContent === 'deadline: 2027-03-01'),
    ).toBe(true);
    expect(shownHints(view.state).map((hint) => hint.label)).toEqual(['Add property deadline…']);
    expect(text(api)).toContain('- estimate: many\n- deadline: 2027-03-01\n');
  });

  it('adds the list with its line, under a record that has none (ADR 0148)', () => {
    const api = open(['<!-- stanza: #a000000002 -->', '## Item', '', 'Text.', ''].join('\n'));
    api.selectAt(lineStart(api, 'Item'));
    const own = all(`.${RECORD_OFFER_CLASS} button`).at(-1);
    expect(own?.textContent).toBe('+ New property');
    own?.click();
    expect(all(`ul.${RECORD_FIELDS_CLASS}`)).toHaveLength(1);
    viewOf().dispatch(viewOf().state.tr.insertText('owner: Ann'));
    expect(text(api)).toContain('## Item\n\n- owner: Ann\n\nText.');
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
      document: {
        ...LIST,
        recordType: {
          ...ITEM,
          fields: ITEM.fields.map((field) =>
            field.name === 'number' ? { ...field, sequence: 'B-0' } : field,
          ),
        },
        rule: { ...LIST.rule, heading: '{number}: {title}' },
        keys: ['B-7'],
      },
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

describe('keys in reference fields (ADR 0142)', () => {
  const SCENARIO: RecordType = {
    name: 'scenario',
    label: 'Scenario',
    key: 'id',
    fields: [
      { name: 'id', label: 'ID', type: { kind: 'text' }, required: true },
      { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
      {
        name: 'boundaries',
        label: 'Boundaries',
        type: { kind: 'list', of: { kind: 'reference', to: 'boundary' } },
        required: false,
      },
      { name: 'site', label: 'Site', type: { kind: 'text' }, required: false },
    ],
  };
  const opened: { type: string; path: string; nodeId?: string }[] = [];
  const SCENARIOS: EditorRecords = {
    document: {
      rule: { type: 'scenario', level: 2, heading: '{id}: {title}' },
      recordType: SCENARIO,
    },
    places: (type, key) =>
      type === 'boundary' && (key === 'TB1' || key === 'TB2')
        ? {
            source: { path: 'documents/model.stanza.md', nodeId: 'tb00000001' },
            ...(key === 'TB1' ? { title: 'Public interface' } : {}),
          }
        : undefined,
  };
  const body = (lines: readonly string[]): string =>
    [
      '<!-- stanza: #s000000001 -->',
      '## S1: Example',
      '',
      '<!-- stanza: #s000000002 -->',
      ...lines,
      '',
    ].join('\n');

  function openScenario(lines: readonly string[]): StanzaEditor {
    const parsed = parseDocument(`${FRONT}${body(lines)}`);
    expect(parsed.diagnostics).toEqual([]);
    editor = createStanzaEditor({
      element,
      stylesheet: COMMANDS_STYLESHEET.stylesheet,
      document: parsed.document,
      recordTypes: [SCENARIO],
      records: SCENARIOS,
      onOpenRecord: (source) => opened.push({ type: 'open', ...source }),
    });
    return editor;
  }

  it('makes a line whose key is written as a link a field, written back as the key', () => {
    const api = openScenario(['- boundaries: [TB1](#tb00000001/TB1), TB2']);
    expect(all('li[data-stanza-field="boundaries"]')).toHaveLength(1);
    // The editor writes the record with its key, as stanza format does.
    expect(text(api)).toContain('- boundaries: TB1, TB2\n');
  });

  it('keeps a link in a field that is no reference, so the list stays a list', () => {
    const api = openScenario(['- site: [home](https://example.com)']);
    expect(all('li[data-stanza-field]')).toHaveLength(0);
    expect(text(api)).toContain('- site: [home](https://example.com)');
  });

  it('draws each key that names a record as a link, with its title, and leaves others as text', () => {
    openScenario(['- boundaries: TB1, TB2, TB9']);
    const links = all(`.${RECORD_LINK_CLASS}`);
    expect(links.map((link) => link.textContent)).toEqual(['TB1', 'TB2']);
    expect(links[0]?.title).toBe(
      'TB1: Public interface. Ctrl+click to open it in documents/model.stanza.md.',
    );
    expect(links[1]?.title).toBe('TB2. Ctrl+click to open it in documents/model.stanza.md.');
  });

  it('draws a key being typed as a link only when the word is done (B-439)', () => {
    const api = openScenario(['- boundaries: TB2, TB']);
    const view = viewOf();
    let end = -1;
    view.state.doc.descendants((node, pos) => {
      if (node.isText && node.text?.endsWith(', TB') === true) end = pos + node.nodeSize;
    });
    expect(end).toBeGreaterThan(0);
    const links = (): (string | null)[] =>
      all(`.${RECORD_LINK_CLASS}`).map((link) => link.textContent);
    api.selectAt(end);
    view.dispatch(view.state.tr.insertText('1'));
    // "TB1" names a record, but the cursor is still at its end.
    expect(links()).toEqual(['TB2']);
    view.dispatch(view.state.tr.insertText(','));
    expect(links()).toEqual(['TB2', 'TB1']);
  });

  it('names the lines of properties in the path bar in plain words (B-443)', () => {
    const api = openScenario(['- boundaries: TB2', '- site: Harbour']);
    let at = -1;
    viewOf().state.doc.descendants((node, pos) => {
      if (node.isText && node.text === 'Harbour') at = pos + 1;
    });
    api.selectAt(at);
    const labels = api.getSelectionPath().map((level) => level.label);
    expect(labels.slice(-2)).toEqual(['¶ properties', '¶ site']);
    expect(labels.join(' ')).not.toMatch(/record/i);
  });

  it('opens the record of a key with Ctrl and a click, and not with a plain click', () => {
    openScenario(['- boundaries: TB2']);
    opened.length = 0;
    const link = all(`.${RECORD_LINK_CLASS}`)[0];
    // Through the editor's handlers of the event, since jsdom has no layout for its own.
    const press = (ctrlKey: boolean): boolean => {
      const view = viewOf();
      const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true, ctrlKey });
      Object.defineProperty(event, 'target', { value: link });
      return (
        view.someProp('handleDOMEvents', (handlers) => handlers.mousedown?.(view, event)) === true
      );
    };
    expect(press(false)).toBe(false);
    expect(opened).toEqual([]);
    expect(press(true)).toBe(true);
    expect(opened).toEqual([
      { type: 'open', path: 'documents/model.stanza.md', nodeId: 'tb00000001' },
    ]);
  });
});
