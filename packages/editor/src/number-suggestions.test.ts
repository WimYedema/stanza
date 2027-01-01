// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Stylesheet } from '@stanza/core';
import { parseDocument, parseStylesheet, serializeDocument } from '@stanza/format';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import type { EditorView } from '@tiptap/pm/view';
import type { NumberSuggestions } from './number-suggestions.js';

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
  'keimeno-format: 2',
  '---',
  '',
  'Text.',
  '',
  '<!-- keimeno: #aaaaaaaaaa -->',
  '![A pump](p.png)',
  '',
  '<!-- keimeno: .caption -->',
  'The pump house.',
  '',
  '<!-- keimeno: #bbbbbbbbbb -->',
  '![An intake](q.png)',
  '',
  '<!-- keimeno: .caption -->',
  'The intake.',
  '',
  '<!-- keimeno: #cccccccccc -->',
  '| A |',
  '| --- |',
  '| 1 |',
  '',
  '<!-- keimeno: .caption -->',
  'Measurements.',
  '',
].join('\n');

let element: HTMLElement;
let editor: StanzaEditor | undefined;
let offered: NumberSuggestions | undefined;

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
  offered = undefined;
});
afterEach(() => {
  editor?.destroy();
  editor = undefined;
  element.remove();
});

function open(sheet: Stylesheet = stylesheet, source: string = SOURCE): StanzaEditor {
  const parsed = parseDocument(source);
  expect(parsed.diagnostics).toEqual([]);
  editor = createStanzaEditor({
    element,
    stylesheet: sheet,
    document: parsed.document,
    onNumberSuggestions: (suggestions) => {
      offered = suggestions;
    },
  });
  // The cursor at the end of the first paragraph, "Text.|".
  editor.setPosition({ block: 0, offset: 5 });
  return editor;
}

const content = (): HTMLElement => element.querySelector('.ProseMirror') as HTMLElement;

/** Types text at the cursor, as the keyboard puts it in the document. */
function typeIn(text: string): void {
  const { view } = (content() as unknown as { editor: { view: EditorView } }).editor;
  view.dispatch(view.state.tr.insertText(text));
}

function key(name: string): boolean {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
  content().dispatchEvent(event);
  return event.defaultPrevented;
}

const firstBlock = (): string =>
  serializeDocument(editor?.getDocument().document ?? { meta: { fields: {} }, blocks: [] })
    .split('\n')
    .slice(4, 5)
    .join('');

describe('typing the label of a caption kind (item 220)', () => {
  it('offers the numbered figures after "Figure " and highlights the one whose number is typed', () => {
    open();
    typeIn(' See Figure ');
    expect(offered?.candidates.map((c) => `${c.number}: ${c.caption}`)).toEqual([
      'Figure 1: The pump house.',
      'Figure 2: The intake.',
    ]);
    expect(offered?.highlighted).toBeUndefined();
    typeIn('2');
    expect(offered?.highlighted).toBe(1);
    expect(key('Enter')).toBe(true);
    expect(offered).toBeUndefined();
    expect(firstBlock()).toBe('Text. See ![figure](keimeno:number:bbbbbbbbbb)');
  });

  it('offers the tables after "table ", in any case, and takes Tab after the arrows', () => {
    open();
    typeIn(' in table ');
    expect(offered?.kind).toBe('table');
    expect(offered?.candidates.map((c) => c.number)).toEqual(['Table 1']);
    expect(key('ArrowDown')).toBe(true);
    expect(offered?.highlighted).toBe(0);
    expect(key('Tab')).toBe(true);
    expect(firstBlock()).toBe('Text. in ![table](keimeno:number:cccccccccc)');
  });

  it('inserts nothing unasked: Enter without a highlight is a new paragraph', () => {
    open();
    typeIn(' The table ');
    expect(offered).toBeDefined();
    key('Enter');
    const text = serializeDocument(
      editor?.getDocument().document ?? { meta: { fields: {} }, blocks: [] },
    );
    expect(text).not.toContain('keimeno:number');
    expect(editor?.getDocument().document?.blocks[0]).toMatchObject({
      content: [{ text: 'Text. The table' }],
    });
  });

  it('leaves the typed text as it is on Escape, and when the prose goes on', () => {
    open();
    typeIn(' Figure 1');
    expect(key('Escape')).toBe(true);
    expect(offered).toBeUndefined();
    typeIn('0');
    expect(offered).toBeUndefined();
    expect(firstBlock()).toBe('Text. Figure 10');
    typeIn(' and figure s');
    expect(offered).toBeUndefined();
    expect(firstBlock()).toBe('Text. Figure 10 and figure s');
  });

  it('needs the whole word, and a number alone never inserts', () => {
    open();
    typeIn(' Configure ');
    expect(offered).toBeUndefined();
    typeIn('figure 3');
    expect(offered?.highlighted).toBeUndefined();
    expect(firstBlock()).toBe('Text. Configure figure 3');
  });

  it('follows the labels of the stylesheet, so a document in another language has its own', () => {
    open({
      ...stylesheet,
      captions: {
        figure: { label: 'Afbeelding', separator: '. ', position: 'below' },
        table: { label: 'Tabel', separator: '. ', position: 'above' },
      },
    });
    typeIn(' Figure ');
    expect(offered).toBeUndefined();
    typeIn('en afbeelding 1');
    expect(offered?.candidates[0]?.number).toBe('Afbeelding 1');
    expect(offered?.highlighted).toBe(0);
  });

  it('takes Enter for a highlighted suggestion inside a caption, before Enter ends it', () => {
    const api = open();
    // The editor's third block is the caption of the first figure.
    api.setPosition({ block: 2, offset: 15 });
    typeIn(' See Table 1');
    expect(offered?.highlighted).toBe(0);
    expect(key('Enter')).toBe(true);
    const figure = api.getDocument().document?.blocks[1];
    expect(figure).toMatchObject({
      type: 'figure',
      caption: [{ text: 'The pump house. See ' }, { type: 'number', target: 'cccccccccc' }],
    });
  });

  it('takes a click on an entry of the list', () => {
    const api = open();
    typeIn(' Figure ');
    expect(api.acceptNumberSuggestion(0)).toBe(true);
    expect(firstBlock()).toBe('Text. ![figure](keimeno:number:aaaaaaaaaa)');
  });
});

