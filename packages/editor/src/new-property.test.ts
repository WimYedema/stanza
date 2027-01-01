// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TextSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import type { RecordType } from '@stanza/core';
import { RECORD_FIELDS_CLASS, RECORD_LABEL_CLASS } from '@stanza/css';
import { parseDocument, serializeDocument } from '@stanza/format';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { FORM_ACTIVE_CLASS, FORM_INVALID_CLASS, FORM_REQUIRED_CLASS } from './forms.js';
import {
  PROPERTY_NAME_CLASS,
  PROPERTY_PROBLEM_CLASS,
  RECORD_OFFER_CLASS,
  type NewPropertyRequest,
  type PropertyMenuRequest,
} from './new-property.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

const NEED: RecordType = {
  name: 'need',
  label: 'Need',
  fields: [
    { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
    {
      name: 'size',
      label: 'Size',
      type: { kind: 'choice', values: ['S', 'M'] },
      required: true,
    },
    { name: 'owner', label: 'Owner', type: { kind: 'text' }, required: false },
  ],
};

const SOURCE = [
  '---',
  'keimeno-format: 3',
  '---',
  '',
  '<!-- keimeno: #a000000001 records="need" -->',
  '# Needs',
  '',
  '<!-- keimeno: #a000000002 -->',
  '## First',
  '',
  '<!-- keimeno: #a000000003 -->',
  '- size: S',
  '- owner: Ann',
  '',
  '<!-- keimeno: #a000000004 -->',
  'Text.',
  '',
  '<!-- keimeno: #a000000005 -->',
  '## Second',
  '',
].join('\n');

let element: HTMLElement;
let editor: StanzaEditor | undefined;
let asked: NewPropertyRequest[];
let menus: PropertyMenuRequest[];

beforeEach(() => {
  // jsdom measures nothing.
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  element = document.createElement('div');
  document.body.append(element);
  asked = [];
  menus = [];
});

/** The row looks a moment later whether the cursor is gone from the name. */
const moment = (): Promise<void> => new Promise((done) => setTimeout(done, 80));

afterEach(() => {
  editor?.destroy();
  editor = undefined;
  element.remove();
});

function open(): StanzaEditor {
  const parsed = parseDocument(SOURCE);
  expect(parsed.diagnostics).toEqual([]);
  let types: readonly RecordType[] = [NEED];
  const api = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parsed.document,
    records: { types },
    onPropertyMenu: (request) => menus.push(request),
    // As the page does: the type has the property at once.
    onNewProperty: (request) => {
      asked.push(request);
      const { label, place } = request;
      const name = label.toLowerCase();
      if (name === 'bad') return { refused: 'Not that one.' };
      types = types.map((type) => {
        if (type.fields.some((field) => field.name === name)) return type;
        const fields = [...type.fields];
        fields.splice(place, 0, { name, label, type: { kind: 'text' }, required: false });
        return { ...type, fields };
      });
      api.setRecords({ types });
      return { field: name };
    },
  });
  editor = api;
  return api;
}

const text = (api: StanzaEditor): string => {
  const { document: back } = api.getDocument();
  if (back === undefined) throw new Error('no document');
  return serializeDocument(back);
};
const all = (selector: string): HTMLElement[] => [
  ...element.querySelectorAll<HTMLElement>(selector),
];
const viewOf = (): EditorView =>
  (element.querySelector('.ProseMirror') as unknown as { editor: { view: EditorView } }).editor
    .view;

/** Puts the cursor in the first block with this text, and gives the position of its start. */
function cursorIn(line: string): number {
  const view = viewOf();
  let found = -1;
  view.state.doc.descendants((node, pos) => {
    if (found < 0 && node.isTextblock && node.textContent === line) found = pos + 1;
  });
  if (found < 0) throw new Error(`no block ${line}`);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, found)));
  return found;
}

const plus = (): HTMLButtonElement | undefined =>
  all(`.${RECORD_OFFER_CLASS} button`)[0] as HTMLButtonElement | undefined;
const nameField = (): HTMLInputElement => {
  const [found] = all(`.${PROPERTY_NAME_CLASS}`);
  if (!(found instanceof HTMLInputElement)) throw new Error('no name');
  return found;
};
const type = (value: string): void => {
  nameField().value = value;
  nameField().dispatchEvent(new Event('input', { bubbles: true }));
};
const press = (key: string): void => {
  nameField().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
};
const insert = (value: string): void => {
  viewOf().dispatch(viewOf().state.tr.insertText(value));
};

