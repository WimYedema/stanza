import { describe, expect, it } from 'vitest';
import { parseDocument } from './parse.js';
import { parseProject } from './project.js';
import { serializeDocument } from './serialize.js';

const BASE = [
  'stanza-format: 1',
  'stylesheet: s.yaml',
  'record-types:',
  '  adr:',
  '    key: number',
  '    fields:',
  "      number: { type: text, sequence: '0000', required: true }",
  '      status: { type: choice, values: [Proposed, Accepted], required: true }',
  '  risk:',
  '    fields:',
  '      title: { type: text }',
  '',
].join('\n');

const codes = (source: string): string[] =>
  parseProject(source).diagnostics.map((d) => `${d.code}@${d.path ?? ''}`);

describe('document-types in stanza.yaml (ADR 0109)', () => {
  it('reads the record, the file name and the sections, with their defaults', () => {
    const result = parseProject(
      `${BASE}${[
        'document-types:',
        '  adr:',
        '    record: adr',
        "    file-name: '{number}-{title}'",
        '    sections:',
        "      - { heading: 'Context', content: text }",
        "      - { heading: 'Decision' }",
        "      - { heading: 'Risks', level: 3, required: false, content: [text, { table: risk }] }",
        '  note: {}',
      ].join('\n')}\n`,
    );
    expect(result.diagnostics).toEqual([]);
    expect(result.settings.documentTypes).toEqual([
      {
        name: 'adr',
        record: 'adr',
        fileName: '{number}-{title}',
        sections: [
          { heading: 'Context', level: 2, required: true, content: [{ kind: 'text' }] },
          { heading: 'Decision', level: 2, required: true },
          {
            heading: 'Risks',
            level: 3,
            required: false,
            content: [{ kind: 'text' }, { kind: 'typed-table', recordType: 'risk' }],
          },
        ],
      },
      { name: 'note', sections: [] },
    ]);
  });

  it('reports what is written wrongly', () => {
    expect(
      codes(
        `${BASE}${[
          'document-types:',
          '  adr:',
          '    records: adr',
          '    sections:',
          '      - { level: 2 }',
          '      - { heading: A, content: prose }',
          '      - { heading: B, content: { table: risk, form: risk } }',
          '      - { heading: C, required: maybe }',
          '  policy:',
          '    sections: Context',
        ].join('\n')}\n`,
      ),
    ).toEqual([
      'unknown-property@document-types.adr.records',
      'missing-property@document-types.adr.sections[0]',
      'invalid-value@document-types.adr.sections[1].content',
      'invalid-value@document-types.adr.sections[2].content',
      'invalid-type@document-types.adr.sections[3].required',
      'invalid-type@document-types.policy.sections',
    ]);
  });

  it('leaves what is written well but means nothing to core', () => {
    expect(
      codes(`${BASE}document-types:\n  adr:\n    record: story\n    file-name: '{owner}'\n`),
    ).toEqual([
      'invalid-document-type@document-types.adr.record',
      'invalid-document-type@document-types.adr.file-name',
    ]);
  });
});

describe('the built-in field type (ADR 0109)', () => {
  const text = (front: string): string => `---\nstanza-format: 1\n${front}---\n\nText.\n`;

  it('is read into the metadata and written back in its place', () => {
    const source = text('title: "A decision"\ntype: "adr"\nnumber: "0001"\n');
    const parsed = parseDocument(source);
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.document.meta).toEqual({
      title: 'A decision',
      type: 'adr',
      fields: { number: '0001' },
    });
    expect(serializeDocument(parsed.document)).toBe(source);
    // Written after the other built-in fields, whatever the order it was given in.
    expect(serializeDocument(parseDocument(text('type: adr\ntitle: A\n')).document)).toBe(
      text('title: "A"\ntype: "adr"\n'),
    );
  });

  it('must be the name of a document type', () => {
    expect(parseDocument(text('type: [adr]\n')).diagnostics.map((d) => d.code)).toEqual([
      'front-matter-invalid',
    ]);
    expect(parseDocument(text('type: "An ADR"\n')).diagnostics.map((d) => d.code)).toEqual([
      'front-matter-invalid',
    ]);
  });

  it('cannot be declared in metadata-fields', () => {
    expect(
      codes('stanza-format: 1\nstylesheet: s.yaml\nmetadata-fields:\n  type: { type: string }\n'),
    ).toEqual(['reserved-field-name@metadata-fields.type']);
  });
});
