import { describe, expect, it } from 'vitest';
import type { NodeId, RecordType } from '@stanza/core';
import {
  offerSectionData,
  parseDocument,
  recordTypeOfSections,
  sectionTypeFields,
  serializeDocument,
  withSectionData,
  withoutSectionData,
  type SectionDataPlan,
} from './index.js';

/** The sections under a heading get properties (ADR 0177). */

const NOTE = `---
keimeno-format: 1
---

<!-- keimeno: #tt00000000 -->
# Design note

<!-- keimeno: #bb00000000 -->
## Background

<!-- keimeno: #rr00000000 -->
## Requirements

Agreed on 12 May.

<!-- keimeno: #ff00000001 -->
### Single sign-on

- priority: high
- owner: Ann

A user signs in once.

<!-- keimeno: #ff00000002 -->
### Audit log

- priority: low

<!-- keimeno: #ff00000003 -->
### Offline

<!-- keimeno: #dd00000000 -->
#### Detail
`;

const documentOf = (text: string) => {
  const parsed = parseDocument(text);
  expect(parsed.diagnostics).toEqual([]);
  return parsed.document;
};
const id = (text: string): NodeId => text as NodeId;
const TAKEN = new Set<string>();
const offer = (text: string, heading: string, taken: ReadonlySet<string> = TAKEN) =>
  offerSectionData(documentOf(text), id(heading), taken);

function planAt(text: string, heading: string): SectionDataPlan {
  const found = offer(text, heading);
  if (!('plan' in found)) throw new Error(`No plan: ${JSON.stringify(found)}`);
  return found.plan;
}

describe('offerSectionData', () => {
  it('plans the headings beside one, with the properties their lines have', () => {
    const found = offer(NOTE, 'ff00000003');
    expect(found.kind).toBe('sections');
    expect(planAt(NOTE, 'ff00000003')).toEqual({
      under: 'rr00000000',
      title: 'Requirements',
      name: 'requirements',
      label: 'Requirements',
      sections: 3,
      listed: 2,
      fields: [
        { name: 'priority', label: 'Priority', type: { kind: 'text' }, required: false },
        { name: 'owner', label: 'Owner', type: { kind: 'text' }, required: false },
      ],
      otherLists: [],
    });
  });

  it('gives the type a name the project does not have', () => {
    const found = offer(NOTE, 'ff00000001', new Set(['requirements']));
    expect(found).toMatchObject({ plan: { name: 'requirements-2', label: 'Requirements' } });
  });

  it('names the prefix of the IDs, when a heading starts with one', () => {
    expect(planAt(NOTE.replace('### Audit log', '### REQ-7: Audit log'), 'ff00000001').prefix).toBe(
      'REQ-',
    );
  });

  it('names the sections that start with a list that is no property', () => {
    const text = NOTE.replace('### Offline\n', '### Offline\n\n- Works on a train\n');
    expect(planAt(text, 'ff00000001')).toMatchObject({ listed: 2, otherLists: ['Offline'] });
  });

  it('is of the whole document directly under its title, and without a heading above', () => {
    expect(offer(NOTE, 'bb00000000')).toEqual({ kind: 'document' });
    expect(offer(NOTE, 'tt00000000')).toEqual({ kind: 'document' });
  });

  it('is with questions directly under the title of a document with a type', () => {
    const typed = NOTE.replace('keimeno-format: 1\n', 'keimeno-format: 1\ntype: "note"\n');
    expect(offer(typed, 'bb00000000')).toMatchObject({
      kind: 'chapters',
      plan: { under: 'tt00000000', sections: 2 },
    });
    expect(offer(typed, 'tt00000000')).toEqual({ kind: 'none' });
    expect(offer(typed, 'ff00000001').kind).toBe('sections');
  });

  it('takes the level 1 headings of a document with several as chapters, not as its title', () => {
    const text = `${NOTE}\n<!-- keimeno: #annex00000 -->\n# Annex\n`;
    expect(offer(text, 'bb00000000')).toMatchObject({
      kind: 'sections',
      plan: { title: 'Design note' },
    });
  });

  it('is nothing for a record, a heading in one, and one that skips a level', () => {
    const made = NOTE.replace('keimeno-format: 1', 'keimeno-format: 3').replace(
      '#rr00000000 -->',
      '#rr00000000 records="requirement" -->',
    );
    expect(offer(made, 'ff00000001')).toEqual({ kind: 'none' });
    expect(offer(made, 'dd00000000')).toEqual({ kind: 'none' });
    expect(offer(NOTE.replace('#### Detail', '##### Detail'), 'dd00000000')).toEqual({
      kind: 'none',
    });
    expect(offer(NOTE, 'nn00000000')).toEqual({ kind: 'none' });
  });

  it('says why not, where a section has properties already', () => {
    const inside = NOTE.replace('keimeno-format: 1', 'keimeno-format: 3').replace(
      '#ff00000003 -->',
      '#ff00000003 records="need" -->',
    );
    expect(offer(inside, 'ff00000001')).toEqual({
      kind: 'none',
      reason:
        '"Offline" has sections with properties already, and a section with properties holds no others.',
    });
    expect(offer(inside, 'bb00000000')).toEqual({
      kind: 'none',
      reason:
        '"Offline" has sections with properties already, so the whole document cannot be one list.',
    });
  });
});

