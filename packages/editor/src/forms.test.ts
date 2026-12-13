// @vitest-environment jsdom
import { getSchema } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RecordType } from '@stanza/core';
import { parseDocument, serializeDocument } from '@stanza/format';
import { FORM_LABEL_CLASS, FORM_VALUE_CLASS } from '@stanza/css';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { DRAWN_CLASS } from './drawn.js';
import {
  FORM_ACTIVE_CLASS,
  FORM_CLASS,
  FORM_INVALID_CLASS,
  FORM_REQUIRED_CLASS,
  FORM_STRUCTURE,
  keepsForms,
  matchFields,
} from './forms.js';
import { schemaExtensions } from './schema.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

const SUPPLIER: RecordType = {
  name: 'supplier',
  label: 'Supplier',
  fields: [
    { name: 'name', label: 'Name', type: { kind: 'text' }, required: true },
    { name: 'size', label: 'Size', type: { kind: 'number' }, required: false },
    {
      name: 'tier',
      label: 'Tier',
      type: { kind: 'choice', values: ['gold', 'silver'] },
      required: false,
    },
    { name: 'certified', label: 'Certified', type: { kind: 'yes-no' }, required: false },
  ],
};

const FRONT = '---\nstanza-format: 1\n---\n\n';

const FORM = [
  '<!-- stanza: #k7m2q9x4zb form="supplier" -->',
  '| Name |  |',
  '| --- | --- |',
  '| Size | many |',
  '| Tier | gold |',
  '| Certified | no |',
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

function open(body: string, recordTypes: readonly RecordType[] = [SUPPLIER]): StanzaEditor {
  const parsed = parseDocument(`${FRONT}${body}`);
  expect(parsed.diagnostics).toEqual([]);
  editor = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parsed.document,
    recordTypes,
  });
  return editor;
}

const text = (api: StanzaEditor): string => {
  const { document: back } = api.getDocument();
  if (back === undefined) throw new Error('no document');
  return serializeDocument(back);
};

const cells = (className: string): HTMLElement[] => [
  ...element.querySelectorAll<HTMLElement>(`.${className}`),
];

