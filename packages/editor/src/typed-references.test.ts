// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EditorView } from '@tiptap/pm/view';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseDocument, parseStylesheet, serializeDocument } from '@stanza/format';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { HINT_CLASS, HINT_TEXT_CLASS, type EditorHint } from './hints.js';

const stylesheet = parseStylesheet(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../../fixtures/example-project/styles/default.yaml',
    ),
    'utf8',
  ),
).stylesheet;

const SOURCE = [
  '---',
  'stanza-format: 2',
  '---',
  '',
  'Text.',
  '',
  '<!-- stanza: #dddddddddd -->',
  '# Design',
  '',
  '<!-- stanza: #eeeeeeeeee -->',
  '## Pumps',
  '',
  '<!-- stanza: #aaaaaaaaaa -->',
  '![A pump](p.png)',
  '',
  '<!-- stanza: .caption -->',
  'The pump house.',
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

function open(rowKeys?: ReadonlyMap<string, string>): StanzaEditor {
  const parsed = parseDocument(SOURCE);
  expect(parsed.diagnostics).toEqual([]);
  editor = createStanzaEditor({
    element,
    stylesheet,
    document: parsed.document,
    ...(rowKeys !== undefined ? { rowKeys } : {}),
  });
  // The cursor at the end of the first paragraph, "Text.|".
  editor.setPosition({ block: 0, offset: 5 });
  return editor;
}

/** Types text at the cursor, as the keyboard puts it in the document. */
function typeIn(text: string): void {
  const { view } = (
    element.querySelector('.ProseMirror') as unknown as { editor: { view: EditorView } }
  ).editor;
  view.dispatch(view.state.tr.insertText(text));
}

const firstBlock = (): string =>
  serializeDocument(editor?.getDocument().document ?? { meta: { fields: {} }, blocks: [] })
    .split('\n\n')[1]
    ?.trim() ?? '';

function use(hint: EditorHint | undefined): void {
  if (hint === undefined) throw new Error('No hint.');
  expect(editor?.useHint(hint)).toBe(true);
}

describe('typed numbers and keys (ADR 0135)', () => {
  it('offers a hint for each typed reference that names a target, and underlines it', () => {
    const api = open();
    typeIn(' See figure 1 and section 1.1, not figure 2.');
    expect(api.hints().map((hint) => [hint.kind, hint.label])).toEqual([
      ['typed-reference', 'Make reference: figure 1'],
      ['typed-reference', 'Make reference: section 1.1'],
    ]);
    // One button for the block, whose menu lists both.
    expect(element.querySelectorAll(`.${HINT_CLASS}`)).toHaveLength(1);
    expect(element.querySelector(`.${HINT_CLASS}`)?.getAttribute('aria-label')).toBe(
      'Hint: 2 hints',
    );
    expect([...element.querySelectorAll(`.${HINT_TEXT_CLASS}`)].map((e) => e.textContent)).toEqual([
      'figure 1',
      'section 1.1',
    ]);
    const [first] = api.hints();
    if (first === undefined) throw new Error('No hint.');
    expect(api.blockHints(first)).toHaveLength(2);
  });

  it('puts a reference in place of a figure, and of the number after the word of a heading', () => {
    const api = open();
    typeIn(' See figure 1 and section 1.1.');
    use(api.hints()[0]);
    expect(firstBlock()).toBe('Text. See ![figure](stanza:number:aaaaaaaaaa) and section 1.1.');
    use(api.hints()[0]);
    expect(firstBlock()).toBe(
      'Text. See ![figure](stanza:number:aaaaaaaaaa) and section ![number](stanza:number:eeeeeeeeee).',
    );
    expect(api.hints()).toEqual([]);
  });

  it('makes a key of a row a reference to the row, with the key as its text', () => {
    const api = open(new Map([['TB3', 'cccccccccc/TB3']]));
    typeIn(' Ask TB3, not tb3.');
    expect(api.hints().map((hint) => hint.label)).toEqual(['Make reference: TB3']);
    use(api.hints()[0]);
    expect(firstBlock()).toBe('Text. Ask [TB3](#cccccccccc/TB3), not tb3.');
  });

  it('keeps a dismissed hint of one typed reference gone, and the other one shown', () => {
    const api = open();
    typeIn(' See figure 1 and section 1.1.');
    const [figure] = api.hints();
    if (figure === undefined) throw new Error('No hint.');
    api.dismissHint(figure);
    expect(api.hints().map((hint) => hint.label)).toEqual(['Make reference: section 1.1']);
    expect(figure.key).toBe('typed-reference@figure 1:text:Text. See figure 1 and section 1.1.');
  });

  it('finds the keys again when the rows change', () => {
    const api = open();
    typeIn(' Ask TB3.');
    expect(api.hints()).toEqual([]);
    api.setRowKeys(new Map([['TB3', 'cccccccccc/TB3']]));
    expect(api.hints().map((hint) => hint.label)).toEqual(['Make reference: TB3']);
  });
});
