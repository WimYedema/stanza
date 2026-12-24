// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Document, NodeId, OtherDocumentHeadings, RowCandidate } from '@stanza/core';
import type { CommandResult, EditorCommand, StanzaEditor } from '@stanza/editor';
import { parseDocument, parseStylesheet } from '@stanza/format';
import { createReferencePicker, type ReferencePicker } from './reference-picker.js';

const TEXT = `---
stanza-format: 1
title: "T"
---

<!-- stanza: #aaaaaaaaaa -->
# Threat Model

<!-- stanza: #bbbbbbbbbb -->
## S1 \u2014 Unauthorised sign-in

<!-- stanza: #cccccccccc -->
## I5 \u2014 Secrets exposed in documents

<!-- stanza: #dddddddddd -->
## T6 \u2014 Pipeline changes

See I5.
`;

const parsed: Document = parseDocument(TEXT).document;

// jsdom does not scroll.
Element.prototype.scrollIntoView = vi.fn();

let root: HTMLElement;
let picker: ReferencePicker;
let selected = '';
let document_: Document | undefined = parsed;
let stylesheet_: object = {};
const run = vi.fn<(command: EditorCommand) => CommandResult>(() => ({ ok: true }));
const focus = vi.fn<() => void>();
const answered = vi.fn<(command: EditorCommand, result: CommandResult) => void>();

const editor = {
  getDocument: () => ({ document: document_, diagnostics: [] }),
  getSelectedText: () => selected,
  getStylesheet: () => stylesheet_,
  run,
  focus,
} as unknown as StanzaEditor;

beforeEach(() => {
  root = document.createElement('div');
  root.hidden = true;
  document.body.append(root);
  selected = '';
  document_ = parsed;
  stylesheet_ = {};
  run.mockClear();
  focus.mockClear();
  answered.mockClear();
  picker = createReferencePicker(root, { editor: () => editor, answered });
});
afterEach(() => {
  document.body.replaceChildren();
});

const input = (): HTMLInputElement => {
  const found = root.querySelector('input');
  if (found === null) throw new Error('No field.');
  return found;
};
const items = (): string[] => [...root.querySelectorAll('li')].map((item) => item.textContent);
const key = (name: string): void => {
  input().dispatchEvent(
    new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
  );
};
const hint = (): string => root.querySelector('.hint')?.textContent ?? '';

describe('opening', () => {
  it('lists the headings in order when nothing is selected, and says where it will insert', () => {
    picker.open();
    expect(root.hidden).toBe(false);
    expect(items()).toEqual([
      'Threat Model',
      'S1 \u2014 Unauthorised sign-in',
      'I5 \u2014 Secrets exposed in documents',
      'T6 \u2014 Pipeline changes',
    ]);
    expect(hint()).toContain('inserted at the cursor');
    expect(document.activeElement).toBe(input());
  });

  it('puts the best match for the selected text first, and says that the text stays', () => {
    selected = 'I5';
    picker.open();
    expect(input().value).toBe('I5');
    expect(items()).toEqual(['I5 \u2014 Secrets exposed in documents']);
    expect(hint()).toContain('stays as it is');
  });

  it('lists all the headings, and says so, when none matches the selection', () => {
    selected = 'something else entirely';
    picker.open();
    expect(items()).toHaveLength(4);
    expect(hint()).toContain('No heading matches');
  });

  it('says so when the document cannot be read, or has no headings', () => {
    document_ = undefined;
    picker.open();
    expect(hint()).toContain('cannot be read');
    document_ = parseDocument('---\nstanza-format: 1\n---\n\nJust text.\n').document;
    picker.open();
    expect(hint()).toContain('no headings');
  });

  it('does nothing without an editor', () => {
    const none = createReferencePicker(root, { editor: () => undefined, answered });
    none.open();
    expect(root.hidden).toBe(true);
  });
});

