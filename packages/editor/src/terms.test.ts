import { getSchema } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { EditorState, TextSelection, type Transaction } from '@tiptap/pm/state';
import { describe, expect, it } from 'vitest';
import type { RecordType } from '@stanza/core';
import { runCommand, type CommandResult, type EditorCommand } from './commands.js';
import { fromEditorContent } from './convert.js';
import { editorUsedTerms, termTitles, type EditorTerm } from './glossary.js';
import { schemaExtensions } from './schema.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

const schema = getSchema(schemaExtensions());
const { stylesheet } = COMMANDS_STYLESHEET;

const text = (value: string, href?: string) => ({
  type: 'text',
  text: value,
  ...(href !== undefined ? { marks: [{ type: 'link', attrs: { href } }] } : {}),
});
const paragraph = (...content: object[]) => ({ type: 'paragraph', content });
const cell = (type: 'tableHeader' | 'tableCell', value: string) => ({
  type,
  content: [{ type: 'paragraph', content: value === '' ? [] : [text(value)] }],
});
const row = (type: 'tableHeader' | 'tableCell', ...values: string[]) => ({
  type: 'tableRow',
  content: values.map((value) => cell(type, value)),
});
const build = (...blocks: object[]): EditorNode =>
  schema.nodeFromJSON({ type: 'doc', content: blocks });

const TYPE: RecordType = {
  name: 'term',
  label: 'Term',
  key: 'term',
  fields: [
    { name: 'term', label: 'Term', type: { kind: 'text' }, required: true },
    { name: 'definition', label: 'Definition', type: { kind: 'rich-text' }, required: false },
  ],
};

function select(doc: EditorNode, value: string): EditorState {
  let from = -1;
  doc.descendants((node, pos) => {
    if (from < 0 && node.isText && node.text?.includes(value) === true) {
      from = pos + node.text.indexOf(value);
    }
  });
  return EditorState.create({
    schema,
    doc,
    selection: TextSelection.create(doc, from, from + value.length),
  });
}

function run(state: EditorState, command: EditorCommand) {
  const transactions: Transaction[] = [];
  const result: CommandResult = runCommand(
    state,
    (tr) => transactions.push(tr),
    command,
    stylesheet,
  );
  let next = state;
  for (const tr of transactions) next = next.apply(tr);
  return { result, next };
}

const markdown = (state: EditorState): string => {
  const read = fromEditorContent(state.doc, { fields: {} }).document;
  return JSON.stringify(read?.blocks);
};

describe('Define term (ADR 0158)', () => {
  it('makes a table of terms at the end when the project has none, and a reference to the row', () => {
    const state = select(build(paragraph(text('The weir holds water.'))), 'weir');
    const { result, next } = run(state, {
      type: 'define-term',
      list: { kind: 'new', id: 'tm1a2b3c4d', headers: ['Term', 'Definition', 'Forms'] },
    });
    expect(result).toEqual({ ok: true });
    const blocks = fromEditorContent(next.doc, { fields: {} }).document?.blocks ?? [];
    expect(blocks[1]).toMatchObject({ type: 'table', id: 'tm1a2b3c4d' });
    expect(markdown(next)).toContain('"href":"#tm1a2b3c4d/weir"');
    expect(markdown(next)).toContain('"text":"Forms"');
    // The cursor is in the definition of the new term.
    const { $from } = next.selection;
    expect($from.node($from.depth - 1).type.name).toBe('tableCell');
    expect($from.node($from.depth - 2).childCount).toBe(3);
    expect($from.index($from.depth - 2)).toBe(1);
  });

  it('adds a row to the table of terms, or only a reference for a term it has', () => {
    const table = {
      type: 'table',
      attrs: { id: 'tm1a2b3c4d', recordType: 'term' },
      content: [row('tableHeader', 'Term', 'Definition'), row('tableCell', 'Pump', 'Moves water.')],
    };
    const doc = build(paragraph(text('A pump and a weir.')), table);
    const list = { kind: 'table', id: 'tm1a2b3c4d', recordType: TYPE } as const;
    const added = run(select(doc, 'weir'), { type: 'define-term', list });
    expect(added.result).toEqual({ ok: true });
    expect(added.next.doc.child(1).childCount).toBe(3);
    expect(added.next.doc.child(1).child(2).textContent).toBe('weir');
    expect(markdown(added.next)).toContain('"href":"#tm1a2b3c4d/weir"');

    const known = run(select(build(paragraph(text('A Pump.')), table), 'Pump'), {
      type: 'define-term',
      list,
    });
    expect(known.result).toEqual({ ok: true });
    expect(known.next.doc.child(1).childCount).toBe(2);
    expect(markdown(known.next)).toContain('"href":"#tm1a2b3c4d/Pump"');
  });

  it('needs a selection on one line', () => {
    const doc = build(paragraph(text('Nothing.')));
    const state = EditorState.create({ schema, doc });
    const { result } = run(state, {
      type: 'define-term',
      list: { kind: 'new', id: 'tm1a2b3c4d', headers: ['Term', 'Definition'] },
    });
    expect(result).toMatchObject({ ok: false, message: 'Select the word or words to define.' });
  });
});

describe('the terms in the editor', () => {
  const terms: readonly EditorTerm[] = [
    {
      key: 'weir',
      term: 'weir',
      definition: 'A low dam.',
      forms: [],
      target: 'tm1a2b3c4d/weir',
      lines: ['A low dam.'],
    },
    { key: 'Pump', term: 'Pump', definition: '', forms: [], target: 'tm1a2b3c4d/Pump', lines: [] },
  ];

  it('say the definition on hover of a use', () => {
    const titles = termTitles(terms);
    expect(titles('other.stanza.md#tm1a2b3c4d/weir')).toBe('weir: A low dam.');
    expect(titles('#tm1a2b3c4d/Pump')).toBe('Pump');
    expect(titles('https://example.com')).toBeUndefined();
  });

  it('that the document uses are those of its references', () => {
    const doc = build(paragraph(text('A '), text('weir', '#tm1a2b3c4d/weir'), text('.')));
    expect(editorUsedTerms(doc, terms).map((term) => term.term)).toEqual(['weir']);
  });
});
