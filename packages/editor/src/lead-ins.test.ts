// @vitest-environment jsdom
import { TextSelection } from '@tiptap/pm/state';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseDocument, parseStylesheet } from '@stanza/format';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { COMMANDS_STYLESHEET_TEXT } from './styles.testing.js';

/** Lead-ins in the editor (ADR 0189): how they are marked, and where bold is allowed. */

const sheetOf = (terms: string) =>
  parseStylesheet(
    COMMANDS_STYLESHEET_TEXT.replace(
      'character-styles:',
      `  terms: { based-on: list-bulleted, variants: ${terms} }
  run-in: { variants: { lead-in: { bold: true } } }
character-styles:`,
    ),
  ).stylesheet;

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

function open(body: string, terms = '{ lead-in: { italic: true } }'): StanzaEditor {
  editor = createStanzaEditor({
    element,
    stylesheet: sheetOf(terms),
    document: parseDocument(`---\nkeimeno-format: 1\n---\n\n${body}\n`).document,
  });
  return editor;
}

const leadIns = (): (string | null)[] =>
  [...element.querySelectorAll('.stanza-lead-in')].map((each) => each.textContent);

/** Selects a piece of text through the view, or puts the cursor before it. */
function select(value: string, length = value.length): void {
  const { view } = (
    element.querySelector('.ProseMirror') as unknown as {
      editor: { view: import('@tiptap/pm/view').EditorView };
    }
  ).editor;
  let from = -1;
  view.state.doc.descendants((node, pos) => {
    if (from < 0 && node.isText && node.text?.includes(value) === true) {
      from = pos + node.text.indexOf(value);
    }
  });
  view.dispatch(
    view.state.tr.setSelection(TextSelection.create(view.state.doc, from, from + length)),
  );
}

const LIST = `<!-- keimeno: .terms -->
- **Pumps.** Two **big** ones.
- No lead-in, **bold** later.
- **All of it**

  **Further** text.
  - **Inner** list.`;

describe('the lead-ins of a document', () => {
  it('are the bold text at the start of the blocks of a style that has them', () => {
    open(`**Bold** in body.\n\n${LIST}`);
    expect(leadIns()).toEqual(['Pumps.', 'All of it']);
  });

  it('go on through text with another mark as well', () => {
    open('<!-- keimeno: .run-in -->\n**One *two*** three.');
    expect(leadIns().join('')).toBe('One two');
  });

  it('come and go with the stylesheet', () => {
    const current = open(LIST, '{}');
    expect(leadIns()).toEqual([]);
    current.setStylesheet(sheetOf('{ lead-in: {} }'));
    expect(leadIns()).toEqual(['Pumps.', 'All of it']);
  });
});

describe('bold in a style with a lead-in and no strong', () => {
  const BODY = '<!-- keimeno: .run-in -->\nFirst words and more.';

  it('is allowed at the start, and is the lead-in', () => {
    const current = open(BODY);
    select('First words');
    expect(current.getContext()).toMatchObject({
      leadIn: 'here',
      marks: { strong: { allowed: true } },
    });
    expect(current.run({ type: 'toggle-mark', mark: 'strong' })).toEqual({ ok: true });
    expect(leadIns()).toEqual(['First words']);
    select(' and more', 0);
    expect(current.getContext().marks.strong.allowed).toBe(true);
  });

  it('is refused further on, with the reason', () => {
    const current = open(BODY);
    for (const length of [0, 4]) {
      select('more', length);
      expect(current.getContext()).toMatchObject({
        leadIn: 'after',
        marks: { strong: { allowed: false } },
      });
      expect(current.run({ type: 'toggle-mark', mark: 'strong' })).toMatchObject({
        ok: false,
        reason: 'mark-not-allowed',
        message: 'The style "run-in" allows bold only at the start of a block, as its lead-in.',
        startOnly: true,
        fix: { kind: 'declare-variant', style: 'run-in', mark: 'strong' },
      });
    }
  });
});

describe('the hint of a list with lead-ins (B-349)', () => {
  it('is offered for the list, and gives it the style', () => {
    const current = open('Text.\n\n- **Pumps.** Two.\n- **Valves.** Steel.');
    const [found, ...others] = current.documentHints();
    expect(others).toEqual([]);
    expect(found?.excerpt).toBe('Pumps. Two. Valves. Steel.');
    expect(found?.hint).toMatchObject({ kind: 'lead-in', label: 'Use the style "terms"' });
    if (found !== undefined) current.useHint(found.hint);
    expect(leadIns()).toEqual(['Pumps.', 'Valves.']);
    expect(current.documentHints()).toEqual([]);
  });
});
