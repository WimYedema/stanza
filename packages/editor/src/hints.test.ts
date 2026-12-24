// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseStylesheet } from '@stanza/format';
import { stanzaExtensions } from './editor.js';
import type { EditorRecords } from './record-sections.js';
import {
  HINT_ACTIVE_CLASS,
  HINT_CLASS,
  dismissHint,
  documentHints,
  hintAtCursor,
  keptDismissals,
  setDismissedHints,
  shownHints,
  useHint,
  type EditorHint,
} from './hints.js';

/** The stylesheet of the fixture, which numbers every level of heading. */
const stylesheet = parseStylesheet(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../../fixtures/example-project/styles/default.yaml',
    ),
    'utf8',
  ),
).stylesheet;

let element: HTMLElement;
let editor: Editor | undefined;
let replacing = false;
let opened: EditorHint[];
let reached: EditorHint[];

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
  opened = [];
  reached = [];
});
afterEach(() => {
  editor?.destroy();
  editor = undefined;
  element.remove();
});

const heading = (level: number, text: string) => ({
  type: 'heading',
  attrs: { level, id: `h${String(level)}aaaaaaa` },
  content: [{ type: 'text', text }],
});
const paragraph = (text: string, bold = false) => ({
  type: 'paragraph',
  content: [{ type: 'text', text, ...(bold ? { marks: [{ type: 'strong' }] } : {}) }],
});

function open(...blocks: object[]): Editor {
  return openWith({}, ...blocks);
}

/** Opens the blocks in a document with a type, or with records of a type (ADR 0134). */
function openWith(
  context: { readonly typed?: boolean; readonly records?: EditorRecords },
  ...blocks: object[]
): Editor {
  const extensions = stanzaExtensions(
    () => stylesheet,
    () => undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    () => replacing,
    () => context.records,
    undefined,
    {
      open: (hint) => opened.push(hint),
      reached: (hint) => reached.push(hint),
      typed: () => context.typed === true || context.records !== undefined,
    },
  );
  editor = new Editor({ element, extensions, content: { type: 'doc', content: blocks } });
  return editor;
}

/** The start of the top-level block with this number. */
function startOf(current: Editor, block: number): number {
  let pos = 0;
  for (let index = 0; index < block; index += 1) pos += current.state.doc.child(index).nodeSize;
  return pos;
}

/** Types a paragraph in bold after the block with this number, as the author would. */
function typeBoldLine(current: Editor, after: number, text: string): void {
  const at = startOf(current, after + 1);
  const { schema } = current.state;
  const strong = schema.marks['strong'];
  const node = schema.nodes['paragraph']?.create(
    null,
    strong === undefined ? null : schema.text(text, [strong.create()]),
  );
  if (node === undefined) throw new Error('No paragraph in the schema.');
  const tr = current.state.tr.insert(at, node);
  current.view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 1)));
}