describe('the + at the properties of a section (ADR 0204)', () => {
  it('stands at the section with the cursor, and adds a new property when none is missing', () => {
    open();
    expect(plus()).toBeUndefined();
    cursorIn('First');
    expect(plus()?.textContent).toBe('+');
    expect(all(`ul.${RECORD_FIELDS_CLASS}`)[0]?.classList.contains(FORM_ACTIVE_CLASS)).toBe(true);
    expect(plus()?.title).toBe('Add a property');
    plus()?.click();
    expect(menus).toEqual([]);
    expect(document.activeElement).toBe(nameField());
    // The + is away while the row is there.
    expect(plus()).toBeUndefined();
  });

  it('opens a list of the properties that are missing, and says which are required', () => {
    const api = open();
    cursorIn('Second');
    expect(plus()?.classList.contains(FORM_REQUIRED_CLASS)).toBe(true);
    expect(plus()?.title).toBe('Add a property. Required and not there yet: Size.');
    plus()?.click();
    expect(menus[0]?.missing).toEqual([
      { label: 'Size', required: true },
      { label: 'Owner', required: false },
    ]);
    menus[0]?.fill(1);
    insert('Lee');
    expect(text(api)).toContain('## Second\n\n- owner: Lee\n');
    // One that comes earlier in the type goes before it.
    plus()?.click();
    menus[1]?.fill(0);
    expect(text(api)).toContain('- size:\n- owner: Lee\n');
  });

  it('is off while the document is read-only', () => {
    const api = open();
    cursorIn('First');
    api.setEditable(false);
    expect(plus()?.disabled).toBe(true);
    expect(api.addPropertyLine()).toBe(false);
  });
});

describe('the row of a new property (ADR 0204)', () => {
  const named = (section = 'First'): StanzaEditor => {
    const api = open();
    cursorIn(section);
    expect(api.addPropertyLine()).toBe(true);
    return api;
  };

  it('is a field where the labels are, and no part of the document', () => {
    const api = named();
    expect(nameField().closest(`.${RECORD_LABEL_CLASS}`)).not.toBeNull();
    expect(nameField().closest(`ul.${RECORD_FIELDS_CLASS}`)?.lastElementChild).toBe(
      nameField().closest('li'),
    );
    type('Revi');
    expect(text(api)).toBe(SOURCE);
  });

  it.each(['Enter', 'Tab'])('makes the property on %s, with the cursor in its value', (key) => {
    const api = named();
    type('Reviewer');
    press(key);
    expect(asked).toEqual([{ recordType: 'need', label: 'Reviewer', place: 3 }]);
    expect(all(`.${PROPERTY_NAME_CLASS}`)).toHaveLength(0);
    insert('Ben');
    expect(text(api)).toContain('- owner: Ann\n- reviewer: Ben\n\n');
    expect(all(`.${RECORD_LABEL_CLASS}`).map((label) => label.textContent)).toContain('Reviewer');
  });

  it('ends the name at a colon, without the space that follows it, and takes a pasted value', () => {
    const api = named();
    type('Reviewer:');
    const view = viewOf();
    const { from } = view.state.selection;
    const space = view.someProp('handleTextInput', (handle) =>
      handle(view, from, from, ' ', () => view.state.tr.insertText(' ')),
    );
    expect(space).toBe(true);
    expect(text(api)).toContain('- reviewer:\n');
    expect(api.addPropertyLine()).toBe(true);
    type('Status: Open');
    insert(' now');
    expect(text(api)).toContain('- status: Open now\n');
  });

  it('makes the list with the line, in a section that has none', () => {
    const api = named('Second');
    type('Reviewer');
    press('Enter');
    insert('Ben');
    expect(text(api)).toContain('## Second\n\n- reviewer: Ben\n');
  });

  it('makes the property when the author goes elsewhere, and leaves the cursor there', async () => {
    const api = named();
    type('Reviewer');
    const at = cursorIn('Text.');
    nameField().blur();
    await moment();
    expect(text(api)).toContain('- reviewer:\n');
    expect(viewOf().state.doc.resolve(viewOf().state.selection.from).parent.textContent).toBe(
      'Text.',
    );
    expect(viewOf().state.selection.from).toBeGreaterThan(at);
  });

  it('goes with Escape, and when it is left empty', async () => {
    const api = named();
    type('Reviewer');
    press('Escape');
    expect(all(`.${PROPERTY_NAME_CLASS}`)).toHaveLength(0);
    expect(api.addPropertyLine()).toBe(true);
    nameField().blur();
    await moment();
    expect(all(`.${PROPERTY_NAME_CLASS}`)).toHaveLength(0);
    expect(asked).toEqual([]);
    expect(text(api)).toBe(SOURCE);
  });

  it('stays, and says why, when the name cannot be a property of this list', () => {
    const api = named();
    const problem = (): string | null => all(`.${PROPERTY_PROBLEM_CLASS}`)[0]?.textContent ?? null;
    const typed = (name: string, why: string): void => {
      type(name);
      press('Enter');
      expect(problem()).toBe(why);
      expect(nameField().closest('li')?.classList.contains(FORM_INVALID_CLASS)).toBe(true);
    };
    typed('Bad', 'Not that one.');
    typed('Owner', 'Owner is in the list already.');
    typed('Title', 'The heading or the text of the section gives its Title.');
    type('Titl');
    expect(problem()).toBe('');
    expect(text(api)).toBe(SOURCE);
  });

  it('keeps what is typed when the document changes around it', async () => {
    const api = named();
    type('Revi');
    const field = nameField();
    api.setDocument(parseDocument(SOURCE.replace('# Needs', '# All needs')).document);
    expect(nameField()).toBe(field);
    expect(nameField().value).toBe('Revi');
    await moment();
    expect(document.activeElement).toBe(field);
    press('Enter');
    expect(text(api)).toContain('# All needs');
    expect(text(api)).toContain('- owner: Ann\n- revi:\n');
  });
});
