// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStanzaEditor, type StanzaEditor } from '@stanza/editor';
import type { Diagnostic, RecordType } from '@stanza/core';
import { parseDocument, parseStylesheet } from '@stanza/format';
import type { DataSetView } from '../../shared/protocol.js';
import { documentDataSection, recordSection, setOfTable } from './data-sections.js';

const stylesheet = parseStylesheet(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../../../../fixtures/example-project/styles/default.yaml',
    ),
    'utf8',
  ).replaceAll('\r\n', '\n'),
).stylesheet;

const TEXT = `---
stanza-format: 2
title: "Register"
---

Some text.

<!-- stanza: #t1abcdefgh type="risk" -->
| No. | Status | Owner |
| --- | --- | --- |
| R-1 | open | Ann |
| R-2 | wilted | |

<!-- stanza: #f1abcdefgh form="risk" -->
| No. | R-9 |
| --- | --- |
| Status | open |

\`\`\`stanza-view
data: risks
filter: { status: open }
\`\`\`
`;

const RISK: RecordType = {
  name: 'risk',
  label: 'Risk',
  key: 'number',
  fields: [
    { name: 'number', label: 'No.', type: { kind: 'text' }, required: true },
    { name: 'title', label: 'Title', type: { kind: 'text' }, required: false },
    {
      name: 'status',
      label: 'Status',
      type: { kind: 'choice', values: ['open', 'closed'] },
      required: true,
    },
    { name: 'owner', label: 'Owner', type: { kind: 'reference', to: 'owner' }, required: false },
  ],
};

const SETS: readonly DataSetView[] = [
  {
    name: 'risks',
    catalogued: true,
    hasErrors: true,
    type: { name: 'risk', label: 'Risk', fields: [] },
    records: [
      { values: {}, source: { path: 'register.stanza.md', nodeId: 't1abcdefgh' } },
      { values: {}, source: { path: 'register.stanza.md', nodeId: 't1abcdefgh' } },
    ],
  },
];

const PROBLEM: Diagnostic = {
  severity: 'error',
  code: 'value-not-allowed',
  message: 'Status "wilted" is not one of open, closed.',
  path: 'risks.2.status',
};

let editor: StanzaEditor;
const openData = vi.fn();
const host = () => ({ recordTypes: [RISK], dataSets: SETS, openData });

beforeEach(() => {
  const element = document.createElement('div');
  document.body.append(element);
  editor = createStanzaEditor({ element, stylesheet, document: parseDocument(TEXT).document });
  openData.mockClear();
});
afterEach(() => {
  editor.destroy();
  document.body.replaceChildren();
});

const text = (parts: readonly HTMLElement[]): string[] =>
  parts.map((part) => part.textContent.replace(/\s+/g, ' ').trim());
const click = (parts: readonly HTMLElement[], label: string): void => {
  const found = parts
    .flatMap((part) => [...part.querySelectorAll('button')])
    .find((button) => button.textContent === label);
  if (found === undefined) throw new Error(`No button "${label}".`);
  found.click();
};

describe('recordSection', () => {
  it('gives the record of the row at the cursor, its fields in the order of the type', () => {
    editor.setPosition({ block: 1, offset: 0 });
    const path = editor.getSelectionPath();
    const table = path.find((level) => level.kind === 'table');
    if (table === undefined) throw new Error('No table.');
    expect(table.recordType).toBe('risk');
    expect(table.header).toEqual(['No.', 'Status', 'Owner']);
    // Row 2 of the table is the second record.
    const row = {
      kind: 'row' as const,
      label: 'Row 3',
      chosen: false,
      index: 2,
      cells: ['R-2', 'wilted', ''],
    };
    const parts = recordSection(
      [...path.filter((level) => level.kind !== 'row'), row],
      table,
      [PROBLEM],
      host(),
    );
    expect(text(parts)).toEqual([
      'Record typeRisk',
      'Data setrisks',
      'Record 2',
      'No. *R-2text',
      'Titleno columntext',
      'Status *wiltedone of open, closed',
      'Owner—a key of owner',
      '1 problem',
      PROBLEM.message,
      'Edit record typeShow data set',
    ]);
    click(parts, 'Edit record type');
    expect(openData).toHaveBeenCalledWith({ recordType: 'risk' });
    click(parts, 'Show data set');
    expect(openData).toHaveBeenLastCalledWith({ set: 'risks' });
  });

  it('asks for a row in the header row, and says when the type does not exist', () => {
    editor.setPosition({ block: 1, offset: 0 });
    const path = editor.getSelectionPath();
    const table = path.find((level) => level.kind === 'table');
    if (table === undefined) throw new Error('No table.');
    expect(text(recordSection(path, table, [], host()))).toContain(
      'Put the cursor in a row to see its record.',
    );
    expect(
      text(recordSection(path, table, [], { recordTypes: [], dataSets: [], openData })),
    ).toContain('risk is no record type of the project.');
  });

  it('gives a row of a table of records its place and cells in the path', () => {
    editor.setPosition({ block: 1, offset: 0 });
    const row = editor.getSelectionPath().find((level) => level.kind === 'row');
    expect(row?.index).toBe(0);
    expect(row?.cells).toEqual(['No.', 'Status', 'Owner']);
  });
});

describe('documentDataSection', () => {
  it('lists the tables of records, forms and views with their records and problems', () => {
    const blocks = editor.getDocument().document?.blocks ?? [];
    const section = documentDataSection(blocks, new Map([['t1abcdefgh', 2]]), host());
    if (section === undefined) throw new Error('No section.');
    expect([...section.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'Table of risk 2 records · risks · 2 problems Open',
      'Form risk Open',
      'View of risks grid · 2 records in the set Open',
    ]);
    const open = [...section.querySelectorAll('button')];
    open[0]?.click();
    expect(openData).toHaveBeenCalledWith({ set: 'risks' });
    open[1]?.click();
    expect(openData).toHaveBeenLastCalledWith({ recordType: 'risk' });
  });

  it('is left out of a document without data', () => {
    expect(documentDataSection(parseDocument('Text.\n').document.blocks, new Map(), host())).toBe(
      undefined,
    );
  });

  it('finds the set of a table by its ID', () => {
    expect(setOfTable(SETS, 't1abcdefgh')).toBe('risks');
    expect(setOfTable(SETS, 'zzzzzzzzzz')).toBeUndefined();
    expect(setOfTable(SETS, undefined)).toBeUndefined();
  });
});
