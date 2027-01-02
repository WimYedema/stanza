import { describe, expect, it } from 'vitest';
import type { Block, Document, DocumentMeta } from './document.js';
import {
  checkDocumentSectionRules,
  checkDocumentSections,
  checkDocumentTypeName,
  checkFileName,
  documentSections,
  documentSet,
  fieldLines,
  newDocumentFileName,
  nextDocumentKey,
  recordSections,
  titleSlug,
  usableFileName,
  validateDocumentTypes,
  type DocumentType,
} from './document-types.js';
import type { NodeId } from './ids.js';
import type { RecordType } from './record-types.js';
import { checkRecordSet } from './data-sets.js';

const text = (value: string) => [{ type: 'text' as const, text: value, marks: [] }];
const heading = (value: string, level: 1 | 2 | 3 = 2, id?: string): Block => ({
  type: 'heading',
  level,
  content: text(value),
  ...(id !== undefined ? { id: id as NodeId } : {}),
});
const paragraph = (value: string): Block => ({ type: 'paragraph', content: text(value) });
const code = (id?: string): Block => ({
  type: 'code',
  text: 'x',
  ...(id !== undefined ? { id: id as NodeId } : {}),
});
const doc = (blocks: Block[], meta: Partial<DocumentMeta> = {}): Document => ({
  meta: { fields: {}, ...meta },
  blocks,
});

const ADR_RECORD: RecordType = {
  name: 'adr',
  label: 'ADR',
  key: 'number',
  fields: [
    {
      name: 'number',
      label: 'Number',
      type: { kind: 'text' },
      required: true,
      sequence: '0000',
    },
    {
      name: 'status',
      label: 'Status',
      type: { kind: 'choice', values: ['Proposed', 'Accepted'] },
      required: true,
    },
  ],
};

const ADR: DocumentType = {
  name: 'adr',
  record: 'adr',
  fileName: '{number}-{title}',
  sections: [
    { heading: 'Context', level: 2, required: true, content: [{ kind: 'text' }] },
    { heading: 'Decision', level: 2, required: true },
    { heading: 'Consequences', level: 2, required: true, content: [{ kind: 'text' }] },
    { heading: 'Alternatives considered', level: 2, required: false },
  ],
};