describe('inline hints (ADR 0132)', () => {
  it('shows no hint on a document that was only opened', () => {
    const current = open(heading(1, 'Findings'), paragraph('Water damage', true));
    expect(shownHints(current.state)).toEqual([]);
    expect(element.querySelector(`.${HINT_CLASS}`)).toBeNull();
  });

  it('offers a heading for a bold line that is typed, with its number', () => {
    const current = open(heading(1, 'Findings'), paragraph('Text.'));
    typeBoldLine(current, 1, 'Water damage');
    const [hint] = shownHints(current.state);
    expect(hint).toMatchObject({
      kind: 'bold-line-heading',
      label: 'Make heading 1.1',
      conversion: { type: 'heading', level: 2 },
    });
    expect(hintAtCursor(current.state)?.key).toBe(hint?.key);
    const button = element.querySelector(`.${HINT_CLASS}`);
    expect(button?.classList.contains(HINT_ACTIVE_CLASS)).toBe(true);
    expect(button?.getAttribute('aria-label')).toBe('Hint: Make heading 1.1');
  });

  it('offers a hint on an old block once it is edited', () => {
    const current = open(heading(1, 'Findings'), paragraph('Water damag', true));
    const end = startOf(current, 2) - 1;
    current.view.dispatch(current.state.tr.insertText('e', end));
    expect(shownHints(current.state)).toHaveLength(1);
  });

  it('makes the line a heading without its bold, as one change', () => {
    const current = open(heading(1, 'Findings'));
    typeBoldLine(current, 0, 'Water damage');
    const [hint] = shownHints(current.state);
    if (hint === undefined) throw new Error('No hint.');
    const tr = useHint(current.state, hint);
    if (tr === undefined) throw new Error('The hint was not used.');
    current.view.dispatch(tr);
    const block = current.state.doc.child(1);
    expect(block.type.name).toBe('heading');
    expect(block.attrs['level']).toBe(2);
    expect(block.firstChild?.marks).toEqual([]);
    expect(shownHints(current.state)).toEqual([]);
  });

  it('shows the hint again when the content is put back from outside, as by an undo', () => {
    const current = open(heading(1, 'Findings'));
    typeBoldLine(current, 0, 'Water damage');
    const before = current.getJSON();
    const [hint] = shownHints(current.state);
    if (hint === undefined) throw new Error('No hint.');
    const used = useHint(current.state, hint);
    if (used === undefined) throw new Error('The hint was not used.');
    current.view.dispatch(used);
    replacing = true;
    try {
      current.commands.setContent(before, { emitUpdate: false });
    } finally {
      replacing = false;
    }
    expect(shownHints(current.state)).toHaveLength(1);
  });

  it('shows no hint on a block that changed from outside only', () => {
    const current = open(heading(1, 'Findings'), paragraph('Text.'));
    replacing = true;
    try {
      current.commands.setContent(
        { type: 'doc', content: [heading(1, 'Findings'), paragraph('Water damage', true)] },
        { emitUpdate: false },
      );
    } finally {
      replacing = false;
    }
    expect(shownHints(current.state)).toEqual([]);
  });

  it('keeps a dismissed hint gone, and takes the dismissals the host keeps', () => {
    const current = open(heading(1, 'Findings'));
    typeBoldLine(current, 0, 'Water damage');
    const [hint] = shownHints(current.state);
    if (hint === undefined) throw new Error('No hint.');
    expect(hint.key).toBe('bold-line-heading:text:Water damage');
    current.view.dispatch(dismissHint(current.state, hint));
    expect(shownHints(current.state)).toEqual([]);
    current.view.dispatch(current.state.tr.insertText(' ', startOf(current, 1) + 1));
    current.view.dispatch(
      current.state.tr.delete(startOf(current, 1) + 1, startOf(current, 1) + 2),
    );
    expect(shownHints(current.state)).toEqual([]);
    current.view.dispatch(setDismissedHints(current.state, []));
    expect(shownHints(current.state)).toHaveLength(1);
  });

  it('keeps the dismissals whose block is still there, by ID or by text', () => {
    const current = open(heading(1, 'Findings'), paragraph('Water damage', true));
    expect(
      keptDismissals(current.state.doc, [
        'bold-line-heading:id:h1aaaaaaa',
        'bold-line-heading:text:Water damage',
        'bold-line-heading:id:goneaaaaaa',
        'bold-line-heading:text:Roof',
      ]),
    ).toEqual(['bold-line-heading:id:h1aaaaaaa', 'bold-line-heading:text:Water damage']);
  });

  it('opens the hint at the cursor with Ctrl+., and tells the live region once', () => {
    const current = open(heading(1, 'Findings'), paragraph('Text.'));
    typeBoldLine(current, 1, 'Water damage');
    // The cursor leaves the block and comes back to it.
    current.view.dispatch(
      current.state.tr.setSelection(TextSelection.create(current.state.doc, 2)),
    );
    current.view.dispatch(
      current.state.tr.setSelection(
        TextSelection.create(current.state.doc, startOf(current, 2) + 2),
      ),
    );
    current.view.dispatch(
      current.state.tr.setSelection(
        TextSelection.create(current.state.doc, startOf(current, 2) + 3),
      ),
    );
    expect(reached.map((hint) => hint.label)).toEqual(['Make heading 1.1']);
    current.view.dom.dispatchEvent(
      new KeyboardEvent('keydown', { key: '.', ctrlKey: true, bubbles: true }),
    );
    expect(opened.map((hint) => hint.label)).toEqual(['Make heading 1.1']);
  });
});

