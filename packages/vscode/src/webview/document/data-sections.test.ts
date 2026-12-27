// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStanzaEditor, type RecordView, type StanzaEditor } from '@stanza/editor';
import type { Diagnostic, RecordType } from '@stanza/core';
import { parseDocument, parseStylesheet } from '@stanza/format';
import type { DataSetView } from '../../shared/protocol.js';
import {
  createDataSetSection,
  dataSetName,
  documentDataSection,
  keyPrefix,
  ownData,
  recordSection,
  sectionRecordSection,
  setOfTable,
} from './data-sections.js';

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
      'Each row is aRisk',
      'Row 2',
      'No. *R-2',
      'Titleno column',
      'Status *wilted',
      'Owner— a link to owner',
      '1 problem',
      PROBLEM.message,
      'Edit columns…Show all risks',
    ]);
    click(parts, 'Edit columns…');
    expect(openData).toHaveBeenCalledWith({ recordType: 'risk' });
    click(parts, 'Show all risks');
    expect(openData).toHaveBeenLastCalledWith({ set: 'risks' });
  });

  it('asks for a row in the header row, and says when the type does not exist', () => {
    editor.setPosition({ block: 1, offset: 0 });
    const path = editor.getSelectionPath();
    const table = path.find((level) => level.kind === 'table');
    if (table === undefined) throw new Error('No table.');
    expect(text(recordSection(path, table, [], host()))).toContain(
      'Put the cursor in a row to see its values.',
    );
    expect(
      text(recordSection(path, table, [], { recordTypes: [], dataSets: [], openData })),
    ).toContain(
      "The project has no type risk. Check the name in the table's settings, or add it in the data editor.",
    );
  });

  it('offers + Column, which adds a property to the type too (ADR 0160)', () => {
    editor.setPosition({ block: 1, offset: 0 });
    const path = editor.getSelectionPath();
    const table = path.find((level) => level.kind === 'table');
    if (table === undefined) throw new Error('No table.');
    const addColumn = vi.fn<(table: string) => void>();
    const parts = recordSection(path, table, [], { ...host(), addColumn });
    expect(text(parts).at(-1)).toBe('+ ColumnEdit columns…Show all risks');
    click(parts, '+ Column');
    expect(addColumn).toHaveBeenCalledWith('t1abcdefgh');
  });

  it("offers Show keys for a table with Stanza's own key, for the person (B-447)", () => {
    editor.setPosition({ block: 1, offset: 0 });
    const path = editor.getSelectionPath();
    const table = path.find((level) => level.kind === 'table');
    if (table === undefined) throw new Error('No table.');
    const showKeys = vi.fn();
    const box = (parts: readonly HTMLElement[]): HTMLInputElement | undefined =>
      parts.flatMap((part) => [...part.querySelectorAll('input[type="checkbox"]')])[0] as
        HTMLInputElement | undefined;
    // A type with a key of its own: its IDs are in the table, so there is nothing to show.
    expect(box(recordSection(path, table, [], { ...host(), showKeys }))).toBeUndefined();
    const ownKey: RecordType = { name: RISK.name, label: RISK.label, fields: RISK.fields };
    const parts = recordSection(path, table, [], {
      ...host(),
      recordTypes: [ownKey],
      keysShown: false,
      showKeys,
    });
    expect(text(parts)).toContain('IDs Show keys');
    document.body.append(...parts);
    const toggle = box(parts);
    expect(toggle?.checked).toBe(false);
    toggle?.click();
    expect(showKeys).toHaveBeenCalledWith(true);
    const on = recordSection(path, table, [], {
      ...host(),
      recordTypes: [ownKey],
      keysShown: true,
      showKeys,
    });
    expect(box(on)?.checked).toBe(true);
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

/** Records in sections (ADR 0118) with their keys in the headings (ADR 0126), B-356. */
describe('sectionRecordSection', () => {
  const ITEM: RecordType = {
    name: 'backlog-item',
    label: 'Backlog item',
    key: 'number',
    fields: [
      { name: 'number', label: 'Number', type: { kind: 'text' }, required: true, sequence: 'B-0' },
      { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
      { name: 'size', label: 'Size', type: { kind: 'choice', values: ['S', 'M'] }, required: true },
      { name: 'theme', label: 'Theme', type: { kind: 'text' }, required: false },
      { name: 'text', label: 'Text', type: { kind: 'rich-text' }, required: false },
    ],
  };
  const BACKLOG = `---
stanza-format: 1
title: "Backlog"
---

<!-- stanza: #g1abcdefgh -->
# Data

<!-- stanza: #h1abcdefgh -->
## B-7: First item

- size: M

The text of the first item.

<!-- stanza: #h2abcdefgh -->
## B-8: Second item
`;
  const ITEMS: readonly DataSetView[] = [
    {
      name: 'backlog',
      catalogued: true,
      hasErrors: false,
      type: { name: 'backlog-item', label: 'Backlog item', fields: [] },
      records: [
        { values: {}, source: { path: 'backlog.stanza.md', nodeId: 'h1abcdefgh' } },
        { values: {}, source: { path: 'backlog.stanza.md', nodeId: 'h2abcdefgh' } },
      ],
    },
  ];
  const items = () => ({ recordTypes: [ITEM], dataSets: ITEMS, openData });
  let backlog: StanzaEditor;

  beforeEach(() => {
    const element = document.createElement('div');
    document.body.append(element);
    backlog = createStanzaEditor({
      element,
      stylesheet,
      document: parseDocument(BACKLOG).document,
      recordTypes: [ITEM],
      records: {
        document: {
          rule: {
            type: 'backlog-item',
            level: 2,
            body: 'text',
            group: { level: 1, field: 'theme' },
            heading: '{number}: {title}',
          },
          recordType: ITEM,
        },
      },
    });
  });
  afterEach(() => {
    backlog.destroy();
  });

  it('gives the record that holds the cursor, from its heading to the end of its text', () => {
    backlog.setPosition({ block: 3, offset: 0 });
    const record = backlog.getRecordAt();
    expect(record).toMatchObject({ key: 'B-7', title: 'First item', body: true });
    if (record === undefined) throw new Error('No record.');
    const parts = sectionRecordSection(record, [], items());
    expect(text(parts)).toEqual([
      'Each section is aBacklog item',
      'Backlog item B-7',
      'Number *B-7',
      'Title *First item',
      'Size *M',
      'ThemeData',
      'Textthe text under the list',
      'Edit properties…Show all backlog',
    ]);
    click(parts, 'Show all backlog');
    expect(openData).toHaveBeenLastCalledWith({ set: 'backlog' });
  });

  it('says what a property takes while it has no value, links by the label of their type (B-522)', () => {
    backlog.setPosition({ block: 3, offset: 0 });
    const record = backlog.getRecordAt();
    if (record === undefined) throw new Error('No record.');
    const linked: RecordType = {
      ...ITEM,
      fields: [
        ...ITEM.fields,
        {
          name: 'needs',
          label: 'Needs',
          type: { kind: 'list', of: { kind: 'reference', to: ITEM.name } },
          required: false,
        },
      ],
    };
    const parts = text(
      sectionRecordSection({ ...record, fields: [] }, [], { ...items(), recordTypes: [linked] }),
    );
    expect(parts).toContain('Size *— one of S, M');
    expect(parts).toContain('Needs— links to Backlog item');
  });

  it('offers Add field for a line that names no field, with the type its value suggests', () => {
    backlog.destroy();
    const element = document.createElement('div');
    document.body.append(element);
    backlog = createStanzaEditor({
      element,
      stylesheet,
      document: parseDocument(BACKLOG.replace('- size: M\n', '- size: M\n- due: 2026-12\n'))
        .document,
      recordTypes: [ITEM],
      records: {
        document: {
          rule: { type: 'backlog-item', level: 2, body: 'text', heading: '{number}: {title}' },
          recordType: ITEM,
        },
      },
    });
    backlog.setPosition({ block: 3, offset: 0 });
    const record = backlog.getRecordAt();
    if (record === undefined) throw new Error('No record.');
    expect(record.unknown).toEqual([{ name: 'due', value: '2026-12', place: 3 }]);
    const addField = vi.fn();
    const parts = sectionRecordSection(record, [], { ...items(), addField });
    const select = parts
      .flatMap((part) => [...part.querySelectorAll('select')])
      .find((each) => each.getAttribute('aria-label') === 'Type of due');
    expect(select?.value).toBe('month');
    expect(text(parts)).toContain(
      'Add property sets it up for every Backlog item in the file its type is in, stanza.yaml or types/, and saves the file.',
    );
    click(parts, 'Add property due');
    expect(addField).toHaveBeenCalledWith({
      recordType: 'backlog-item',
      name: 'due',
      guess: 'month',
      at: 3,
    });
  });

  it('gives no record above the first heading of the records', () => {
    backlog.setPosition({ block: 0, offset: 0 });
    expect(backlog.getRecordAt()).toBeUndefined();
  });

  it('counts the records in sections in the data of the document', () => {
    const blocks = backlog.getDocument().document?.blocks ?? [];
    const section = documentDataSection(
      blocks,
      new Map([['h2abcdefgh', 1]]),
      items(),
      backlog.getRecords(),
    );
    expect([...(section?.querySelectorAll('li') ?? [])].map((li) => li.textContent)).toEqual([
      'Backlog item sections 2 sections with properties · backlog · 1 problem Open',
    ]);
  });
});

describe('records under headings that say so (ADR 0176)', () => {
  const type = (name: string, label: string): RecordType => ({
    name,
    label,
    fields: [
      { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
      { name: 'size', label: 'Size', type: { kind: 'text' }, required: false },
    ],
  });
  const types = [type('need', 'Need'), type('risk', 'Risk')];
  const NOTE = `---
stanza-format: 3
---

# Note

<!-- stanza: #n1abcdefgh records="need" set="needs" -->
## Needs

<!-- stanza: #n2abcdefgh -->
### Sign in once

- size: M

<!-- stanza: #n3abcdefgh records="risk" -->
## Risks

<!-- stanza: #n4abcdefgh -->
### Late

<!-- stanza: #n5abcdefgh -->
### Costly
`;
  const NEEDS: DataSetView = {
    name: 'needs',
    catalogued: true,
    hasErrors: false,
    type: { name: 'need', label: 'Need', fields: [] },
    records: [],
  };
  let note: StanzaEditor;

  beforeEach(() => {
    const element = document.createElement('div');
    document.body.append(element);
    note = createStanzaEditor({
      element,
      stylesheet,
      document: parseDocument(NOTE).document,
      recordTypes: types,
      records: { types },
    });
  });
  afterEach(() => {
    note.destroy();
  });

  it('gives the record at the cursor with the set its section names, and none in the prose', () => {
    const openData = vi.fn();
    note.setPosition({ block: 3, offset: 0 });
    const record = note.getRecordAt();
    if (record === undefined) throw new Error('No record.');
    const parts = sectionRecordSection(record, [], {
      recordTypes: types,
      dataSets: [NEEDS],
      openData,
    });
    expect(text(parts).join(' ')).toContain('Need');
    click(parts, 'Show all needs');
    expect(openData).toHaveBeenCalledWith({ set: 'needs' });
    note.setPosition({ block: 0, offset: 0 });
    expect(note.getRecordAt()).toBeUndefined();
  });

  it('gives an entry for each list in the data of the document', () => {
    const host = { recordTypes: types, dataSets: [NEEDS], openData: vi.fn() };
    const section = documentDataSection([], new Map(), host, note.getRecords());
    expect([...(section?.querySelectorAll('li') ?? [])].map((li) => li.textContent)).toEqual([
      'Need sections 1 section with properties · needs Open',
      'Risk sections 2 sections with properties Open',
    ]);
  });

  it('does not offer a type for the whole document, which would refuse its sections', () => {
    const heading = { kind: 'section', label: '§ Risks', level: 2, pos: 0, chosen: true } as const;
    const host = { recordTypes: types, dataSets: [], openData: vi.fn() };
    const { document: written } = parseDocument(NOTE);
    expect(createDataSetSection(written, heading, host, vi.fn())).toEqual([]);
  });
});

describe('createDataSetSection (ADR 0127)', () => {
  const document = parseDocument(`---
stanza-format: 1
title: "Garden plans"
---

# Plans

## T-2: Paint the shed

## Fix the gate
`).document;
  const host = { recordTypes: [] as RecordType[], dataSets: [], openData: vi.fn() };
  const heading = {
    kind: 'section' as const,
    label: '§ Fix the gate',
    level: 2,
    pos: 20,
    chosen: true,
    text: 'Fix the gate',
  };

  it('makes the name from the title and the prefix from a key', () => {
    expect(dataSetName('Garden plans')).toBe('garden-plans');
    expect(dataSetName('2026')).toBe('items');
    expect(keyPrefix('B-12: Fix it', 'backlog')).toBe('B-');
    expect(keyPrefix('Fix it', 'backlog')).toBe('B-');
  });

  it('says what it will do, and asks the host', () => {
    const create = vi.fn();
    const parts = createDataSetSection(document, heading, host, create);
    expect(text(parts).join(' ')).toContain(
      'Sets up the type garden-plans in types/garden-plans.yaml, and its sections and set in stanza.yaml, and saves them. In this document, sets its type to garden-plans, and gives 1 heading an ID, from G-1. 2 sections at level 2 get properties.',
    );
    click(parts, 'Add properties to these sections');
    expect(create).toHaveBeenCalledWith({ name: 'garden-plans', level: 2, prefix: 'G-' });
  });

  it('refuses a name the project has, and is not offered in a document with a type', () => {
    const taken = { ...host, recordTypes: [{ name: 'garden-plans', label: 'x', fields: [] }] };
    const parts = createDataSetSection(document, heading, taken, vi.fn());
    expect(text(parts).join(' ')).toContain('The project already has garden-plans.');
    const typed = { ...document, meta: { ...document.meta, type: 'plans' } };
    expect(createDataSetSection(typed, heading, host, vi.fn())).toEqual([]);
  });

  it('is offered with the cursor in the heading, where the path has it as a block (B-379)', () => {
    const block = { ...heading, kind: 'block' as const, label: '¶ heading-2' };
    expect(text(createDataSetSection(document, block, host, vi.fn())).join(' ')).toContain(
      '2 sections at level 2 get properties.',
    );
    const paragraph = { kind: 'block' as const, label: '¶ body', pos: 3, chosen: true };
    expect(createDataSetSection(document, paragraph, host, vi.fn())).toEqual([]);
  });
});

describe('ownData (B-363)', () => {
  const record = {
    recordType: 'backlog-item',
    key: 'B-1',
    title: 'One',
    fields: [],
    body: false,
    headingId: 'hd00000001',
    unknown: [],
  } as unknown as RecordView;
  const set = {
    name: 'backlog',
    catalogued: true,
    hasErrors: false,
    type: { name: 'backlog-item', label: 'Backlog item', fields: [] },
    records: [{ source: { path: 'b.stanza.md', nodeId: 'hd00000001' }, values: {} }],
  } as unknown as DataSetView;

  it('opens at the set of the records, else their type, else as it is', () => {
    expect(ownData([record], [set])).toEqual({ set: 'backlog' });
    expect(ownData([record], [])).toEqual({ recordType: 'backlog-item' });
    expect(ownData([], [set])).toEqual({});
  });
});