describe('recordTypeOfSections', () => {
  const field = (name: string, kind: 'text' | 'rich-text' = 'text') => ({
    name,
    label: name,
    type: { kind },
    required: false,
  });
  const type = (name: string, ...names: string[]): RecordType => ({
    name,
    label: name,
    fields: ['title', ...names].map((each) => field(each)),
  });

  it('is the first with every property found', () => {
    const plan = planAt(NOTE, 'ff00000001');
    const types = [type('risk', 'owner'), type('need', 'owner', 'priority', 'cost')];
    expect(recordTypeOfSections(plan, types)?.name).toBe('need');
    expect(recordTypeOfSections({ ...plan, fields: [] }, types)).toBeUndefined();
  });

  it('is none that needs an ID it cannot give, or a choice of the text', () => {
    const plan = planAt(NOTE, 'ff00000001');
    const need = type('need', 'owner', 'priority', 'id');
    const numbered = (sequence?: string): RecordType => ({
      ...need,
      key: 'id',
      fields: need.fields.map((each) =>
        each.name === 'id' && sequence !== undefined ? { ...each, sequence } : each,
      ),
    });
    expect(recordTypeOfSections(plan, [numbered()])).toBeUndefined();
    expect(recordTypeOfSections(plan, [numbered('R-0')])?.name).toBe('need');
    const two = {
      ...need,
      fields: [...need.fields, field('a', 'rich-text'), field('b', 'rich-text')],
    };
    expect(recordTypeOfSections(plan, [two])).toBeUndefined();
  });
});

describe('sectionTypeFields', () => {
  it('has the title, the properties and the text, and an ID when there is a prefix', () => {
    const { fields } = planAt(NOTE, 'ff00000001');
    expect(sectionTypeFields(fields, undefined).fields.map((each) => each.name)).toEqual([
      'title',
      'priority',
      'owner',
      'text',
    ]);
    const keyed = sectionTypeFields(fields, 'REQ-');
    expect(keyed.key).toBe('number');
    expect(keyed.fields[0]).toEqual({
      name: 'number',
      label: 'ID',
      type: { kind: 'text' },
      required: true,
      sequence: 'REQ-0',
    });
  });

  it('keeps out of the way of a property with the name of one of its own', () => {
    const text = { name: 'text', label: 'Text', type: { kind: 'text' }, required: false } as const;
    expect(sectionTypeFields([text], undefined).fields.map((each) => each.name)).toEqual([
      'title',
      'text',
      'text-2',
    ]);
  });
});

describe('withSectionData and withoutSectionData', () => {
  it('writes the heading above, and gives no ID that was not asked for', () => {
    const made = withSectionData(documentOf(NOTE), {
      under: id('rr00000000'),
      recordType: 'requirements',
      set: 'needs',
    });
    expect(made?.ids).toEqual([]);
    expect(made && serializeDocument(made.document)).toBe(
      NOTE.replace('keimeno-format: 1', 'keimeno-format: 3').replace(
        '#rr00000000 -->',
        '#rr00000000 records="requirements" set="needs" -->',
      ),
    );
  });

  it('gives the headings without an ID the next one, and Undo takes all of it back', () => {
    const text = NOTE.replace('### Audit log', '### REQ-7: Audit log');
    const under = id('rr00000000');
    const data = { under, recordType: 'requirements', prefix: 'REQ-' };
    const made = withSectionData(documentOf(text), data);
    if (made === undefined) throw new Error('Not made.');
    expect(made.ids).toEqual(['REQ-8', 'REQ-9']);
    const written = serializeDocument(made.document);
    expect(written).toContain('### REQ-8: Single sign-on');
    expect(written).toContain('### REQ-9: Offline');
    expect(written).toContain('#### Detail');
    // The page added the line of the new property since.
    const since = documentOf(
      written.replace('### REQ-9: Offline\n', '### REQ-9: Offline\n\n- cost:\n'),
    );
    const undo = { under, ids: made.ids, property: 'cost' };
    expect(serializeDocument(withoutSectionData(since, undo))).toBe(text);
  });

  it('keeps on Undo what the author wrote since', () => {
    const under = id('rr00000000');
    const made = withSectionData(documentOf(NOTE), { under, recordType: 'requirements' });
    if (made === undefined) throw new Error('Not made.');
    const written = serializeDocument(made.document).replace(
      '### Offline\n',
      '### Offline\n\n- cost: 3\n',
    );
    const back = withoutSectionData(documentOf(written), { under, ids: [], property: 'cost' });
    expect(serializeDocument(back)).toBe(
      NOTE.replace('### Offline\n', '### Offline\n\n- cost: 3\n'),
    );
  });

  it('is nothing for a heading that is gone or says something already', () => {
    const data = { under: id('nn00000000'), recordType: 'requirements' };
    expect(withSectionData(documentOf(NOTE), data)).toBeUndefined();
  });
});