const HEADINGS = [
  '---',
  'keimeno-format: 2',
  '---',
  '',
  'Text.',
  '',
  '<!-- keimeno: #dddddddddd -->',
  '# Design',
  '',
  '<!-- keimeno: #eeeeeeeeee -->',
  '## Pumps',
  '',
  '<!-- keimeno: #ffffffffff -->',
  '## Intake',
  '',
  '<!-- keimeno: #gggggggggg -->',
  '# Results',
  '',
].join('\n');

describe('typing the word for chapters or sections (item 248, ADR 0133)', () => {
  it('offers the numbered lower-level headings after "section ", and keeps the word', () => {
    open(stylesheet, HEADINGS);
    typeIn(' See section ');
    expect(offered?.kind).toBe('section');
    expect(offered?.candidates.map((c) => `${c.number} ${c.caption}`)).toEqual([
      '1.1 Pumps',
      '1.2 Intake',
    ]);
    typeIn('1.2');
    expect(offered?.highlighted).toBe(1);
    expect(key('Enter')).toBe(true);
    expect(firstBlock()).toBe('Text. See section ![number](keimeno:number:ffffffffff)');
  });

  it('offers the numbered level-1 headings after "Chapter ", in any case', () => {
    open(stylesheet, HEADINGS);
    typeIn(' In CHAPTER ');
    expect(offered?.candidates.map((c) => c.number)).toEqual(['1', '2']);
    typeIn('2.');
    expect(offered?.highlighted).toBe(1);
    expect(key('Tab')).toBe(true);
    expect(firstBlock()).toBe('Text. In CHAPTER ![number](keimeno:number:gggggggggg).');
  });

  it('follows the words of the stylesheet', () => {
    open({ ...stylesheet, headings: { chapter: 'Hoofdstuk', section: 'Paragraaf' } }, HEADINGS);
    typeIn(' section ');
    expect(offered).toBeUndefined();
    typeIn('en paragraaf ');
    expect(offered?.candidates).toHaveLength(2);
  });

  it('offers nothing when no heading is numbered', () => {
    const unnumbered = new Map(stylesheet.paragraphStyles);
    const first = unnumbered.get('heading-1' as never);
    if (first !== undefined) {
      unnumbered.set('heading-1' as never, {
        ...first,
        paragraph: { ...first.paragraph, numbered: false },
      });
    }
    open({ ...stylesheet, paragraphStyles: unnumbered }, HEADINGS);
    typeIn(' section ');
    expect(offered).toBeUndefined();
  });
});
