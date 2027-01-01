// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RecordType } from '@stanza/core';
import { parseDocument } from '@stanza/format';
import { alignClasses, columnAlignCss } from './column-align.js';
import { createStanzaEditor, type StanzaEditor } from './editor.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

/** The alignment of the columns of tables in the editor (ADR 0154). */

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

const TABLES = `---
keimeno-format: 1
---

<!-- keimeno: #tb00000001 align="- right" -->
| Name | Status |
| --- | --- |
| Fire | open |

<!-- keimeno: #tb00000002 type="risk" -->
| Name | Cost |
| --- | --- |
| Flood | 12 |
`;

const RISK: RecordType = {
  name: 'risk',
  label: 'Risk',
  fields: [
    { name: 'name', label: 'Name', type: { kind: 'text' }, required: true },
    { name: 'cost', label: 'Cost', type: { kind: 'number' }, required: false },
  ],
};

function open(text: string, types: readonly RecordType[] = []): StanzaEditor {
  editor = createStanzaEditor({
    element,
    stylesheet: COMMANDS_STYLESHEET.stylesheet,
    document: parseDocument(text).document,
    recordTypes: types,
  });
  return editor;
}

const tableClasses = (): string[] =>
  [...element.querySelectorAll('table')].map((table) =>
    [...table.classList].filter((each) => each.startsWith('stanza-align')).join(' '),
  );

describe('column alignment in the editor (ADR 0154)', () => {
  it('names the alignment of each column, and right for a number field of a typed table', () => {
    open(TABLES, [RISK]);
    expect(tableClasses()).toEqual(['stanza-align-2-right', 'stanza-align-2-right']);
  });

  it('draws again when the record types come', () => {
    const current = open(TABLES);
    expect(tableClasses()).toEqual(['stanza-align-2-right', '']);
    current.setRecordTypes([RISK]);
    expect(tableClasses()).toEqual(['stanza-align-2-right', 'stanza-align-2-right']);
  });

  it('aligns a column from its menu, keeps the others, and drops align when all are default', () => {
    const current = open(TABLES);
    const align = (column: number, to: 'left' | 'center' | 'right' | 'default') =>
      current.run({ type: 'set-column-align', table: 'tb00000001', column, align: to });
    expect(align(0, 'center')).toEqual({ ok: true });
    expect(current.getDocument().document?.blocks[0]).toMatchObject({ align: ['center', 'right'] });
    expect(align(0, 'center').ok).toBe(false);
    align(0, 'default');
    align(1, 'default');
    expect(current.getDocument().document?.blocks[0]).not.toHaveProperty('align');
    expect(align(5, 'left').ok).toBe(false);
  });

  it('has a rule for each column and alignment', () => {
    expect(alignClasses(['default', 'right', 'center'])).toBe(
      'stanza-align-2-right stanza-align-3-center',
    );
    const sheet = document.createElement('style');
    sheet.textContent = columnAlignCss();
    element.innerHTML =
      '<table class="stanza-align-2-right"><tbody><tr><th>Name</th><th><p>Cost</p></th></tr></tbody></table>';
    element.append(sheet);
    const aligned = [...element.querySelectorAll('th, p')].map(
      (each) => getComputedStyle(each).textAlign,
    );
    expect(aligned[0]).not.toBe('right');
    expect(aligned.slice(1)).toEqual(['right', 'right']);
  });
});

describe('cell styles in the editor (ADR 0181)', () => {
  const STATUS: RecordType = {
    name: 'risk',
    label: 'Risk',
    fields: [
      { name: 'name', label: 'Name', type: { kind: 'text' }, required: true },
      {
        name: 'status',
        label: 'Status',
        type: { kind: 'choice', values: ['open', 'closed'] },
        styles: { open: 'alarm' },
        required: false,
      },
    ],
  };
  const styled = (): string[] =>
    [...element.querySelectorAll('[class*="stanza-cell-"]')].map(
      (cell) => `${cell.tagName} ${cell.textContent}`,
    );

  it('give the cell of a value its class, in a table of data', () => {
    const table = (type: string): string =>
      `---\nkeimeno-format: 1\n---\n\n<!-- keimeno: #tb00000003${type} -->\n| Name | Status |\n| --- | --- |\n| Fire | open |\n| Flood | closed |\n`;
    open(table(' type="risk"'), [STATUS]);
    expect(styled()).toEqual(['TD open']);
    editor?.destroy();
    open(table(''), [STATUS]);
    expect(styled()).toEqual([]);
  });

  it('give the chosen value of a form its class', () => {
    open(
      '---\nkeimeno-format: 1\n---\n\n<!-- keimeno: #tb00000004 form="risk" -->\n| Name | Fire |\n| --- | --- |\n| Status | open |\n',
      [STATUS],
    );
    expect(element.querySelectorAll('td.stanza-cell-alarm, th.stanza-cell-alarm')).toHaveLength(1);
  });

  it('give the labels of a form the width that fits them (ADR 0182)', () => {
    open(
      '---\nkeimeno-format: 1\n---\n\n<!-- keimeno: #tb00000005 form="risk" widths="40 60" -->\n| Name | Fire |\n| --- | --- |\n| Status | open |\n',
      [STATUS],
    );
    const label = element.querySelector<HTMLElement>('.stanza-form-label');
    expect(label?.style.width).toBe('40%');
  });
});
