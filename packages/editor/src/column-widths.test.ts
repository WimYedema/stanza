// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecordType } from '@stanza/core';
import { parseDocument, serializeDocument } from '@stanza/format';
import { COLUMN_BORDER_CLASS, mostFor, withBorder, withWidth } from './column-widths.js';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

/** The widths of the columns of a table (ADR 0221). */

const sum = (widths: readonly number[] | undefined): number =>
  Math.round((widths ?? []).reduce((total, each) => total + each, 0) * 10) / 10;

describe('the numbers', () => {
  it('give the rest to the columns after the one that changes, in their ratio', () => {
    expect(withWidth([50, 30, 20], 0, 20)).toEqual([20, 48, 32]);
    expect(withWidth([20, 48, 32], 1, 30)).toEqual([20, 30, 50]);
  });

  it('give the rest to the columns before the last one when that changes', () => {
    const next = withWidth([40, 40, 20], 2, 10);
    expect(next).toEqual([45, 45, 10]);
  });

  it('always add up to 100, with no column under 1 percent', () => {
    for (const value of [1, 12.5, 33.3, 77, 98]) {
      const next = withWidth([33.3, 33.3, 33.4], 0, value);
      expect(sum(next)).toBe(100);
      expect(Math.min(...(next ?? []))).toBeGreaterThanOrEqual(1);
    }
  });

  it('refuse a number that leaves no room for the others', () => {
    expect(mostFor([20, 30, 50], 1)).toBe(79);
    expect(withWidth([20, 30, 50], 1, 79)).toEqual([20, 79, 1]);
    expect(withWidth([20, 30, 50], 1, 80)).toBeUndefined();
    expect(withWidth([20, 30, 50], 1, 0)).toBeUndefined();
    expect(withWidth([20, 30, 50], 1, Number.NaN)).toBeUndefined();
  });

  it('move a border between its two columns only, and not over another', () => {
    expect(withBorder([50, 30, 20], 0, 62.4)).toEqual([62, 18, 20]);
    expect(withBorder([50, 30, 20], 0, 99)).toEqual([76, 4, 20]);
    expect(withBorder([50, 30, 20], 1, 10)).toEqual([50, 4, 46]);
  });
});

const RISK: RecordType = {
  name: 'risk',
  label: 'Risk',
  fields: [
    { name: 'name', label: 'Name', required: false, type: { kind: 'text' } },
    { name: 'status', label: 'Status', required: false, type: { kind: 'text' } },
  ],
};
const table = (words: string, rows: string): string =>
  `---\nkeimeno-format: 1\n---\n\n<!-- keimeno: #tb00000001${words} -->\n${rows}\n\nAfter.\n`;
const PLAIN = '| Item | Cost | Who |\n| --- | --- | --- |\n| Walls | 10 | Ann |';
const KEYED = '| key | Name | Status |\n| --- | --- | --- |\n| k3m9x2p7qa | Flood | open |';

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
  vi.restoreAllMocks();
});

function open(text: string, editable = true): StanzaEditor {
  const parsed = parseDocument(text);
  expect(parsed.diagnostics).toEqual([]);
  editor = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parsed.document,
    recordTypes: [RISK],
    editable,
  });
  return editor;
}
const annotation = (api: StanzaEditor): string => {
  const { document: back } = api.getDocument();
  const text = back === undefined ? '' : serializeDocument(back);
  return /<!-- keimeno: #tb00000001.*-->/.exec(text)?.[0] ?? '';
};
const drawnWidths = (): string[] =>
  [...element.querySelectorAll<HTMLElement>('tr:first-child > *')].map((cell) => cell.style.width);