describe('validateDocumentTypes', () => {
  it('accepts a type that names its record type and fields', () => {
    expect(validateDocumentTypes([ADR], [ADR_RECORD])).toEqual([]);
    expect(validateDocumentTypes([{ name: 'note', sections: [] }], [])).toEqual([]);
  });

  it('reports what does not hold together', () => {
    const paths = validateDocumentTypes(
      [
        {
          name: 'adr',
          record: 'missing',
          fileName: '{number}-{nope}',
          sections: [
            { heading: 'Context', level: 2, required: true },
            { heading: 'Context', level: 2, required: true },
            { heading: '', level: 9, required: true },
            {
              heading: 'Risks',
              level: 2,
              required: true,
              content: [{ kind: 'typed-table', recordType: 'risk' }],
            },
          ],
        },
        { name: 'Bad Name', fileName: '../{title}', sections: [] },
      ],
      [],
    ).map((d) => `${d.code}@${d.path ?? ''}`);
    expect(paths).toEqual([
      'invalid-document-type@document-types.adr.record',
      'invalid-document-type@document-types.adr.file-name',
      'invalid-document-type@document-types.adr.file-name',
      'invalid-document-type@document-types.adr.sections[1]',
      'invalid-document-type@document-types.adr.sections[2]',
      'invalid-document-type@document-types.adr.sections[2].level',
      'invalid-document-type@document-types.adr.sections[3].content',
      'invalid-document-type@document-types.Bad Name',
      'invalid-document-type@document-types.Bad Name.file-name',
    ]);
  });

  it('checks the records of a type (ADR 0118)', () => {
    const item: RecordType = {
      name: 'item',
      label: 'Item',
      fields: [
        { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
        { name: 'theme', label: 'Theme', type: { kind: 'text' }, required: false },
        { name: 'text', label: 'Text', type: { kind: 'rich-text' }, required: false },
        {
          name: 'tags',
          label: 'Tags',
          type: { kind: 'list', of: { kind: 'text' } },
          required: false,
        },
      ],
    };
    const untitled: RecordType = { name: 'untitled', label: 'Untitled', fields: [] };
    const check = (records: DocumentType['records']) =>
      validateDocumentTypes(
        [{ name: 'list', sections: [], ...(records ? { records } : {}) }],
        [item, untitled],
      ).map((d) => `${d.code}@${d.path ?? ''}`);
    expect(
      check({ type: 'item', level: 3, body: 'text', group: { level: 2, field: 'theme' } }),
    ).toEqual([]);
    expect(check({ type: 'gone', level: 2 })).toEqual([
      'unknown-records-type@document-types.list.records.type',
    ]);
    expect(check({ type: 'untitled', level: 7 })).toEqual([
      'invalid-document-type@document-types.list.records.level',
      'unknown-records-type@document-types.list.records.type',
    ]);
    expect(
      check({ type: 'item', level: 2, body: 'theme', group: { level: 2, field: 'tags' } }),
    ).toEqual([
      'unknown-records-type@document-types.list.records.body',
      'invalid-document-type@document-types.list.records.group.level',
      'unknown-records-type@document-types.list.records.group.field',
    ]);
  });

  it('refuses a record type whose fields every document has already', () => {
    const record: RecordType = {
      name: 'r',
      label: 'R',
      fields: [
        { name: 'title', label: 'Title', type: { kind: 'text' }, required: false },
        { name: 'owner', label: 'Owner', type: { kind: 'text' }, required: false },
      ],
    };
    const messages = validateDocumentTypes(
      [{ name: 'r', record: 'r', sections: [] }],
      [record],
      new Map([['owner', { type: 'string', required: false }]]),
    ).map((d) => d.message);
    expect(messages).toEqual([
      expect.stringContaining('"title", which is a built-in field'),
      expect.stringContaining('"owner", which metadata-fields declares'),
    ]);
  });
});

describe('recordSections and fieldLines (ADR 0118)', () => {
  const list = (...lines: string[]): Block => ({
    type: 'list',
    kind: 'bulleted',
    items: lines.map((line) => ({ blocks: [{ type: 'paragraph', content: text(line) }] })),
  });
  const type: DocumentType = {
    name: 'backlog',
    sections: [{ heading: 'About', level: 3, required: false }],
    records: { type: 'item', level: 3, body: 'text', group: { level: 2, field: 'theme' } },
  };

  it('finds each heading of the level as a record, with its group, fields and body', () => {
    const document = doc([
      heading('Backlog', 1),
      paragraph('Lead.'),
      heading('About', 3),
      heading('Data', 2),
      heading('First', 3),
      list('size: S', 'depends-on: 1, 2'),
      paragraph('Body.'),
      heading('Second', 3),
      paragraph('No fields.'),
    ]);
    const found = recordSections(document, type);
    expect(
      found.map((s) => [s.text, s.group, s.fields !== undefined, s.body.length, s.bodyIndex]),
    ).toEqual([
      ['First', 'Data', true, 1, 6],
      ['Second', 'Data', false, 1, 8],
    ]);
    const [first] = found;
    expect(first?.fields === undefined ? [] : fieldLines(first.fields)).toEqual([
      { ok: true, name: 'size', value: 'S' },
      { ok: true, name: 'depends-on', value: '1, 2' },
    ]);
  });

  it('reads a line that is no field as not ok, and an empty value as empty', () => {
    const lines = list('just text', 'Size: S', 'done:');
    expect(lines.type === 'list' ? fieldLines(lines) : []).toEqual([
      { ok: false, text: 'just text' },
      { ok: false, text: 'Size: S' },
      { ok: true, name: 'done', value: '' },
    ]);
  });

  it('has no records for a type without them', () => {
    expect(recordSections(doc([heading('A', 3)]), { name: 'x', sections: [] })).toEqual([]);
  });
});

describe('documentSections', () => {
  it('gives each heading the blocks under it, up to the next of its level or higher', () => {
    const sections = documentSections(
      doc([
        paragraph('Lead.'),
        heading('Context'),
        paragraph('One.'),
        heading('Detail', 3),
        paragraph('Two.'),
        heading('Decision'),
        paragraph('Three.'),
      ]),
    );
    expect(sections.map((s) => [s.text, s.blocks.length])).toEqual([
      ['Context', 3],
      ['Detail', 1],
      ['Decision', 1],
    ]);
  });
});

describe('checkDocumentSections', () => {
  const codes = (document: Document): string[] =>
    checkDocumentSections(document, ADR).map((d) => d.code);

  it('accepts a document with the sections in order, and sections of its own anywhere', () => {
    const document = doc([
      heading('ADR 0001: A title', 1),
      paragraph('Status: Accepted.'),
      heading('Context'),
      paragraph('Why.'),
      heading('Format'),
      code(),
      heading('Decision'),
      code(),
      heading('Consequences'),
      paragraph('What follows.'),
      heading('Order of work'),
    ]);
    expect(checkDocumentSections(document, ADR)).toEqual([]);
  });

  it('reports a required section that is missing, and not an optional one', () => {
    const diagnostics = checkDocumentSections(
      doc([heading('Context'), heading('Consequences')]),
      ADR,
    );
    expect(diagnostics).toEqual([
      expect.objectContaining({
        code: 'missing-section',
        severity: 'error',
        message: 'A document of the type adr has the section "Decision".',
      }),
    ]);
  });

  it('matches the level of a heading as well as its text', () => {
    expect(
      codes(doc([heading('Context'), heading('Decision', 3), heading('Consequences')])),
    ).toEqual(['missing-section']);
  });

  it('reports a section out of order as a warning, at its heading', () => {
    const diagnostics = checkDocumentSections(
      doc([
        heading('Decision', 2, 'd000000001'),
        heading('Context', 2, 'c000000001'),
        heading('Consequences'),
      ]),
      ADR,
    );
    expect(diagnostics).toEqual([
      expect.objectContaining({
        code: 'section-out-of-order',
        severity: 'warning',
        nodeId: 'c000000001',
      }),
    ]);
  });

  it('checks the content of a section block by block, subsections included', () => {
    const diagnostics = checkDocumentSections(
      doc([
        heading('Context'),
        paragraph('Why.'),
        code('k000000001'),
        heading('More', 3),
        code(),
        heading('Decision'),
        code(),
        heading('Consequences'),
      ]),
      ADR,
    );
    expect(diagnostics.map((d) => [d.code, d.nodeId ?? d.path])).toEqual([
      ['section-content', 'k000000001'],
      ['section-content', 'blocks[4]'],
    ]);
    expect(diagnostics[0]?.message).toBe(
      'The section "Context" holds paragraphs and lists, not a code block.',
    );
  });

  it('names the rule each problem is about', () => {
    const problems = checkDocumentSectionRules(
      doc([heading('Decision'), code(), heading('Context'), code(), heading('Consequences')]),
      ADR,
    );
    expect(problems.map(({ rule, diagnostic }) => [rule, diagnostic.code])).toEqual([
      [0, 'section-out-of-order'],
      [0, 'section-content'],
    ]);
    expect(
      checkDocumentSectionRules(doc([heading('Context')]), ADR).map(({ rule }) => rule),
    ).toEqual([1, 2]);
  });

  it('takes tables of a record type only for that type', () => {
    const type: DocumentType = {
      name: 'plan',
      sections: [
        {
          heading: 'Risks',
          level: 2,
          required: true,
          content: [{ kind: 'typed-table', recordType: 'risk' }],
        },
      ],
    };
    const table = (recordType?: string): Block => ({
      type: 'table',
      header: [],
      rows: [],
      ...(recordType !== undefined ? { recordType } : {}),
    });
    const diagnostics = checkDocumentSections(
      doc([heading('Risks'), table('risk'), table(), table('other')]),
      type,
    );
    expect(diagnostics.map((d) => d.path)).toEqual(['blocks[2]', 'blocks[3]']);
  });
});

describe('the type of a document', () => {
  it('reports a type the project does not have', () => {
    expect(checkDocumentTypeName(doc([], { type: 'adr' }), [ADR])).toEqual([]);
    expect(checkDocumentTypeName(doc([]), [ADR])).toEqual([]);
    expect(checkDocumentTypeName(doc([], { type: 'policy' }), [ADR])).toEqual([
      expect.objectContaining({ code: 'unknown-document-type', path: 'type' }),
    ]);
  });
});

describe('the documents of a type', () => {
  const adr = (number: string, status = 'Accepted'): Document =>
    doc([], { type: 'adr', fields: { number, status } });

  it('are a set of records of the type, keyed by the key field', () => {
    const set = documentSet('adrs', ADR, ADR_RECORD, [
      { path: 'documents/0001-a.k.md', document: adr('0001') },
      { path: 'documents/note.k.md', document: doc([]) },
      { path: 'documents/0002-b.k.md', document: adr('0001', 'Maybe') },
    ]);
    expect(set.paths).toEqual(['documents/0001-a.k.md', 'documents/0002-b.k.md']);
    expect(checkRecordSet(set).diagnostics.map((d) => d.code)).toEqual([
      'value-not-allowed',
      'duplicate-key',
    ]);
  });

  it('hold the built-in fields of each document besides their own', () => {
    const set = documentSet('adrs', ADR, ADR_RECORD, [
      {
        path: 'documents/0001-a.k.md',
        document: doc([], {
          type: 'adr',
          title: 'Views',
          authors: ['Ann'],
          fields: { number: '0001', status: 'Accepted' },
        }),
      },
    ]);
    expect(set.type.fields.filter((field) => field.builtIn).map((field) => field.name)).toEqual([
      'title',
      'authors',
      'classification',
    ]);
    const checked = checkRecordSet(set);
    expect(checked.diagnostics).toEqual([]);
    expect(checked.set.records[0]?.values.get('title')).toBe('Views');
    expect(checked.set.records[0]?.values.get('authors')).toEqual(['Ann']);
  });

  it('warn when the file name does not hold the number', () => {
    expect(checkFileName('documents/0001-a.k.md', adr('0001'), ADR, ADR_RECORD)).toEqual([]);
    expect(checkFileName('documents/a.k.md', adr('0001'), ADR, ADR_RECORD)).toEqual([
      expect.objectContaining({ code: 'file-name-mismatch', severity: 'warning', path: 'number' }),
    ]);
    // A type that is not numbered has no file name to match.
    const plain: RecordType = {
      ...ADR_RECORD,
      fields: [{ name: 'number', label: 'Number', type: { kind: 'text' }, required: true }],
    };
    expect(checkFileName('documents/a.k.md', adr('0001'), ADR, plain)).toEqual([]);
  });

  it('give a new document the next number and its file name', () => {
    const key = nextDocumentKey(ADR_RECORD, [adr('0001'), adr('0107'), adr('draft'), doc([])]);
    expect(key).toBe('0108');
    expect(nextDocumentKey(ADR_RECORD, [])).toBe('0001');
    expect(nextDocumentKey(undefined, [adr('0001')])).toBeUndefined();
    expect(
      newDocumentFileName(ADR, 'Records, keys & the catalogue', new Map([['number', '0108']])),
    ).toBe('0108-records-keys-the-catalogue.k.md');
    expect(newDocumentFileName({ name: 'note', sections: [] }, 'Café notes', new Map())).toBe(
      'cafe-notes.k.md',
    );
    expect(titleSlug('  ')).toBe('document');
  });

  it.each([
    ['Годовой отчёт 2026', 'годовой-отчёт-2026'],
    ['Τὸ Κείμενο', 'τὸ-κείμενο'],
    ['日本語の報告', '日本語の報告'],
    ['हिन्दी', 'हिन्दी'],
    ['Straße & Ærø, Café', 'straße-ærø-cafe'],
    ['❤️ Notes 1️⃣', 'notes-1'],
    ['🚀 !', 'document'],
    ['𠮷'.repeat(50), '𠮷'.repeat(40)],
  ])('makes the file name of %s in its own letters (B-519)', (title, slug) => {
    expect(titleSlug(title)).toBe(slug.normalize('NFC'));
  });

  it('gives no file a name that Windows keeps for a device (B-519)', () => {
    expect(['con', 'nul', 'com1', 'LPT9', 'aux.notes'].map(usableFileName)).toEqual([
      'con-document',
      'nul-document',
      'com1-document',
      'LPT9-document',
      'aux-document.notes',
    ]);
    expect(['console', 'com10', '0001-con', 'com'].map(usableFileName)).toEqual([
      'console',
      'com10',
      '0001-con',
      'com',
    ]);
    expect(newDocumentFileName({ name: 'note', sections: [] }, 'CON', new Map())).toBe(
      'con-document.k.md',
    );
  });
});
