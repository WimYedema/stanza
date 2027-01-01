import { describe, expect, it } from 'vitest';
import type { RecordSet } from './data-sets.js';
import type { Block, Document } from './document.js';
import { documentRecordType, type DocumentType, type SectionRule } from './document-types.js';
import type { NodeId } from './ids.js';
import type { RecordField, RecordType } from './record-types.js';
import type { RawValue } from './record-values.js';
import {
  documentTypeChangeEffect,
  fieldCounts,
  recordTypeChangeEffect,
  type PlacedView,
} from './type-changes.js';
import type { ViewDefinition } from './views.js';

const STATUS: RecordField = {
  name: 'status',
  label: 'Status',
  type: { kind: 'choice', values: ['open', 'mitigated', 'closed'] },
  required: true,
};

const RISK: RecordType = {
  name: 'risk',
  label: 'Risk',
  key: 'number',
  fields: [
    { name: 'number', label: 'No.', type: { kind: 'text' }, required: true },
    { name: 'title', label: 'Risk', type: { kind: 'text' }, required: false },
    STATUS,
    { name: 'owner', label: 'Owner', type: { kind: 'reference', to: 'owner' }, required: false },
    {
      name: 'tags',
      label: 'Tags',
      type: { kind: 'list', of: { kind: 'choice', values: ['fire', 'water'] } },
      required: false,
    },
  ],
};

const OWNER: RecordType = {
  name: 'owner',
  label: 'Owner',
  key: 'name',
  fields: [{ name: 'name', label: 'Name', type: { kind: 'text' }, required: true }],
};

/** The record type with `field` in place of the field of its name. */
const withField = (type: RecordType, field: RecordField): RecordType => ({
  ...type,
  fields: type.fields.map((each) => (each.name === field.name ? field : each)),
});

const set = (
  name: string,
  type: RecordType,
  rows: Record<string, RawValue>[],
  ids = false,
): RecordSet => ({
  name,
  type,
  writesKeys: false,
  records: rows.map((row, index) => ({
    values: new Map(Object.entries(row)),
    ...(ids ? { nodeId: `row${String(index)}abcd` as NodeId } : { line: index + 2 }),
  })),
});

const RISKS = set('risks', RISK, [
  { number: 'R-1', title: 'Flood', status: 'open', owner: 'Ann', tags: ['water'] },
  { number: 'R-2', title: 'Fire', status: 'mitigated', tags: ['fire', 'water'] },
  { number: 'R-3', status: 'closed' },
  { number: 'R-4', title: 'Drought', status: 'wilted' },
]);
const OWNERS = set('owners', OWNER, [{ name: 'Ann' }, { name: 'Bob' }]);
const SETS = [RISKS, OWNERS];

const view = (definition: Partial<ViewDefinition>): PlacedView => ({
  document: 'register.stanza.md',
  nodeId: 'view0000ab' as NodeId,
  view: { data: 'risks', layout: 'grid', filter: [], sort: [], ...definition },
});

