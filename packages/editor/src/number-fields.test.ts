// @vitest-environment jsdom
import type { Editor } from '@tiptap/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RecordType } from '@stanza/core';
import { parseDocument, serializeDocument } from '@stanza/format';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { AFTER_NUMBER_CLASS } from './number-fields.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

/** Numbers with units in the editor (ADR 0188). */

let element: HTMLElement;
let editor: StanzaEditor | undefined;

beforeEach(() => {
  element = document.createElement('div');
  document.body.append(element);
});
afterEach(() => {
  editor?.destroy();
  editor = undefined;
  document.body.replaceChildren();
});

const PART: RecordType = {
  name: 'part',
  label: 'Part',
  fields: [
    { name: 'name', label: 'Name', type: { kind: 'text' }, required: true },
    { name: 'mass', label: 'Mass', type: { kind: 'number', unit: 'kg' }, required: false },
    { name: 'price', label: 'Price', type: { kind: 'number', decimals: 2 }, required: false },
  ],
};

const TABLE = (mass: string, more = ''): string => `---
keimeno-format: 1
---

<!-- keimeno: #tb00000001 type="part"${more} -->
| Name | Mass | Price |
| --- | --- | --- |
| A | ${mass} | 2.5 |
| B | 3 | 10 |

After.
`;

function open(text: string, unit?: 'header' | 'value', types = [PART]): StanzaEditor {
  const { stylesheet } = COMMANDS_STYLESHEET;
  const number = { decimal: '.', group: '' };
  editor = createStanzaEditor({
    element,
    stylesheet:
      unit === undefined
        ? stylesheet
        : {
            ...stylesheet,
            values: { number, date: 'YYYY-MM-DD', yesNo: ['yes', 'no'], none: 'None', unit },
          },
    document: parseDocument(text).document,
    recordTypes: types,
  });
  return editor;
}

const drawn = (): string[] =>
  [...element.querySelectorAll(`.${AFTER_NUMBER_CLASS}`)].map((each) => each.textContent);
const cells = (): string[][] =>
  [...element.querySelectorAll('tr')].map((row) =>
    [...row.querySelectorAll('td, th')].map((cell) => cell.querySelector('p')?.textContent ?? ''),
  );
const text = (api: StanzaEditor): string => {
  const { document: back } = api.getDocument();
  if (back === undefined) throw new Error('no document');
  return serializeDocument(back);
};

const made = (): Editor =>
  (element.querySelector('.ProseMirror') as unknown as { editor: Editor }).editor;

/** Puts the cursor at the end of a text. */
function selectIn(find: string): void {
  const { view, commands } = made();
  let at = -1;
  view.state.doc.descendants((node, pos) => {
    if (node.isText && node.text === find) at = pos + node.nodeSize;
  });
  expect(at).toBeGreaterThan(0);
  commands.setTextSelection(at);
}

describe('numbers with units in the editor (ADR 0188)', () => {
  it('draws the unit in the header and the padding beside the number', () => {
    const api = open(TABLE('12.5'));
    expect(cells()).toEqual([
      ['Name', 'Mass (kg)', 'Price'],
      ['A', '12.5\uFEFF', '2.50'],
      ['B', '3\u2008\u2007\uFEFF', '10.00'],
    ]);
    // The file keeps the plain numbers.
    expect(text(api)).toBe(TABLE('12.5'));
  });

  it('draws the unit after each value, and draws again for another stylesheet', () => {
    const api = open(TABLE('12.5'), 'value');
    expect(cells()[1]?.[1]).toBe('12.5\uFEFF\u00A0kg');
    expect(cells()[0]?.[1]).toBe('Mass');
    api.setStylesheet(COMMANDS_STYLESHEET.stylesheet);
    expect(cells()[0]?.[1]).toBe('Mass (kg)');
  });

  it('hides the padding from a screen reader, not the unit', () => {
    open(TABLE('12.5'), 'value');
    const [first] = element.querySelectorAll(`.${AFTER_NUMBER_CLASS}`);
    expect(
      [...(first?.children ?? [])].map((part) => [
        part.textContent,
        part.getAttribute('aria-hidden'),
      ]),
    ).toEqual([
      ['\uFEFF', 'true'],
      ['\u00A0kg', null],
    ]);
  });

  it('does not pad a column with an alignment of its own, and draws when the types come', () => {
    const api = open(TABLE('12.5', ' align="- left -"'), undefined, []);
    expect(drawn()).toEqual([]);
    api.setRecordTypes([PART]);
    expect(cells()[2]?.[1]).toBe('3');
  });

  it('takes the unit off a value when the cursor leaves it, not before', () => {
    const api = open(TABLE('12.5 kg'));
    // It is not the author's typing that is changed when a document opens.
    expect(text(api)).toContain('12.5 kg');
    selectIn('12.5 kg');
    expect(text(api)).toContain('12.5 kg');
    selectIn('After.');
    expect(text(api)).toBe(TABLE('12.5'));
  });

  it('leaves another unit, and the text of another column', () => {
    const api = open(TABLE('12.5 g').replace('| A |', '| 3 kg |'));
    selectIn('12.5 g');
    selectIn('3 kg');
    selectIn('After.');
    expect(text(api)).toContain('| 3 kg | 12.5 g |');
  });

  it('draws the unit after the value of a form', () => {
    const api = open(`---
keimeno-format: 1
---

<!-- keimeno: #fm00000001 form="part" -->
| Name | A |
| --- | --- |
| Mass | 12.5 |
| Price | 10 |

After.
`);
    expect(drawn()).toEqual(['\u00A0kg', '.00']);
    selectIn('12.5');
    made().commands.insertContent(' kg');
    selectIn('After.');
    expect(text(api)).toContain('| Mass | 12.5 |');
  });
});