describe('looking for a heading', () => {
  it('narrows the list as the field is typed in', () => {
    picker.open();
    input().value = 'pipeline';
    input().dispatchEvent(new Event('input'));
    expect(items()).toEqual(['T6 \u2014 Pipeline changes']);
  });

  it('shows the numbers of numbered headings, finds them by number, and keeps them out of the reference (item 326)', () => {
    stylesheet_ = parseStylesheet(
      'stanza-format: 1\nparagraph-styles:\n  body: {}\n  heading-1:\n    numbered: true\n  heading-2:\n    based-on: heading-1\n' +
        [
          'heading-3',
          'heading-4',
          'heading-5',
          'heading-6',
          'code',
          'list-bulleted',
          'list-numbered',
        ]
          .map((name) => `  ${name}: {}\n`)
          .join('') +
        'table-styles:\n  table: {}\n',
    ).stylesheet;
    picker.open();
    expect(items()).toEqual([
      '1 Threat Model',
      '1.1 S1 — Unauthorised sign-in',
      '1.2 I5 — Secrets exposed in documents',
      '1.3 T6 — Pipeline changes',
    ]);
    input().value = '1.2';
    input().dispatchEvent(new Event('input'));
    expect(items()).toEqual(['1.2 I5 — Secrets exposed in documents']);
    key('Enter');
    expect(run).toHaveBeenCalledWith({
      type: 'set-reference',
      id: 'cccccccccc',
      text: 'I5 — Secrets exposed in documents',
    });
  });

  it('moves with the arrows, round the ends', () => {
    picker.open();
    const selectedItem = (): string | undefined =>
      [...root.querySelectorAll('li')].find((i) => i.getAttribute('aria-selected') === 'true')
        ?.textContent;
    expect(selectedItem()).toBe('Threat Model');
    key('ArrowDown');
    expect(selectedItem()).toBe('S1 \u2014 Unauthorised sign-in');
    key('ArrowUp');
    key('ArrowUp');
    expect(selectedItem()).toBe('T6 \u2014 Pipeline changes');
    key('ArrowDown');
    expect(selectedItem()).toBe('Threat Model');
  });
});

describe('opened by typing @', () => {
  it('lists all the headings, and has the @ replaced by the reference that is chosen', () => {
    picker.open({ replaces: '@' });
    expect(root.hidden).toBe(false);
    expect(items()).toHaveLength(4);
    key('ArrowDown');
    key('Enter');
    expect(run).toHaveBeenLastCalledWith({
      type: 'set-reference',
      id: 'bbbbbbbbbb',
      text: 'S1 \u2014 Unauthorised sign-in',
      replaces: '@',
    });
  });

  it('does not open when there is no heading to offer, so the @ is only text', () => {
    document_ = parseDocument('---\nstanza-format: 1\n---\n\nJust text.\n').document;
    picker.open({ replaces: '@' });
    expect(root.hidden).toBe(true);
    document_ = undefined;
    picker.open({ replaces: '@' });
    expect(root.hidden).toBe(true);
  });

  it('does not replace anything when opened another way afterwards', () => {
    picker.open({ replaces: '@' });
    key('Escape');
    picker.open();
    key('Enter');
    expect(run.mock.calls.at(-1)?.[0]).not.toHaveProperty('replaces');
  });
});

describe('choosing', () => {
  it('turns the selection into a reference with Enter, and gives the focus back', () => {
    selected = 'I5';
    picker.open();
    key('Enter');
    const command = {
      type: 'set-reference',
      id: 'cccccccccc',
      text: 'I5 \u2014 Secrets exposed in documents',
    };
    expect(run).toHaveBeenCalledWith(command);
    expect(answered).toHaveBeenCalledWith(command, { ok: true });
    expect(root.hidden).toBe(true);
    expect(focus).toHaveBeenCalled();
  });

  it('inserts the text of the heading when nothing is selected', () => {
    picker.open();
    root.querySelectorAll('li')[3]?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(run).toHaveBeenLastCalledWith({
      type: 'set-reference',
      id: 'dddddddddd',
      text: 'T6 \u2014 Pipeline changes',
    });
    picker.open();
    root.querySelectorAll('li')[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(run).toHaveBeenLastCalledWith({
      type: 'set-reference',
      id: 'aaaaaaaaaa',
      text: 'Threat Model',
    });
  });

  it('keeps the selected text, whatever the heading says', () => {
    selected = 'I5';
    picker.open();
    key('Enter');
    expect(run).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'cccccccccc' }));
  });

  it('hands over a refusal, so that its fix can be offered', () => {
    run.mockReturnValueOnce({ ok: false, reason: 'mark-not-allowed', message: 'No links here.' });
    selected = 'I5';
    picker.open();
    key('Enter');
    expect(answered).toHaveBeenCalledWith(expect.anything(), {
      ok: false,
      reason: 'mark-not-allowed',
      message: 'No links here.',
    });
  });

  it('closes with Escape and changes nothing', () => {
    picker.open();
    key('Escape');
    expect(root.hidden).toBe(true);
    expect(run).not.toHaveBeenCalled();
    expect(focus).toHaveBeenCalled();
  });

  it('closes when the focus goes elsewhere, without taking it back', () => {
    picker.open();
    input().dispatchEvent(
      new FocusEvent('focusout', { relatedTarget: document.body, bubbles: true }),
    );
    expect(root.hidden).toBe(true);
    expect(focus).not.toHaveBeenCalled();
  });

  it('does not close when the focus stays inside the list', () => {
    picker.open();
    const inside = root.querySelector('li') ?? document.body;
    input().dispatchEvent(new FocusEvent('focusout', { relatedTarget: inside, bubbles: true }));
    expect(root.hidden).toBe(false);
  });
});

