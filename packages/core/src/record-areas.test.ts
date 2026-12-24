import { describe, expect, it } from 'vitest';
import {
  recordAreas,
  recordSections,
  type Block,
  type Document,
  type DocumentType,
  type HeadingLevel,
  type HeadingRecords,
  type NodeId,
  type RecordField,
  type RecordType,
} from './index.js';

const field = (name: string, kind: 'text' | 'rich-text' = 'text'): RecordField => ({
  name,
  label: name,
  type: { kind },
  required: false,
});
const REQUIREMENT: RecordType = {
  name: 'requirement',
  label: 'Requirement',
  key: 'number',
  fields: [{ ...field('number'), sequence: 'REQ-0' }, field('title'), field('text', 'rich-text')],
};
const QUESTION: RecordType = { name: 'question', label: 'Question', fields: [field('title')] };
const TYPES = [REQUIREMENT, QUESTION];

const heading = (level: number, text: string, records?: HeadingRecords): Block => ({
  type: 'heading',
  level: level as HeadingLevel,
  id: text.toLowerCase().replaceAll(/[^a-z]/g, '') as NodeId,
  content: [{ type: 'text', text, marks: [] }],
  ...(records !== undefined ? { records } : {}),
});
const prose: Block = {
  type: 'paragraph',
  content: [{ type: 'text', text: 'Prose.', marks: [] }],
};
const areasOf = (blocks: Block[], type?: string, documentTypes: DocumentType[] = []) => {
  const document: Document = { meta: { fields: {}, ...(type ? { type } : {}) }, blocks };
  return { document, ...recordAreas(document, { recordTypes: TYPES, documentTypes }) };
};
const codes = (found: { problems: readonly { code: string; nodeId?: string }[] }): string[] =>
  found.problems.map((each) => `${each.nodeId ?? ''} ${each.code}`);

describe('recordAreas (ADR 0176)', () => {
  const blocks = [
    heading(1, 'Design'),
    heading(2, 'Requirements', { type: 'requirement' }),
    prose,
    heading(3, 'REQ-1: One'),
    prose,
    heading(3, 'REQ-2: Two'),
    heading(2, 'Costs'),
    heading(3, 'Not one'),
    heading(2, 'Open', { type: 'question', set: 'open-questions' }),
    heading(3, 'Why'),
  ];

  it('gives the headings one level below, and leaves the rest of the document prose', () => {
    const { document, areas, problems } = areasOf(blocks);
    expect(problems).toEqual([]);
    const found = areas.map((area) => [
      area.set,
      ...recordSections(document, area).map((section) => section.text),
    ]);
    expect(found).toEqual([
      ['requirement', 'REQ-1: One', 'REQ-2: Two'],
      ['open-questions', 'Why'],
    ]);
  });

  it('has the key in the heading of a type with a key field, and the text in its rich text', () => {
    const [first, second] = areasOf(blocks).areas;
    expect(first?.records).toEqual({
      type: 'requirement',
      level: 3,
      body: 'text',
      heading: '{number}: {title}',
    });
    expect(second?.records).toEqual({ type: 'question', level: 3 });
  });

  it('refuses it in a document of records, in another such section, and at level 6', () => {
    const backlog: DocumentType = {
      name: 'backlog',
      records: { type: 'question', level: 3 },
      sections: [],
    };
    expect(codes(areasOf(blocks.slice(0, 3), 'backlog', [backlog]))).toEqual([
      'requirements records-not-allowed',
    ]);
    const nested = areasOf([
      heading(2, 'Outer', { type: 'question' }),
      heading(3, 'Inner', { type: 'question' }),
      heading(4, 'Deep'),
      heading(6, 'Low', { type: 'question' }),
      heading(2, 'Next', { type: 'question' }),
    ]);
    expect(codes(nested)).toEqual(['inner records-not-allowed', 'low records-not-allowed']);
    expect(nested.areas.map((area) => area.under)).toEqual(['outer', 'next']);
    expect(codes(areasOf([heading(6, 'Low', { type: 'question' })]))).toEqual([
      'low records-not-allowed',
    ]);
  });

  it('refuses a type that cannot be written in sections', () => {
    const wrong = (type: RecordType, records: Partial<HeadingRecords> = {}): string[] => {
      const document: Document = {
        meta: { fields: {} },
        blocks: [heading(2, 'A', { type: type.name, ...records })],
      };
      const found = recordAreas(document, { recordTypes: [type], documentTypes: [] });
      expect(found.areas).toEqual([]);
      return codes(found);
    };
    expect(codes(areasOf([heading(2, 'A', { type: 'none' })]))).toEqual(['a unknown-record-type']);
    expect(wrong({ ...QUESTION, fields: [field('name')] })).toEqual(['a unknown-records-type']);
    expect(wrong(QUESTION, { body: 'title' })).toEqual(['a unknown-records-type']);
    const digits = { ...field('number'), sequence: '000' };
    expect(wrong({ ...REQUIREMENT, fields: [digits, field('title')] })).toEqual([
      'a record-heading-key',
    ]);
    const two = {
      ...QUESTION,
      fields: [...QUESTION.fields, field('a', 'rich-text'), field('b', 'rich-text')],
    };
    expect(wrong(two)).toEqual(['a unknown-records-type']);
    const document: Document = {
      meta: { fields: {} },
      blocks: [heading(2, 'A', { type: 'question', body: 'b' })],
    };
    const { areas } = recordAreas(document, { recordTypes: [two], documentTypes: [] });
    expect(areas[0]?.records.body).toBe('b');
  });
});