describe('the widths in the editor', () => {
  it('are drawn on the page, also from weights that do not add up to 100', () => {
    const api = open(table(' widths="2 1 1"', PLAIN));
    expect(drawnWidths()).toEqual(['50%', '25%', '25%']);
    expect(api.getColumnWidths(0)).toMatchObject({
      headers: ['Item', 'Cost', 'Who'],
      widths: [50, 25, 25],
    });
    // Nothing in the file changes by opening it.
    expect(annotation(api)).toContain('widths="2 1 1"');
  });

  it('are set and taken away by a command', () => {
    const api = open(table('', PLAIN));
    expect(drawnWidths()).toEqual(['', '', '']);
    const set = { type: 'set-column-widths', at: 0, widths: [60, 12.5, 27.5] } as const;
    expect(api.run(set)).toEqual({ ok: true });
    expect(annotation(api)).toBe('<!-- keimeno: #tb00000001 widths="60 12.5 27.5" -->');
    expect(api.run(set)).toMatchObject({ ok: false });
    expect(api.run({ ...set, widths: [60, 40] })).toMatchObject({ ok: false });
    expect(api.run({ ...set, widths: null })).toEqual({ ok: true });
    expect(annotation(api)).toBe('<!-- keimeno: #tb00000001 -->');
  });

  it("leave out the column of Stanza's own key, which keeps a weight in the file", () => {
    const api = open(table(' type="risk"', KEYED));
    expect(api.getColumnWidths(0)?.headers).toEqual(['Name', 'Status']);
    expect(api.run({ type: 'set-column-widths', at: 0, widths: [70, 30] })).toEqual({ ok: true });
    expect(annotation(api)).toContain('widths="1 70 30"');
    expect(drawnWidths()).toEqual(['', '70%', '30%']);
  });
});

describe('dragging a border', () => {
  /** A table of 400 px, 100 px from the left, whose columns are as wide as their style says. */
  function layOut(): void {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const cells = [...(this.closest('tr')?.children ?? [])];
      const widths = drawnWidths().map((each) =>
        each === '' ? 400 / 3 : Number.parseFloat(each) * 4,
      );
      const at = cells.indexOf(this);
      if (at < 0) return new DOMRect(100, 50, 400, 60);
      const left = 100 + widths.slice(0, at).reduce((total, each) => total + each, 0);
      return new DOMRect(left, 50, widths[at] ?? 0, 30);
    });
  }
  const mouse = (type: string, clientX: number, target: EventTarget = document): void => {
    target.dispatchEvent(
      new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY: 60, button: 0 }),
    );
  };
  const cell = (): Element => {
    const found = element.querySelector('th');
    if (found === null) throw new Error('No cell.');
    return found;
  };
  const line = (): Element | null => document.querySelector(`.${COLUMN_BORDER_CLASS}`);

  it('shows a line at a border, and nothing elsewhere', () => {
    open(table(' widths="50 25 25"', PLAIN));
    layOut();
    mouse('mousemove', 298, cell());
    expect(line()).not.toBeNull();
    mouse('mousemove', 250, cell());
    expect(line()).toBeNull();
    // The right edge of the table is no border between two columns.
    mouse('mousemove', 499, cell());
    expect(line()).toBeNull();
  });

  it('changes the two columns at it while it moves, and writes them once at the end', () => {
    const api = open(table(' widths="50 25 25"', PLAIN));
    layOut();
    mouse('mousedown', 300, cell());
    mouse('mousemove', 320);
    mouse('mousemove', 340);
    expect(drawnWidths()).toEqual(['60%', '15%', '25%']);
    expect(annotation(api)).toContain('widths="50 25 25"');
    mouse('mouseup', 340);
    expect(annotation(api)).toContain('widths="60 15 25"');
    expect(drawnWidths()).toEqual(['60%', '15%', '25%']);
    expect(line()).toBeNull();
    // The pointer is free again.
    mouse('mousemove', 400);
    expect(annotation(api)).toContain('widths="60 15 25"');
  });

  it('starts from the widths on the page when the columns fit their text', () => {
    const api = open(table('', PLAIN));
    layOut();
    mouse('mousedown', 233, cell());
    mouse('mousemove', 180);
    mouse('mouseup', 180);
    expect(annotation(api)).toMatch(/widths="20 \d+ \d+"/);
    expect(sum(api.getColumnWidths(0)?.widths)).toBe(100);
  });

  it('leaves the table as it was on Escape', () => {
    const api = open(table(' widths="50 25 25"', PLAIN));
    layOut();
    mouse('mousedown', 300, cell());
    mouse('mousemove', 340);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    mouse('mouseup', 340);
    expect(drawnWidths()).toEqual(['50%', '25%', '25%']);
    expect(annotation(api)).toContain('widths="50 25 25"');
  });

  it('is not offered in a document that cannot be edited', () => {
    open(table(' widths="50 25 25"', PLAIN), false);
    layOut();
    mouse('mousemove', 300, cell());
    expect(line()).toBeNull();
  });
});