describe('recordTypeChangeEffect', () => {
  it('finds nothing for a change that changes nothing', () => {
    expect(recordTypeChangeEffect(RISK, RISK, SETS, [view({})])).toEqual({ sets: [], views: [] });
  });

  it('lists the records that a removed value of a choice breaks, with where they are', () => {
    const after = withField(RISK, {
      ...STATUS,
      type: { kind: 'choice', values: ['open', 'closed'] },
    });
    const effect = recordTypeChangeEffect(RISK, after, SETS);
    expect(effect.sets).toHaveLength(1);
    const [risks] = effect.sets;
    expect(risks?.set).toBe('risks');
    expect(risks?.fits).toEqual([]);
    expect(risks?.breaks.map((record) => [record.place, record.key, record.line])).toEqual([
      [2, 'R-2', 3],
    ]);
    expect(risks?.breaks[0]?.added.map((diagnostic) => diagnostic.code)).toEqual([
      'value-not-allowed',
    ]);
  });

  it('lists the records that would come to fit, such as by a value added to a choice', () => {
    const after = withField(RISK, {
      ...STATUS,
      type: { kind: 'choice', values: ['open', 'mitigated', 'closed', 'wilted'] },
    });
    const [risks] = recordTypeChangeEffect(RISK, after, SETS).sets;
    expect(risks?.breaks).toEqual([]);
    expect(risks?.fits.map((record) => record.key)).toEqual(['R-4']);
    expect(risks?.fits[0]?.removed.map((diagnostic) => diagnostic.code)).toEqual([
      'value-not-allowed',
    ]);
  });

  it('counts a field made required, a changed type and a removed field', () => {
    const required = withField(RISK, {
      name: 'title',
      label: 'Risk',
      type: { kind: 'text' },
      required: true,
    });
    expect(recordTypeChangeEffect(RISK, required, SETS).sets[0]?.breaks.map((r) => r.key)).toEqual([
      'R-3',
    ]);

    const number = withField(RISK, {
      name: 'title',
      label: 'Risk',
      type: { kind: 'number' },
      required: false,
    });
    expect(recordTypeChangeEffect(RISK, number, SETS).sets[0]?.breaks.map((r) => r.key)).toEqual([
      'R-1',
      'R-2',
    ]);

    const removed = { ...RISK, fields: RISK.fields.filter((field) => field.name !== 'tags') };
    const breaks = recordTypeChangeEffect(RISK, removed, SETS).sets[0]?.breaks ?? [];
    expect(breaks.map((r) => r.key)).toEqual(['R-1', 'R-2']);
    expect(breaks[0]?.added.map((d) => [d.code, d.severity])).toEqual([
      ['unknown-field', 'warning'],
    ]);
  });

  it('finds the records of other sets that a change breaks through their references', () => {
    const withoutKey: RecordType = { name: OWNER.name, label: OWNER.label, fields: OWNER.fields };
    // Without a key, the owners are known by their place, so "Ann" names no owner.
    const effect = recordTypeChangeEffect(OWNER, withoutKey, SETS);
    expect(effect.sets.map((each) => each.set)).toEqual(['risks']);
    expect(effect.sets[0]?.breaks.map((r) => [r.key, r.added[0]?.code])).toEqual([
      ['R-1', 'unknown-reference'],
    ]);
  });

  it('gives the ID of a row for a record of a table', () => {
    const table = set(
      'register.stanza.md#tbl0000ab',
      RISK,
      [{ number: 'R-9', status: 'mitigated' }],
      true,
    );
    const after = withField(RISK, { ...STATUS, type: { kind: 'choice', values: ['open'] } });
    const [effect] = recordTypeChangeEffect(RISK, after, [table, OWNERS]).sets;
    expect(effect?.set).toBe('register.stanza.md#tbl0000ab');
    expect(effect?.breaks[0]?.nodeId).toBe('row0abcd');
  });

  it('keeps the built-in fields of a set of documents', () => {
    const documents = set('adrs', documentRecordType(RISK), [
      { number: 'R-1', status: 'open', title: 'A title' },
    ]);
    const after = withField(RISK, { ...STATUS, type: { kind: 'choice', values: ['closed'] } });
    const [effect] = recordTypeChangeEffect(RISK, after, [documents, OWNERS]).sets;
    expect(effect?.breaks[0]?.added.map((d) => d.code)).toEqual(['value-not-allowed']);
  });

  it('names a view whose filter is on a value that is gone, and one whose rows change', () => {
    const after = withField(RISK, {
      ...STATUS,
      type: { kind: 'choice', values: ['open', 'closed'] },
    });
    const filtered = view({ filter: [{ field: 'status', values: ['mitigated'] }] });
    const effect = recordTypeChangeEffect(RISK, after, SETS, [filtered, view({ data: 'owners' })]);
    expect(effect.views).toHaveLength(1);
    const [changed] = effect.views;
    expect(changed?.nodeId).toBe('view0000ab');
    expect(changed?.data).toBe('risks');
    expect(changed?.added.map((d) => d.code)).toEqual(['filter-field-type']);
    expect(changed?.rows).toEqual({ before: 1, after: 0 });
    expect(changed?.rowsChange).toBe(true);
  });

  it('names a view whose order a moved value changes', () => {
    const after = withField(RISK, {
      ...STATUS,
      type: { kind: 'choice', values: ['closed', 'mitigated', 'open', 'wilted'] },
    });
    const sorted = view({ sort: [{ field: 'status', descending: false }] });
    const [changed] = recordTypeChangeEffect(RISK, after, SETS, [sorted]).views;
    expect(changed?.rows).toEqual({ before: 4, after: 4 });
    expect(changed?.rowsChange).toBe(true);
    expect(changed?.added).toEqual([]);
    expect(changed?.removed.map((d) => d.code)).toEqual(['view-of-invalid-set']);
  });

  it('names a view that shows a field that is gone', () => {
    const removed = { ...RISK, fields: RISK.fields.filter((field) => field.name !== 'tags') };
    const shows = view({ fields: ['number', 'tags'] });
    const [changed] = recordTypeChangeEffect(RISK, removed, SETS, [shows]).views;
    expect(changed?.added.map((d) => [d.code, d.path])).toEqual([
      ['unknown-view-field', 'fields[1]'],
    ]);
    expect(changed?.rowsChange).toBe(false);
  });
});

