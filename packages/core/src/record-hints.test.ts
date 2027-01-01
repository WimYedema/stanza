import { describe, expect, it } from 'vitest';
import type { Block, HeadingLevel } from './document.js';
import { findRecordHints, type RecordHintContext } from './record-hints.js';

const text = (value: string) => [{ type: 'text' as const, text: value, marks: [] }];
const heading = (level: HeadingLevel, title: string): Block => ({
  type: 'heading',
  level,
  content: text(title),
});
const para = (value: string): Block => ({ type: 'paragraph', content: text(value) });
const list = (...lines: string[]): Block => ({
  type: 'list',
  kind: 'bulleted',
  items: lines.map((line) => ({ blocks: [{ type: 'paragraph', content: text(line) }] })),
});

const untyped: RecordHintContext = { typed: false };
const kinds = (blocks: readonly Block[], context = untyped, only?: (index: number) => boolean) =>
  findRecordHints(blocks, context, only).map((hint) => `${hint.kind}@${String(hint.first)}`);

describe('findRecordHints: Create records (item 360, ADR 0134)', () => {
  it('offers it on a heading that starts with a key, once per level, and opens Create data set', () => {
    const blocks = [heading(2, 'B-1: First'), para('Text.'), heading(2, 'B-2: Second')];
    const [hint] = findRecordHints(blocks, untyped);
    expect(hint).toMatchObject({
      kind: 'create-records',
      first: 0,
      label: 'Add properties to these sections…',
      conversion: { type: 'open', action: 'create-data-set' },
    });
    expect(kinds(blocks)).toEqual(['create-records@0']);
    // Only a heading that was touched gets it.
    expect(kinds(blocks, untyped, (index) => index === 2)).toEqual(['create-records@2']);
    expect(kinds(blocks, untyped, (index) => index === 1)).toEqual([]);
  });

  it('offers it on headings with lists of name: value lines, when two or more have them', () => {
    const blocks = [
      heading(2, 'Pumps'),
      list('size: M', 'owner: Ann'),
      heading(2, 'Intake'),
      list('size: S'),
    ];
    // Touching the list is enough; the hint goes on its heading.
    expect(kinds(blocks, untyped, (index) => index === 3)).toEqual(['create-records@2']);
    expect(findRecordHints(blocks, untyped)[0]?.why).toMatch(/name: value lines/);
    expect(kinds(blocks.slice(0, 2))).toEqual([]);
    const notFields = [...blocks.slice(0, 3), list('A plain point.')];
    expect(kinds(notFields)).toEqual([]);
  });

  it('is not offered in a document with a type, or on a heading without a key', () => {
    expect(kinds([heading(2, 'B-1: First')], { typed: true })).toEqual([]);
    expect(kinds([heading(2, 'Background: why')])).toEqual([]);
  });
});

describe('findRecordHints: Create records under a heading (ADR 0177)', () => {
  const blocks = [
    heading(1, 'Note'),
    heading(2, 'Requirements'),
    heading(3, 'REQ-1: First'),
    heading(3, 'REQ-2: Second'),
    heading(2, 'Actions'),
    heading(3, 'A-1: Call'),
    heading(2, 'B-1: A chapter'),
  ];

  it('is offered once under each heading, and once for the whole document', () => {
    expect(kinds(blocks)).toEqual(['create-records@2', 'create-records@5', 'create-records@6']);
  });

  it('is not offered on a chapter of a document with a type, or beside a section of records', () => {
    expect(kinds(blocks, { typed: true })).toEqual(['create-records@2', 'create-records@5']);
    const part = { level: 3, recordType: 'action', fields: new Set<string>(), first: 5, last: 6 };
    expect(kinds(blocks, { typed: false, records: [part] })).toEqual(['create-records@2']);
  });

  it('is not offered on a heading that skips a level', () => {
    expect(kinds([heading(1, 'Note'), heading(2, 'Part'), heading(4, 'A-1: Deep')])).toEqual([]);
  });
});

describe('findRecordHints: Add field (item 360, ADR 0134)', () => {
  const records: RecordHintContext = {
    typed: true,
    records: [
      {
        level: 3,
        recordType: 'backlog-item',
        fields: new Set(['size', 'done']),
        first: 0,
        last: 100,
      },
    ],
  };

  it('offers it on a list of fields with a line that names no field, and opens the record', () => {
    const blocks = [heading(3, 'B-1: First'), list('size: M', 'owner: Ann'), para('Body.')];
    expect(findRecordHints(blocks, records)).toEqual([
      expect.objectContaining({
        kind: 'add-field',
        first: 1,
        last: 1,
        label: 'Add property owner…',
        conversion: { type: 'open', action: 'add-field' },
      }),
    ]);
    const two = [heading(3, 'B-1: First'), list('owner: Ann', 'team: Pumps')];
    expect(findRecordHints(two, records)[0]?.label).toBe('Add properties…');
  });

  it('is offered only on a list that was touched, under a heading at the level of the records', () => {
    const blocks = [heading(3, 'B-1: First'), list('owner: Ann')];
    expect(kinds(blocks, records, (index) => index === 0)).toEqual([]);
    expect(kinds([heading(2, 'Theme'), list('owner: Ann')], records)).toEqual([]);
    expect(kinds([heading(3, 'B-1: First'), list('size: M')], records)).toEqual([]);
  });

  it('looks at the parts whose sections are records for it, and at the rest for Create records', () => {
    const blocks = [
      heading(1, 'Note'),
      heading(2, 'Requirements'),
      heading(3, 'REQ-1: First'),
      list('size: M', 'owner: Ann'),
      heading(2, 'Actions'),
      heading(3, 'A-1: First'),
      list('size: M', 'owner: Ann'),
    ];
    const part = { level: 3, recordType: 'requirement', fields: new Set(['size']) };
    const context = { typed: false, records: [{ ...part, first: 2, last: 4 }] };
    const found = findRecordHints(blocks, context);
    expect(found.map((hint) => `${hint.kind}@${String(hint.first)}`)).toEqual([
      'add-field@3',
      'create-records@5',
    ]);
    // The rest can get properties in a document with a type too (ADR 0177).
    expect(findRecordHints(blocks, { ...context, typed: true })).toHaveLength(2);
  });
});
