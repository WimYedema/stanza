import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildProject } from './build.js';
import { loadProject } from './load.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';

/** References that show a property, over the documents and data of a project (ADR 0178). */

const RISKS = `---
keimeno-format: 1
title: "Risks"
document-number: "R-1"
---

<!-- keimeno: #tt00000001 type="risk" -->
| ID | Level | Next |
| --- | --- | --- |
| R-1 | high | R-2 |
| R-2 |  |  |
`;
const note = (text: string): string =>
  `---\nkeimeno-format: 3\ntitle: "Note"\ndocument-number: "N-2"\n---\n\n${text}\n`;
const TYPES = (shows: string): string =>
  `record-types:\n  risk:\n    key: id\n${shows}    fields:\n      id: { type: text, label: ID }\n      level: { type: text }\n      next: { type: reference, to: risk }\n`;

const project = (text: string, shows = '') => {
  const files = exampleProject();
  return memoryStorage({
    ...files,
    'keimeno.yaml': `${files['keimeno.yaml'] ?? ''}\n${TYPES(shows)}`,
    'documents/risks.k.md': RISKS,
    'documents/note.k.md': note(text),
  });
};
const found = async (text: string, shows?: string) =>
  (await loadProject(project(text, shows))).diagnostics
    .filter((each) => each.code.startsWith('property') || each.code === 'invalid-record-type')
    .map((each) => `${each.severity} ${each.code}: ${each.message}`);

describe('the references that show a property', () => {
  it('can point into another document, and are its text and a link in the DOCX', async () => {
    const storage = project(
      'Level ![level](keimeno:field:level:tt00000001/R-1) in ![number](keimeno:field:document-number), next ![next](keimeno:field:next:tt00000001/R-1).',
      '    shows: level\n',
    );
    const result = await buildProject(storage, {
      outDir: 'build',
      timestamp: new Date('2026-03-04T05:06:07Z'),
    });
    expect(result.diagnostics.filter((each) => each.severity === 'error')).toEqual([]);
    const bytes = storage.written.get('build/documents/note.docx') ?? new Uint8Array();
    const parts = unzipSync(bytes);
    const words = strFromU8(parts['word/document.xml'] ?? new Uint8Array()).replace(/<[^>]+>/g, '');
    // R-2 has no level to show, so the reference shows its key.
    expect(words).toContain('Level high in N-2, next R-2.');
    expect(strFromU8(parts['word/_rels/document.xml.rels'] ?? new Uint8Array())).toContain(
      'risks.docx',
    );
  });

  it('are reported once when what they show is not there, or is empty', async () => {
    expect(
      await found(
        '![a](keimeno:field:owner:tt00000001/R-1) ![b](keimeno:field:level:tt00000001/R-9) ![c](keimeno:title:nn00000001) ![d](keimeno:field:level:tt00000001/R-2)',
      ),
    ).toEqual([
      'error property-reference-unknown: The reference "c" points at the block nn00000001, which is not in this project.',
      'error property-reference-unknown: The reference "b" points at the row "R-9" of the table tt00000001, which has no row with that key.',
      'error property-reference-unknown: The reference "a" cannot show owner: a Risk has no property owner.',
      'warning property-reference-empty: The reference "d" shows nothing: Level has no value there.',
    ]);
  });

  it('refuse a type that shows a field it does not have, or one with several values', async () => {
    expect(await found('Text.', '    shows: owner\n')).toEqual([
      'error invalid-record-type: "owner", which it shows, is no field of "risk".',
    ]);
    expect(await found('Text.', '    shows: next\n')).toEqual([
      'error invalid-record-type: A reference can only show text, a number or a choice.',
    ]);
  });
});