describe('documentTypeChangeEffect', () => {
  const text = (value: string) => [{ type: 'text' as const, text: value, marks: [] }];
  const heading = (value: string): Block => ({ type: 'heading', level: 2, content: text(value) });
  const paragraph: Block = { type: 'paragraph', content: text('Some text.') };
  const code: Block = { type: 'code', text: 'x' };
  const document = (type: string, blocks: Block[]): Document => ({
    meta: { fields: {}, type },
    blocks,
  });
  const CONTEXT: SectionRule = { heading: 'Context', level: 2, required: true };
  const DECISION: SectionRule = { heading: 'Decision', level: 2, required: false };
  const NOTE: DocumentType = { name: 'note', sections: [CONTEXT, DECISION] };
  const DOCUMENTS = [
    { path: 'a.stanza.md', document: document('note', [heading('Context'), paragraph]) },
    {
      path: 'b.stanza.md',
      document: document('note', [heading('Context'), code, heading('Decision')]),
    },
    { path: 'c.stanza.md', document: document('note', [heading('Decision')]) },
    { path: 'd.stanza.md', document: document('memo', []) },
  ];

  it('lists the documents a section made required breaks', () => {
    const after: DocumentType = {
      ...NOTE,
      sections: [CONTEXT, { heading: 'Decision', level: 2, required: true }],
    };
    const effect = documentTypeChangeEffect(NOTE, after, DOCUMENTS);
    expect(effect.breaks.map((each) => [each.path, each.added.map((d) => d.code)])).toEqual([
      ['a.stanza.md', ['missing-section']],
    ]);
    expect(effect.fits).toEqual([]);
  });

  it('lists the documents a rule on content breaks, and those a section no longer required lets fit', () => {
    const content: DocumentType = {
      ...NOTE,
      sections: [
        { heading: 'Context', level: 2, required: true, content: [{ kind: 'text' }] },
        DECISION,
      ],
    };
    expect(
      documentTypeChangeEffect(NOTE, content, DOCUMENTS).breaks.map((each) => each.path),
    ).toEqual(['b.stanza.md']);
    const optional: DocumentType = {
      ...NOTE,
      sections: [{ heading: 'Context', level: 2, required: false }, DECISION],
    };
    const effect = documentTypeChangeEffect(NOTE, optional, DOCUMENTS);
    expect(effect.breaks).toEqual([]);
    expect(effect.fits.map((each) => [each.path, each.removed.map((d) => d.code)])).toEqual([
      ['c.stanza.md', ['missing-section']],
    ]);
  });

  it('finds the documents that a moved section puts out of order', () => {
    const moved: DocumentType = { ...NOTE, sections: [DECISION, CONTEXT] };
    expect(
      documentTypeChangeEffect(NOTE, moved, DOCUMENTS).breaks.map((each) => each.path),
    ).toEqual(['b.stanza.md']);
  });
});

describe('fieldCounts', () => {
  it('counts the records with a value in each field, and each value of a choice', () => {
    expect(fieldCounts(RISK, [RISKS])).toEqual([
      { field: 'number', filled: 4 },
      { field: 'title', filled: 3 },
      {
        field: 'status',
        filled: 4,
        values: [
          { value: 'open', count: 1, allowed: true },
          { value: 'mitigated', count: 1, allowed: true },
          { value: 'closed', count: 1, allowed: true },
          { value: 'wilted', count: 1, allowed: false },
        ],
      },
      { field: 'owner', filled: 1 },
      {
        field: 'tags',
        filled: 2,
        values: [
          { value: 'fire', count: 1, allowed: true },
          { value: 'water', count: 2, allowed: true },
        ],
      },
    ]);
  });

  it('adds up the sets it is given, and counts nothing in none', () => {
    const more = set('more', RISK, [{ number: 'R-5', status: 'open', tags: ['fire', 'fire'] }]);
    const counts = fieldCounts(RISK, [RISKS, more]);
    expect(counts.find((count) => count.field === 'status')?.values?.[0]).toEqual({
      value: 'open',
      count: 2,
      allowed: true,
    });
    expect(counts.find((count) => count.field === 'tags')?.values?.[0]?.count).toBe(2);
    expect(fieldCounts(RISK, []).map((count) => count.filled)).toEqual([0, 0, 0, 0, 0]);
  });
});
