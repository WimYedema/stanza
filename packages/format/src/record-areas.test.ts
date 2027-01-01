import { describe, expect, it } from 'vitest';
import { recordAreas, type NodeId, type RecordType } from '@stanza/core';
import {
  addSectionRecord,
  completeRecordSections,
  parseDocument,
  parseProject,
  sectionRecords,
  serializeDocument,
  setSectionRecord,
} from './index.js';

const REQUIREMENT = parseProject(`keimeno-format: 1
title: 'P'
stylesheet: 's.yaml'
record-types:
  requirement:
    key: number
    fields:
      number: { type: text, sequence: 'REQ-0', required: true }
      title: { type: text, required: true }
      priority: { type: choice, values: [low, high] }
      owner: { type: text }
      text: { type: rich-text }
`).settings.recordTypes?.[0] as RecordType;

const NOTE = `---
keimeno-format: 3
---

<!-- keimeno: #aaaaaaaaaa -->
# Design

<!-- keimeno: #bbbbbbbbbb records="requirement" set="needs" body="text" -->
## Requirements

Agreed on 12 May.

<!-- keimeno: #cccccccccc -->
### REQ-1: Single sign-on

- priority: high

A user signs in once.

<!-- keimeno: #dddddddddd -->
## Costs

<!-- keimeno: #eeeeeeeeee -->
### REQ-7: Not a record
`;
const placeIn = (text: string) => {
  const { document } = parseDocument(text);
  const { areas } = recordAreas(document, { recordTypes: [REQUIREMENT], documentTypes: [] });
  const [area] = areas;
  if (area === undefined) throw new Error('No records.');
  return { document, area, recordType: REQUIREMENT };
};

describe('records="…" on a heading (ADR 0176)', () => {
  it('is read, and written back as it was', () => {
    const { document, diagnostics } = parseDocument(NOTE);
    expect(diagnostics).toEqual([]);
    expect(document.blocks[1]).toMatchObject({
      type: 'heading',
      records: { type: 'requirement', set: 'needs', body: 'text' },
    });
    expect(serializeDocument(document)).toBe(NOTE);
  });

  it('makes a document format 3, which an older Stanza refuses, and no other', () => {
    const older = parseDocument(NOTE.replace('keimeno-format: 3', 'keimeno-format: 1'));
    expect(older.diagnostics).toEqual([]);
    expect(serializeDocument(older.document)).toBe(NOTE);
    const plain = NOTE.replace(/ records="[^>]*body="text"/, '');
    expect(serializeDocument(parseDocument(plain).document)).toContain('keimeno-format: 1\n');
  });

  it('is refused on any other block, and body needs it', () => {
    const codes = (annotation: string, block: string): string[] =>
      parseDocument(
        `---\nkeimeno-format: 1\n---\n\n<!-- keimeno: ${annotation} -->\n${block}\n`,
      ).diagnostics.map((each) => each.code);
    expect(codes('records="requirement"', 'Text.')).toEqual(['records-not-heading']);
    expect(codes('records="requirement"', '| A |\n| --- |')).toEqual(['records-not-heading']);
    expect(codes('body="text"', '## A')).toEqual(['records-not-heading']);
    expect(codes('records="Not a name"', '## A')).toEqual(['annotation-invalid-type']);
    expect(codes('type="requirement"', '## A')).toEqual(['type-not-table']);
  });

  it('gives the records under the heading, and only those', () => {
    const { document, area, recordType } = placeIn(NOTE);
    const { records, problems } = sectionRecords(document, area, recordType);
    expect(problems).toEqual([]);
    expect(records.map((record) => Object.fromEntries(record.values))).toEqual([
      { number: 'REQ-1', title: 'Single sign-on', priority: 'high', text: 'A user signs in once.' },
    ]);
  });

  it('is completed by stanza format: the key in the heading and the fields in order', () => {
    const { document, area, recordType } = placeIn(
      NOTE.replace(
        '### REQ-1: Single sign-on\n\n- priority: high',
        '### Single sign-on\n\n- owner: Ann\n- number: REQ-1\n- priority: high',
      ).replace(
        '### REQ-7: Not a record\n',
        '### Not a record\n\n- owner: Ann\n- priority: high\n',
      ),
    );
    const text = serializeDocument(completeRecordSections(document, area, recordType));
    expect(text).toContain('### REQ-1: Single sign-on\n\n- priority: high\n- owner: Ann\n');
    expect(text).toContain('### Not a record\n\n- owner: Ann\n- priority: high\n');
  });

  it('takes a changed and a new record, also the first one', () => {
    const place = placeIn(NOTE);
    const changed = setSectionRecord(place, 'REQ-1', { priority: 'low' });
    expect(changed.ok && serializeDocument(changed.document)).toBe(
      NOTE.replace('priority: high', 'priority: low'),
    );
    const id = 'ffffffffff' as NodeId;
    const values = { number: 'REQ-2', title: 'Sign out', text: 'At once.' };
    const section = `<!-- keimeno: #ffffffffff -->\n### REQ-2: Sign out\n\nAt once.\n\n`;
    const added = addSectionRecord(place, id, values);
    expect(added.ok && serializeDocument(added.document)).toBe(
      NOTE.replace('<!-- keimeno: #dddddddddd', `${section}<!-- keimeno: #dddddddddd`),
    );
    const empty = NOTE.replace(/<!-- keimeno: #cccccccccc[^]*once\.\n\n/, '');
    const first = addSectionRecord(placeIn(empty), id, values);
    expect(first.ok && serializeDocument(first.document)).toBe(
      empty.replace('<!-- keimeno: #dddddddddd', `${section}<!-- keimeno: #dddddddddd`),
    );
  });
});
