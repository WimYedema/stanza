import { getSchema } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { EditorState, NodeSelection, TextSelection, type Transaction } from '@tiptap/pm/state';
import { describe, expect, it } from 'vitest';
import { runCommand, type CommandResult, type EditorCommand } from './commands.js';
import { editorContext } from './context.js';
import { schemaExtensions } from './schema.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

const schema = getSchema(schemaExtensions());
const { stylesheet } = COMMANDS_STYLESHEET;

const paragraph = (value: string) => ({
  type: 'paragraph',
  content: value === '' ? [] : [{ type: 'text', text: value }],
});
const figure = (attrs: object = {}) => ({
  type: 'figure',
  attrs: { id: 'k7m2q9x4zb', src: '../assets/pump.png', alt: 'A pump', ...attrs },
});
const build = (...blocks: object[]): EditorNode =>
  schema.nodeFromJSON({ type: 'doc', content: blocks });

/** The cursor at the end of the first paragraph. */
const atText = (doc: EditorNode): EditorState =>
  EditorState.create({
    schema,
    doc,
    selection: TextSelection.create(doc, doc.child(0).nodeSize - 1),
  });

/** The block at `index` selected as a whole. */
function selecting(doc: EditorNode, index: number): EditorState {
  let pos = 0;
  for (let i = 0; i < index; i += 1) pos += doc.child(i).nodeSize;
  return EditorState.create({ schema, doc, selection: NodeSelection.create(doc, pos) });
}

function run(
  state: EditorState,
  command: EditorCommand,
): { result: CommandResult; next: EditorState } {
  const transactions: Transaction[] = [];
  const result = runCommand(state, (tr) => transactions.push(tr), command, stylesheet);
  let next = state;
  for (const tr of transactions) next = next.apply(tr);
  return { result, next };
}

const blocks = (doc: EditorNode): { type: string; attrs: Record<string, unknown> }[] => {
  const found: { type: string; attrs: Record<string, unknown> }[] = [];
  doc.forEach((node) => found.push({ type: node.type.name, attrs: { ...node.attrs } }));
  return found;
};

describe('inserting a figure (ADR 0102)', () => {
  it('puts it after the block of the cursor, and selects it', () => {
    const { result, next } = run(atText(build(paragraph('Before.'), paragraph('After.'))), {
      type: 'insert-figure',
      src: '../assets/pump.png',
      alt: ' A pump ',
      size: 'half',
    });
    expect(result).toEqual({ ok: true });
    expect(blocks(next.doc).map((block) => block.type)).toEqual([
      'paragraph',
      'figure',
      'paragraph',
    ]);
    expect(blocks(next.doc)[1]?.attrs).toEqual({
      id: null,
      style: null,
      suppress: null,
      comments: null,
      src: '../assets/pump.png',
      mermaid: null,
      alt: 'A pump',
      size: 'half',
      decorative: null,
    });
    expect(editorContext(next, stylesheet).figure).toEqual({
      id: undefined,
      src: '../assets/pump.png',
      alt: 'A pump',
      decorative: false,
      size: 'half',
    });
  });

  it('takes the place of an empty paragraph', () => {
    const { next } = run(atText(build(paragraph(''))), {
      type: 'insert-figure',
      src: 'p.png',
      alt: 'A pump',
    });
    expect(blocks(next.doc).map((block) => block.type)).toEqual(['figure']);
  });

  it('needs alt text unless the image is decorative, which then has none', () => {
    const state = atText(build(paragraph('Text.')));
    const refused = run(state, { type: 'insert-figure', src: 'p.png', alt: '  ' });
    expect(refused.result).toMatchObject({ ok: false, reason: 'invalid-argument' });
    expect(refused.next).toBe(state);
    const { result, next } = run(state, {
      type: 'insert-figure',
      src: 'p.png',
      alt: 'ignored',
      decorative: true,
    });
    expect(result.ok).toBe(true);
    expect(blocks(next.doc)[1]?.attrs).toMatchObject({ alt: '', decorative: true });
  });

  it('refuses a figure without an image', () => {
    expect(
      run(atText(build(paragraph('Text.'))), { type: 'insert-figure', src: '', alt: 'A pump' })
        .result,
    ).toMatchObject({ ok: false, reason: 'invalid-argument' });
  });
});

