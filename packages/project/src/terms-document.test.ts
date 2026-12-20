import { describe, expect, it } from 'vitest';
import type { NodeId, RecordType } from '@stanza/core';
import { parseDocument } from '@stanza/format';
import { formatProject } from './format.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';
import { newTermsDocument, termsDocumentPath, withTerm } from './terms-document.js';

const TYPE: RecordType = {
  name: 'term',
  label: 'Term',
  key: 'term',
  fields: [
    { name: 'term', label: 'Term', type: { kind: 'text' }, required: true },
    { name: 'definition', label: 'Definition', type: { kind: 'rich-text' }, required: false },
    {
      name: 'forms',
      label: 'Forms',
      type: { kind: 'list', of: { kind: 'text' } },
      required: false,
    },
  ],
};

const TABLE = 'tm1a2b3c4d' as NodeId;

const terms = (document: string): string[] => {
  const table = parseDocument(document).document.blocks[0];
  if (table?.type !== 'table') return [];
  return table.rows.map((row) =>
    (row[0]?.blocks ?? [])
      .map((block) =>
        block.type === 'paragraph'
          ? block.content.map((i) => (i.type === 'text' ? i.text : '')).join('')
          : '',
      )
      .join(''),
  );
};

describe('the terms document (ADR 0159)', () => {
  it('is made next to the first document, under a name no document has', () => {
    expect(termsDocumentPath(['documents/report.stanza.md'])).toBe('documents/terms.stanza.md');
    expect(termsDocumentPath(['report.stanza.md'])).toBe('terms.stanza.md');
    expect(termsDocumentPath([])).toBe('terms.stanza.md');
    expect(termsDocumentPath(['documents/report.stanza.md', 'documents/terms.stanza.md'])).toBe(
      'documents/terms-2.stanza.md',
    );
  });

  it('holds terms, in a stanza-table with the first term', () => {
    const text = newTermsDocument(TABLE, 'weir');
    expect(text).toContain('holds: "terms"');
    expect(text).toContain('<!-- stanza: #tm1a2b3c4d type="term" set="terms" -->');
    expect(text).toContain('```stanza-table');
    expect(text).not.toContain('| --- |');
    expect(terms(text)).toEqual(['weir']);
  });

  it('gets a new term in its place in the order of the terms, and a known one only once', () => {
    let text = newTermsDocument(TABLE, 'weir');
    for (const term of ['Pump', 'outlet', 'Valve']) {
      const added = withTerm(text, { table: 'tm1a2b3c4d', type: TYPE, term });
      if ('refused' in added) throw new Error(added.refused);
      expect(added.added).toBe(true);
      text = added.text;
    }
    expect(terms(text)).toEqual(['outlet', 'Pump', 'Valve', 'weir']);
    expect(withTerm(text, { table: 'tm1a2b3c4d', type: TYPE, term: 'Pump' })).toEqual({
      text,
      added: false,
      key: 'Pump',
    });
  });

  it('takes the definition given in place with the term (ADR 0163)', () => {
    const definitions = (document: string): string[] => {
      const table = parseDocument(document).document.blocks[0];
      if (table?.type !== 'table') return [];
      return table.rows.map((row) =>
        (row[1]?.blocks ?? [])
          .map((block) =>
            block.type === 'paragraph'
              ? block.content.map((i) => (i.type === 'text' ? i.text : '')).join('')
              : '',
          )
          .join(''),
      );
    };
    const first = newTermsDocument(TABLE, 'weir', 'A low dam.');
    expect(definitions(first)).toEqual(['A low dam.']);
    const added = withTerm(first, {
      table: 'tm1a2b3c4d',
      type: TYPE,
      term: 'Pump',
      definition: 'A machine that moves *water*.',
    });
    if ('refused' in added) throw new Error(added.refused);
    expect(terms(added.text)).toEqual(['Pump', 'weir']);
    expect(definitions(added.text)).toEqual(['A machine that moves *water*.', 'A low dam.']);
  });

  it('refuses a document that is not in canonical form, or without the table', () => {
    const text = newTermsDocument(TABLE, 'weir');
    expect(withTerm(`${text}\n\n`, { table: 'tm1a2b3c4d', type: TYPE, term: 'x' })).toMatchObject({
      refused: expect.stringContaining('Format the document of the terms first') as string,
    });
    expect(withTerm(text, { table: 'tz1a2b3c4d', type: TYPE, term: 'x' })).toEqual({
      refused: 'The table of the terms is not there any more.',
    });
  });

  it('is sorted by stanza format', async () => {
    const kept = Object.fromEntries(
      Object.entries(exampleProject()).filter(([path]) => !path.endsWith('.stanza.md')),
    );
    const project = `${kept['stanza.yaml'] ?? ''}record-types:
  term:
    key: term
    fields:
      term: { type: text, required: true }
      definition: { type: rich-text }
terms: terms
`;
    const unsorted = `---
stanza-format: 1
title: "Terms"
holds: "terms"
---

<!-- stanza: #tm1a2b3c4d type="term" set="terms" -->
| Term | Definition |
| --- | --- |
| weir | A low dam. |
| Pump | Moves water. |
`;
    const storage = memoryStorage({
      ...kept,
      'stanza.yaml': project,
      'documents/terms.stanza.md': unsorted,
    });
    await formatProject(storage, { check: false });
    const text = storage.texts.get('documents/terms.stanza.md') ?? '';
    expect(terms(text)).toEqual(['Pump', 'weir']);
    expect(text).toContain('```stanza-table');
  });
});