describe('a numbered figure or table (ADR 0102)', () => {
  it('is offered with its number and caption, and gets a reference whose text is computed', () => {
    document_ = parseDocument(
      [
        '---',
        'stanza-format: 2',
        '---',
        '',
        '<!-- stanza: #eeeeeeeeee -->',
        '![A pump](p.png)',
        '',
        '<!-- stanza: .caption -->',
        'The pump house.',
        '',
      ].join('\n'),
    ).document;
    picker.open({ replaces: '@' });
    expect(items()).toEqual(['Figure 1: The pump house.']);
    key('Enter');
    expect(run).toHaveBeenCalledWith({
      type: 'insert-number-reference',
      target: 'eeeeeeeeee',
      label: 'figure',
      replaces: '@',
    });
  });
});

describe('rows of tables of record types (item 322)', () => {
  const action = (key: string, title: string): RowCandidate => ({
    table: 'tttttttttt' as RowCandidate['table'],
    key,
    title,
    type: 'action',
    label: 'Action',
  });
  const ROWS = [
    action('A-01', 'Raise the threshold'),
    action('A-02', 'Test the second server'),
    ...['A-03', 'A-04', 'A-05', 'A-06', 'A-07'].map((key) => action(key, '')),
  ];
  let rowPicker: ReferencePicker;
  beforeEach(() => {
    rowPicker = createReferencePicker(root, { editor: () => editor, answered, rows: () => ROWS });
  });
  const options = (): string[] =>
    [...root.querySelectorAll('[role="option"]')].map((item) => item.textContent);

  it('lists the headings and then the rows, a few, in named groups', () => {
    rowPicker.open();
    expect(items()).toEqual([
      'Headings, figures and tables',
      'Threat Model',
      'S1 — Unauthorised sign-in',
      'I5 — Secrets exposed in documents',
      'T6 — Pipeline changes',
      'Action',
      'A-01 · Raise the threshold',
      'A-02 · Test the second server',
      'A-03',
      'A-04',
      'A-05',
      '2 more rows: type to narrow',
    ]);
    expect(options()).toHaveLength(9);
  });

  it('puts the row with the selected key first, and makes a reference to it with Enter', () => {
    selected = 'A-02';
    rowPicker.open();
    expect(options()[0]).toBe('A-02 · Test the second server');
    key('Enter');
    expect(run).toHaveBeenCalledWith({
      type: 'set-reference',
      id: 'tttttttttt/A-02',
      text: 'A-02',
    });
  });

  it('looks among the actions only, by their name before a colon', () => {
    rowPicker.open();
    input().value = 'action: 07';
    input().dispatchEvent(new Event('input'));
    expect(options()).toEqual(['A-07']);
  });
});