describe('changing the selected figure', () => {
  const doc = build(paragraph('Before.'), figure());

  it('changes what it is given, and keeps the ID', () => {
    const { result, next } = run(selecting(doc, 1), {
      type: 'set-figure',
      src: '../assets/new%20pump.png',
      size: 'half',
    });
    expect(result).toEqual({ ok: true });
    expect(blocks(next.doc)[1]?.attrs).toMatchObject({
      id: 'k7m2q9x4zb',
      src: '../assets/new%20pump.png',
      alt: 'A pump',
      size: 'half',
    });
    expect(next.selection).toBeInstanceOf(NodeSelection);
  });

  it('makes it decorative, and back, with alt text again', () => {
    const decorative = run(selecting(doc, 1), { type: 'set-figure', decorative: true }).next;
    expect(blocks(decorative.doc)[1]?.attrs).toMatchObject({ alt: '', decorative: true });
    const refused = run(selecting(decorative.doc, 1), { type: 'set-figure', decorative: false });
    expect(refused.result).toMatchObject({ ok: false, reason: 'invalid-argument' });
    const back = run(selecting(decorative.doc, 1), {
      type: 'set-figure',
      decorative: false,
      alt: 'A pump',
    }).next;
    expect(blocks(back.doc)[1]?.attrs).toMatchObject({ alt: 'A pump', decorative: null });
  });

  it('is refused when no figure is selected', () => {
    expect(run(atText(doc), { type: 'set-figure', size: 'half' }).result).toMatchObject({
      ok: false,
      reason: 'not-applicable',
    });
    expect(editorContext(atText(doc), stylesheet).figure).toBeUndefined();
  });

  it('inserts a new figure after a selected one', () => {
    const { next } = run(selecting(doc, 1), { type: 'insert-figure', src: 'b.png', alt: 'B' });
    expect(blocks(next.doc).map((block) => block.attrs['src'] ?? block.type)).toEqual([
      'paragraph',
      '../assets/pump.png',
      'b.png',
    ]);
  });
});

describe('a diagram (ADR 0104, item 268)', () => {
  const source = 'flowchart LR\n  A --> B';
  const diagram = figure({ src: '', mermaid: source, alt: 'From A to B' });
  const doc = build(paragraph('Before.'), diagram);

  it('is inserted from its source, with alt text, and selected', () => {
    const { result, next } = run(atText(build(paragraph('Before.'))), {
      type: 'insert-diagram',
      mermaid: source,
      alt: 'From A to B',
    });
    expect(result).toEqual({ ok: true });
    expect(blocks(next.doc)[1]?.attrs).toMatchObject({ mermaid: source, alt: 'From A to B' });
    expect(editorContext(next, stylesheet).figure).toMatchObject({ mermaid: source });
  });

  it('needs its source, and alt text unless it is decorative', () => {
    const state = atText(build(paragraph('Before.')));
    expect(run(state, { type: 'insert-diagram', mermaid: ' ', alt: 'A' }).result).toMatchObject({
      ok: false,
      reason: 'invalid-argument',
      message: 'A diagram needs its Mermaid source.',
    });
    expect(run(state, { type: 'insert-diagram', mermaid: source, alt: '' }).result).toMatchObject({
      ok: false,
      reason: 'invalid-argument',
    });
  });

  it('changes its source and keeps its ID, alt text and size', () => {
    const { result, next } = run(selecting(doc, 1), {
      type: 'set-figure',
      mermaid: 'flowchart TD\n  A --> C',
    });
    expect(result).toEqual({ ok: true });
    expect(blocks(next.doc)[1]?.attrs).toMatchObject({
      id: 'k7m2q9x4zb',
      mermaid: 'flowchart TD\n  A --> C',
      alt: 'From A to B',
    });
  });

  it('is the only figure with a source', () => {
    const image = build(paragraph('Before.'), figure());
    expect(run(selecting(image, 1), { type: 'set-figure', mermaid: source }).result).toMatchObject({
      ok: false,
      reason: 'not-applicable',
      message: 'Only a diagram has a Mermaid source.',
    });
  });
});
