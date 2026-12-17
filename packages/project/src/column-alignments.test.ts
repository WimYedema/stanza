import { describe, expect, it } from 'vitest';
import type { Document, RecordType, Table, TableCell } from '@stanza/core';
import { withColumnAlignments } from './column-alignments.js';

const cell = (text: string): TableCell => ({
  blocks: [{ type: 'paragraph', content: [{ type: 'text', text, marks: [] }] }],
});
const table = (over: Partial<Table> = {}): Table => ({
  type: 'table',
  header: [cell('Name'), cell('Cost')],
  rows: [[cell('Fire'), cell('12')]],
  ...over,
});
const RISK: RecordType = {
  name: 'risk',
  label: 'Risk',
  fields: [
    { name: 'name', label: 'Name', type: { kind: 'text' }, required: true },
    { name: 'cost', label: 'Cost', type: { kind: 'number' }, required: false },
  ],
};
const aligned = (blocks: Document['blocks']) =>
  withColumnAlignments({ meta: { fields: {} }, blocks }, [RISK]).blocks.map((block) =>
    block.type === 'table' ? block.align : undefined,
  );

describe('the alignment of the columns in a build (ADR 0154)', () => {
  it('aligns a number field of a typed table right, unless align says otherwise', () => {
    expect(aligned([table({ recordType: 'risk' })])).toEqual([['default', 'right']]);
    expect(aligned([table({ recordType: 'risk', align: ['center', 'left'] })])).toEqual([
      ['center', 'left'],
    ]);
  });

  it('leaves a table without a type, or of an unknown type, as it is', () => {
    expect(aligned([table(), table({ recordType: 'nothing' })])).toEqual([undefined, undefined]);
  });
});