const fieldList = (...lines: string[]) => ({
  type: 'bulletList',
  content: lines.map((line) => ({
    type: 'listItem',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: line }] }],
  })),
});

/** Types text at the end of the top-level block with this number. */
function typeAtEnd(current: Editor, block: number, text: string): void {
  const end = startOf(current, block + 1) - 1;
  // The end of the text of a list is inside its last item's paragraph.
  const at = current.state.doc.child(block).type.name === 'bulletList' ? end - 2 : end;
  current.view.dispatch(current.state.tr.insertText(text, at));
}

describe('record hints (item 360, ADR 0134)', () => {
  it('offers Create records on a heading typed with a key, which opens and changes nothing', () => {
    const current = open(heading(2, 'B-1: Firs'), paragraph('Text.'));
    typeAtEnd(current, 0, 't');
    const [hint] = shownHints(current.state);
    expect(hint).toMatchObject({
      kind: 'create-records',
      label: 'Add properties to these sections…',
      conversion: { type: 'open', action: 'create-data-set' },
    });
    if (hint === undefined) throw new Error('No hint.');
    expect(useHint(current.state, hint)).toBeUndefined();
  });

  it('offers nothing of the kind in a document that has a type', () => {
    const current = openWith({ typed: true }, heading(2, 'B-1: Firs'));
    typeAtEnd(current, 0, 't');
    expect(shownHints(current.state)).toEqual([]);
  });

  it('offers Add field on a list of fields typed with a line that names no field', () => {
    const records: EditorRecords = {
      document: {
        rule: { type: 'item', level: 3 },
        recordType: {
          name: 'item',
          label: 'Item',
          fields: [
            { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
            { name: 'size', label: 'Size', type: { kind: 'text' }, required: false },
          ],
        },
      },
    };
    const current = openWith(
      { records },
      heading(3, 'B-1: First'),
      fieldList('size: M', 'owner: An'),
    );
    expect(shownHints(current.state)).toEqual([]);
    typeAtEnd(current, 1, 'n');
    expect(shownHints(current.state).map((hint) => hint.label)).toEqual(['Add property owner…']);
  });
});

describe('the hints of the whole document (ADR 0152)', () => {
  it('finds the hints of a document that was only opened, with an excerpt of each block', () => {
    const current = open(
      heading(1, 'Findings'),
      paragraph('Water damage', true),
      paragraph('Text.'),
      paragraph('Fire risk', true),
    );
    expect(shownHints(current.state)).toEqual([]);
    expect(
      documentHints(current.state).map((each) => [each.hint.label, each.excerpt, each.dismissed]),
    ).toEqual([
      ['Make heading 1.1', 'Water damage', false],
      // Each is numbered as the document is now; applied from the end, they become 1.1 and 1.2.
      ['Make heading 1.1', 'Fire risk', false],
    ]);
  });

  it('says which were dismissed, and keeps them', () => {
    const current = open(heading(1, 'Findings'), paragraph('Water damage', true));
    const [first] = documentHints(current.state);
    if (first === undefined) throw new Error('No hint.');
    current.view.dispatch(dismissHint(current.state, first.hint));
    expect(documentHints(current.state).map((each) => each.dismissed)).toEqual([true]);
  });
});