describe('a form in the editor (ADR 0113)', () => {
  it('marks the labels read-only, and the empty required and the wrong values', () => {
    open(FORM);
    expect(element.querySelector('table')?.closest(`.${FORM_CLASS}`)).not.toBeNull();
    const labels = cells(FORM_LABEL_CLASS);
    expect(labels.map((cell) => cell.textContent)).toEqual(['Name', 'Size', 'Tier', 'Certified']);
    expect(labels.every((cell) => cell.getAttribute('contenteditable') === 'false')).toBe(true);
    const values = cells(FORM_VALUE_CLASS);
    expect(values).toHaveLength(4);
    expect(values[0]?.classList.contains(FORM_REQUIRED_CLASS)).toBe(true);
    expect(values[1]?.classList.contains(FORM_INVALID_CLASS)).toBe(true);
    expect(values[2]?.classList.contains(FORM_INVALID_CLASS)).toBe(false);
  });

  it('draws the labels in the wash until the cursor is in the form (ADR 0115)', () => {
    const api = open(`Before.\n\n${FORM}`);
    const labels = cells(FORM_LABEL_CLASS);
    expect(labels.every((cell) => cell.classList.contains(DRAWN_CLASS))).toBe(true);
    expect(labels[0]?.title).toBe(
      'The label of the field name, drawn from the record type Supplier. Change the type to change it.',
    );
    const form = (): Element | null | undefined =>
      element.querySelector('table')?.closest(`.${FORM_CLASS}`);
    expect(form()?.classList.contains(FORM_ACTIVE_CLASS)).toBe(false);
    api.selectAt(api.positionOf('k7m2q9x4zb') ?? 0);
    expect(form()?.classList.contains(FORM_ACTIVE_CLASS)).toBe(true);
    api.setPosition({ block: 0, offset: 0 });
    expect(form()?.classList.contains(FORM_ACTIVE_CLASS)).toBe(false);
  });

  it('chooses a choice from its values and yes or no with a check box', () => {
    const api = open(FORM);
    const select = element.querySelector('select');
    expect([...(select?.options ?? [])].map((each) => each.value)).toEqual(['', 'gold', 'silver']);
    expect(select?.value).toBe('gold');
    if (select === null) throw new Error('no select');
    select.value = 'silver';
    select.dispatchEvent(new Event('change'));
    const box = element.querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(box?.checked).toBe(false);
    if (box === null) throw new Error('no check box');
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    expect(text(api)).toContain('| Tier | silver |\n| Certified | yes |');
  });

  it('marks the labels of a form whose type the project does not have, without fields', () => {
    open(FORM, []);
    expect(cells(FORM_LABEL_CLASS)).toHaveLength(4);
    expect(element.querySelector('select')).toBeNull();
    expect(element.querySelector(`.${FORM_INVALID_CLASS}`)).toBeNull();
  });

  it('does not add rows to a form, nor columns', () => {
    const api = open(FORM);
    const pos = api.positionOf('k7m2q9x4zb');
    if (pos === undefined) throw new Error('no form');
    api.selectAt(pos);
    expect(api.run({ type: 'add-row', where: 'after' }).ok).toBe(false);
    expect(text(api)).toBe(`${FRONT}${FORM}`);
  });

  it('inserts an empty form of a type, a row per field', () => {
    const api = open('Before.\n');
    expect(api.run({ type: 'insert-form', recordType: SUPPLIER }).ok).toBe(true);
    expect(text(api)).toContain('form="supplier"');
    expect(text(api)).toContain(
      '| Name |  |\n| --- | --- |\n| Size |  |\n| Tier |  |\n| Certified |  |',
    );
  });

  it('turns a table of two columns into a form, in the order of the fields', () => {
    const api = open('| tier | gold |\n| --- | --- |\n| Name | Kestrel |\n');
    api.selectAt(api.getSelectionPath().at(-1)?.pos ?? 0);
    const result = api.run({ type: 'turn-into-form', recordType: SUPPLIER });
    expect(result.ok).toBe(true);
    expect(text(api)).toContain(
      '| Name | Kestrel |\n| --- | --- |\n| Size |  |\n| Tier | gold |\n| Certified |  |',
    );
    const level = api.getSelectionPath().find((each) => each.kind === 'table');
    expect(level?.label).toBe('Form');
    expect(level?.form).toEqual({
      recordType: 'supplier',
      rows: [
        { label: 'Name', value: 'Kestrel' },
        { label: 'Size', value: '' },
        { label: 'Tier', value: 'gold' },
        { label: 'Certified', value: '' },
      ],
    });
  });

  it('leaves out empty rows, such as the empty header row of a new table (B-407)', () => {
    const api = open('|  |  |\n| --- | --- |\n| Name | Kestrel |\n|  |  |\n| Tier | gold |\n');
    api.selectAt(api.getSelectionPath().at(-1)?.pos ?? 0);
    expect(api.run({ type: 'turn-into-form', recordType: SUPPLIER }).ok).toBe(true);
    expect(text(api)).toContain(
      '| Name | Kestrel |\n| --- | --- |\n| Size |  |\n| Tier | gold |\n| Certified |  |',
    );
  });

  it('refuses a table with nothing in it', () => {
    const api = open('|  |  |\n| --- | --- |\n|  |  |\n');
    api.selectAt(1);
    expect(api.run({ type: 'turn-into-form', recordType: SUPPLIER })).toEqual({
      ok: false,
      reason: 'not-applicable',
      message: 'The table is empty: write the labels in its first column.',
    });
  });

  it('refuses a table whose labels name no field', () => {
    const api = open('| Colour | blue |\n| --- | --- |\n');
    api.selectAt(1);
    const unknown = api.run({ type: 'turn-into-form', recordType: SUPPLIER });
    expect(unknown).toEqual({
      ok: false,
      reason: 'invalid-argument',
      message: '"Colour" names no field of supplier.',
    });
  });
});

describe('the rows of a form', () => {
  const schema = getSchema(schemaExtensions());
  const cell = (type: 'tableHeader' | 'tableCell', value: string) => ({
    type,
    content: [{ type: 'paragraph', content: value === '' ? [] : [{ type: 'text', text: value }] }],
  });
  const doc: EditorNode = schema.nodeFromJSON({
    type: 'doc',
    content: [
      {
        type: 'table',
        attrs: { id: 'k7m2q9x4zb', form: 'supplier' },
        content: [
          { type: 'tableRow', content: [cell('tableHeader', 'Name'), cell('tableHeader', '')] },
          { type: 'tableRow', content: [cell('tableCell', 'Size'), cell('tableCell', '')] },
        ],
      },
    ],
  });
  const state = EditorState.create({ doc });
  const at = (value: string): number => {
    let found = -1;
    doc.descendants((node, pos) => {
      if (found < 0 && node.isText && node.text === value) found = pos;
    });
    return found;
  };

  it('keep their labels: a value may be typed, a label not', () => {
    const value = state.tr.insertText('K', at('Name') + 8);
    expect(keepsForms(value)).toBe(true);
    expect(keepsForms(state.tr.insertText('X', at('Size')))).toBe(false);
    expect(keepsForms(state.tr.insertText('X', at('Size')).setMeta(FORM_STRUCTURE, true))).toBe(
      true,
    );
    expect(keepsForms(state.tr.setSelection(TextSelection.create(doc, at('Size'))))).toBe(true);
    // Removing the form is no change of its rows.
    expect(keepsForms(state.tr.delete(0, doc.content.size))).toBe(true);
  });

  it('name a field by its name or its label, each field once', () => {
    expect(matchFields(['tier', 'Name', 'name', 'Colour'], SUPPLIER).map((f) => f?.name)).toEqual([
      'tier',
      'name',
      undefined,
      undefined,
    ]);
  });
});
