// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseDocument } from '@stanza/format';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

/** Space to fill in by hand in the editor (ADR 0172). */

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

const SIGN_OFF = `---
keimeno-format: 1
---

<!-- keimeno: #tb00000001 fill="- by-hand" -->
| Name | Signature |
| --- | --- |
| Ada |  |
| Bo | signed |

<!-- keimeno: #tb00000002 -->
| Name | Signature |
| --- | --- |
| Cy |  |
`;

function open(text: string): StanzaEditor {
  editor = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parseDocument(text).document,
  });
  return editor;
}

const toFill = (): string[][] =>
  [...element.querySelectorAll('table')].map((table) =>
    [...table.querySelectorAll('td.stanza-fill-cell')].map(
      (cell) => cell.getAttribute('aria-label') ?? '',
    ),
  );

describe('space to fill in by hand in the editor (ADR 0172)', () => {
  it('marks the empty body cells of a column to fill in, and no others', () => {
    open(SIGN_OFF);
    expect(toFill()).toEqual([['To fill in by hand'], []]);
  });

  it('makes a column space to fill in from its menu, and back', () => {
    const current = open(SIGN_OFF);
    const fill = (column: number, byHand: boolean) =>
      current.run({ type: 'set-column-fill', table: 'tb00000002', column, byHand });
    expect(fill(1, true)).toEqual({ ok: true });
    expect(toFill()).toEqual([['To fill in by hand'], ['To fill in by hand']]);
    expect(current.getDocument().document?.blocks[1]).toMatchObject({ fill: ['none', 'by-hand'] });
    expect(fill(1, true).ok).toBe(false);
    expect(fill(1, false)).toEqual({ ok: true });
    expect(current.getDocument().document?.blocks[1]).not.toHaveProperty('fill');
    expect(fill(4, true).ok).toBe(false);
  });
});
