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
stanza-format: 1
---

<!-- stanza: #tb00000001 align="- right" -->
| Name | Status |
| --- | --- |
| Fire | open |

<!-- stanza: #tb00000002 type="risk" -->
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
    expect(columnAlignCss()).toContain(
      'table.stanza-align-2-right > tbody > tr > :nth-child(2) p { text-align: right; }',
    );
  });
});