describe('the headings of the other documents (B-125)', () => {
  const others: OtherDocumentHeadings[] = [
    {
      path: 'documents/design.stanza.md',
      title: 'Design',
      headings: [
        { id: 'eeeeeeeeee' as NodeId, kind: 'heading', level: 1, text: 'Pumps' },
        { id: 'ffffffffff' as NodeId, kind: 'heading', level: 2, text: 'Secrets of the pumps' },
      ],
    },
  ];
  const withOthers = (): ReferencePicker =>
    createReferencePicker(root, { editor: () => editor, answered, otherHeadings: () => others });

  it('lists them after this document, a group named by its title', () => {
    withOthers().open();
    expect(items()).toEqual([
      'This document',
      'Threat Model',
      'S1 \u2014 Unauthorised sign-in',
      'I5 \u2014 Secrets exposed in documents',
      'T6 \u2014 Pipeline changes',
      'Design',
      'Pumps',
      'Secrets of the pumps',
    ]);
  });

  it('keeps the matches of each document, and makes a reference to a heading elsewhere', () => {
    withOthers().open();
    input().value = 'secrets';
    input().dispatchEvent(new Event('input'));
    expect(items()).toEqual([
      'This document',
      'I5 \u2014 Secrets exposed in documents',
      'Design',
      'Secrets of the pumps',
    ]);
    key('ArrowDown');
    key('Enter');
    expect(run).toHaveBeenCalledWith({
      type: 'set-reference',
      id: 'ffffffffff',
      text: 'Secrets of the pumps',
    });
  });

  it('nests the headings and each table under this document, and indents them (B-449)', () => {
    const row = (key: string): RowCandidate => ({
      table: 'tttttttttt' as RowCandidate['table'],
      key,
      title: '',
      type: 'action',
      label: 'Action',
    });
    createReferencePicker(root, {
      editor: () => editor,
      answered,
      otherHeadings: () => others,
      rows: () => [row('A-01'), row('A-02')],
    }).open();
    const listed = [...root.querySelectorAll('li')].map((item) => [
      item.textContent,
      item.getAttribute('role'),
      item.style.paddingLeft,
    ]);
    expect(listed).toEqual([
      ['This document', 'presentation', ''],
      ['Headings, figures and tables', 'presentation', '20px'],
      ['Threat Model', 'option', '32px'],
      ['S1 \u2014 Unauthorised sign-in', 'option', '44px'],
      ['I5 \u2014 Secrets exposed in documents', 'option', '44px'],
      ['T6 \u2014 Pipeline changes', 'option', '44px'],
      ['Action', 'presentation', '20px'],
      ['A-01', 'option', '32px'],
      ['A-02', 'option', '32px'],
      ['Design', 'presentation', ''],
      ['Pumps', 'option', '20px'],
      ['Secrets of the pumps', 'option', '32px'],
    ]);
    // The arrows go from option to option, over the headings of the groups.
    for (let step = 0; step < 4; step += 1) key('ArrowDown');
    key('Enter');
    expect(run).toHaveBeenCalledWith({
      type: 'set-reference',
      id: 'tttttttttt/A-01',
      text: 'A-01',
    });
  });

  it('opens for @ in a document with no headings when another document has some', () => {
    document_ = parseDocument('---\nstanza-format: 1\n---\n\nText.\n').document;
    withOthers().open({ replaces: '@' });
    expect(root.hidden).toBe(false);
    expect(items()).toEqual(['Design', 'Pumps', 'Secrets of the pumps']);
  });
});

describe('the terms of the project in the list (ADR 0158)', () => {
  const terms = [
    { key: 'Weir', term: 'Weir', definition: '', forms: [], target: 'tm1a2b3c4d/Weir', lines: [] },
    {
      key: 'Pump',
      term: 'Pump',
      definition: '',
      forms: ['pumps'],
      target: 'tm1a2b3c4d/Pump',
      lines: ['Moves water.'],
    },
    { key: 'Dam', term: 'Dam', definition: '', forms: [], lines: [] },
  ];

  it('match by the term or another form, the best first, and need a place to go to', async () => {
    const { termSuggestions } = await import('./reference-picker.js');
    expect(termSuggestions(terms, '').map((s) => s.term.term)).toEqual(['Weir', 'Pump']);
    expect(termSuggestions(terms, 'pumps').map((s) => [s.term.term, s.match])).toEqual([
      ['Pump', 'exact'],
    ]);
    expect(termSuggestions(terms, 'e').map((s) => s.term.term)).toEqual(['Weir']);
  });
});

describe('the properties of this document (ADR 0178)', () => {
  it('are a group of their own at the end, found by name or value', () => {
    const own = createReferencePicker(root, {
      editor: () => editor,
      answered,
      properties: () => [
        { property: 'title', label: 'Title', text: 'Pumps' },
        { property: 'field:version', label: 'Version', text: '2' },
      ],
    });
    own.open();
    expect(items().slice(-3)).toEqual([
      'Properties of this document',
      'Title: Pumps',
      'Version: 2',
    ]);
    input().value = 'version';
    input().dispatchEvent(new Event('input'));
    const option = [...root.querySelectorAll<HTMLElement>('[role="option"]')].at(-1);
    expect(option?.textContent).toBe('Version: 2');
    option?.click();
    expect(run).toHaveBeenCalledWith({
      type: 'insert-property-reference',
      property: 'field:version',
    });
  });
});
