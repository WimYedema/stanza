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
    const tr = useHint(current.state, hint, stylesheet);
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
    const used = useHint(current.state, hint, stylesheet);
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
    expect(useHint(current.state, hint, stylesheet)).toBeUndefined();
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

describe('a pasted line in a larger size (ADR 0187)', () => {
  const word = (size: string, text: string, tag = 'span') =>
    `<p class=MsoNormal><${tag}><span style='font-size:${size}'>${text}<o:p></o:p></span></${tag}></p>`;
  const WORD = `<html><head><style><!-- p.MsoNormal, li.MsoNormal {margin:0; font-size:11.0pt;} --></style></head><body>`;
  const text =
    '<p class=MsoNormal>Text that is a good deal longer than the titles above it are.</p>';
  function paste(current: Editor, html: string): void {
    current.commands.setTextSelection(current.state.doc.content.size - 1);
    current.view.pasteHTML(html, new Event('paste') as unknown as ClipboardEvent);
  }
  const shown = (current: Editor) =>
    shownHints(current.state).map(({ kind, label }) => `${kind}: ${label}`);

  it('gets a hint with the level of its size, and nothing of the size is in the document', () => {
    const current = open(heading(1, 'Report'), { type: 'paragraph' });
    paste(
      current,
      `${WORD}${word('16.0pt', 'Pumps')}${text}${word('13.0pt', 'Old pumps', 'b')}${text}${word('16.0pt', 'Valves')}${text}</body></html>`,
    );
    expect(shown(current)).toEqual([
      'larger-line-heading: Make heading 1.1',
      'larger-line-heading: Make heading 1.0.1',
      'larger-line-heading: Make heading 1.1',
    ]);
    expect(JSON.stringify(current.state.doc.toJSON())).not.toContain('size');
    // The next line of that size keeps its level when the first is a heading.
    const [first] = shownHints(current.state);
    if (first === undefined) throw new Error('No hint.');
    const tr = useHint(current.state, first, stylesheet);
    if (tr === undefined) throw new Error('The hint was not used.');
    current.view.dispatch(tr);
    expect(shown(current)).toEqual([
      'larger-line-heading: Make heading 1.1.1',
      'larger-line-heading: Make heading 1.2',
    ]);
    expect(documentHints(current.state)).toHaveLength(2);
  });

  it('reads sizes in pixels on spans, as a page or Google Docs gives them', () => {
    const current = open({ type: 'paragraph' });
    const line = (size: number, content: string) =>
      `<p><span style="font-size: ${String(size)}px;">${content}</span></p>`;
    paste(current, line(24, 'Water damage') + line(16, 'The basement floods in heavy rain.'));
    expect(shown(current)).toEqual(['larger-line-heading: Make heading 1']);
  });

  it('gets none when the paste says nothing of its size or of the text around it', () => {
    for (const html of [
      word('16.0pt', 'Alone'),
      `<p>Title</p>${text}`,
      `<p style="font-size: 1.5em">Title</p>${text}`,
      `<ul><li style="font-size:20pt">Item</li></ul>${WORD}${text}`,
    ]) {
      const current = open({ type: 'paragraph' });
      paste(current, html);
      expect(shown(current)).toEqual([]);
      current.destroy();
    }
  });
});

describe('structure typed as plain text (B-333, B-347, B-351)', () => {
  /** Pastes lines of text into the last paragraph, and uses the one hint that shows. */
  function pasteAndUse(current: Editor, pasted: string): string {
    current.commands.setTextSelection(current.state.doc.content.size - 1);
    const event = new Event('paste') as unknown as ClipboardEvent;
    if (pasted.startsWith('<')) current.view.pasteHTML(pasted, event);
    else current.view.pasteText(pasted, event);
    const hints = shownHints(current.state);
    expect(hints).toHaveLength(1);
    const [hint] = hints;
    if (hint === undefined) return '';
    const tr = useHint(current.state, hint, stylesheet);
    if (tr === undefined) throw new Error('The hint was not used.');
    current.view.dispatch(tr);
    current.state.doc.check();
    expect(shownHints(current.state)).toEqual([]);
    return current.state.doc.toString();
  }
  const empty = { type: 'paragraph' };

  it('makes pasted bullets one list, with a list in it for a deeper indent', () => {
    const current = open(heading(1, 'Parts'), empty);
    expect(pasteAndUse(current, '• Pipes\n  - long\n• Pumps')).toBe(
      'doc(heading("Parts"), bulletList(listItem(paragraph("Pipes"), bulletList(listItem(paragraph("long")))), listItem(paragraph("Pumps"))))',
    );
  });

  it('makes a numbered list of numbered paragraphs, and keeps their marks', () => {
    const current = open(heading(1, 'Steps'), empty);
    expect(pasteAndUse(current, '<p>1. Drain</p><p>2. <b>Clean</b> it</p>')).toBe(
      'doc(heading("Steps"), orderedList(listItem(paragraph("Drain")), listItem(paragraph(strong("Clean"), " it"))))',
    );
  });

  it('takes the typed number out of a heading', () => {
    const current = open(heading(1, 'Parts'), heading(2, ''.padEnd(1, 'x')));
    const at = startOf(current, 1) + 1;
    current.view.dispatch(current.state.tr.insertText('1.1 Pumps', at, at + 1));
    const [hint] = shownHints(current.state);
    if (hint === undefined) throw new Error('No hint.');
    expect(hint.label).toBe('Remove number');
    const tr = useHint(current.state, hint, stylesheet);
    expect(tr?.doc.child(1).textContent).toBe('Pumps');
  });

  it('makes a typed line the caption of the figure above or the table below', () => {
    const figure = { type: 'figure', attrs: { src: 'a.png', alt: 'A', id: 'fg00000001' } };
    const current = open(figure, empty);
    expect(pasteAndUse(current, '<p><b>Figure 3: The pump house</b></p>')).toBe(
      'doc(figure, captionBelow("The pump house"))',
    );
    editor?.destroy();
    const cell = (type: string) => ({ type, content: [{ type: 'paragraph' }] });
    const table = {
      type: 'table',
      attrs: { id: 'tb00000001' },
      content: [
        { type: 'tableRow', content: [cell('tableHeader')] },
        { type: 'tableRow', content: [cell('tableCell')] },
      ],
    };
    const other = open(table, empty);
    // Typed below the table, it is drawn above it, where the stylesheet has the captions of tables.
    expect(pasteAndUse(other, '<p>Table 1. Costs</p>')).toMatch(
      /^doc\(captionAbove\("Costs"\), table\(/,
    );
  });
});
