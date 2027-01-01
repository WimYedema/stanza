import { describe, expect, it } from 'vitest';
import type { RecordType, Table } from '@stanza/core';
import { parseDocument, serializeDocument } from '@stanza/format';
import type { LoadedProject } from '@stanza/project';
import { newColumnProperty, otherUsesOfType, withColumn } from './table-column.js';

const TEXT = `---
stanza-format: 1
title: "Pumps"
---

<!-- stanza: #aaaaaaaaa1 type="pump" -->
| Name | Flow | key |
| --- | --- | --- |
| P1 | 4 | k1 |
`;

const PUMP: RecordType = {
  name: 'pump',
  label: 'Pump',
  fields: [
    { name: 'name', label: 'Name', type: { kind: 'text' }, required: false },
    { name: 'flow', label: 'Flow', type: { kind: 'number' }, required: false },
  ],
};

const tableOf = (text: string): Table => {
  const table = parseDocument(text).document.blocks.find((block) => block.type === 'table');
  if (table?.type !== 'table') throw new Error('no table');
  return table;
};

describe('+ Column on a table of data (ADR 0160)', () => {
  it('adds "New column" after the property of the column before it', () => {
    const table = tableOf(TEXT);
    expect(newColumnProperty(PUMP, table, 1)).toEqual({
      name: 'new-column',
      label: 'New column',
      at: 1,
    });
    // After the last column of the author's, before Stanza's own key, which is no property.
    expect(newColumnProperty(PUMP, table, 2).at).toBe(2);
    expect(newColumnProperty(PUMP, table, 0).at).toBe(2);
  });

  it('numbers the label when the type has one of that name', () => {
    const type: RecordType = {
      ...PUMP,
      fields: [
        ...PUMP.fields,
        { name: 'new-column', label: 'New column', type: { kind: 'text' }, required: false },
      ],
    };
    expect(newColumnProperty(type, tableOf(TEXT), 2)).toMatchObject({
      name: 'new-column-2',
      label: 'New column 2',
    });
  });

  it('puts an empty column with the label in the table, at its place', () => {
    const table = withColumn(tableOf(TEXT), 2, 'New column');
    const document = parseDocument(TEXT).document;
    const text = serializeDocument({ ...document, blocks: [table] });
    expect(text).toContain('| Name | Flow | New column | key |');
    expect(text).toContain('| P1 | 4 |  | k1 |');
  });

  it('counts the other tables, sections and files of the type, not the table itself', () => {
    const document = parseDocument(TEXT).document;
    const loaded = (documents: number, data: readonly object[] = []): LoadedProject =>
      ({
        documents: [
          { path: 'documents/pumps.stanza.md', document },
          ...Array.from({ length: documents }, (_, at) => ({
            path: `documents/other-${String(at)}.stanza.md`,
            document,
          })),
        ],
        settings: { recordTypes: [PUMP], data },
      }) as unknown as LoadedProject;
    const own = { path: 'documents/pumps.stanza.md', document, table: 'aaaaaaaaa1' };
    expect(otherUsesOfType(loaded(0), 'pump', own)).toBe(0);
    expect(otherUsesOfType(loaded(2), 'pump', own)).toBe(2);
    // The entry ADR 0145 wrote for the table itself is no other use; a file of data is.
    const entries = [
      { name: 'pump', type: 'pump', source: 'documents/pumps.stanza.md#aaaaaaaaa1' },
      { name: 'spares', type: 'pump', source: 'data/pumps.csv' },
    ];
    expect(otherUsesOfType(loaded(0, entries), 'pump', own)).toBe(1);
  });
});
