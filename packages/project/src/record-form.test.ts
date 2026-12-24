import { describe, expect, it } from 'vitest';
import type { NodeId } from '@stanza/core';
import { serializeDocument } from '@stanza/format';
import { loadProject } from './load.js';
import { exampleProject, memoryStorage } from './memory-storage.testing.js';
import { planRecordForm, type RecordFormRequest } from './record-form.js';

/** A table of data becomes sections, and back, with the references of a project (ADR 0179). */

const doc = (title: string, text: string): string =>
  `---\nstanza-format: 1\ntitle: "${title}"\ndocument-number: "${title}"\n---\n\n${text}`;
const RISKS = doc(
  'Risks',
  `<!-- stanza: #aa00000001 -->
# Risks

<!-- stanza: #tt00000001 type="risk" -->
| ID | Name | Owner |
| --- | --- | --- |
| R-1 | Late | Ann |
| R-2 | Fire | Bob |
`,
);
const NOTE = doc(
  'Note',
  'See [the late one](risks.stanza.md#tt00000001/R-1), [all](#tt00000001) and [there](#aa00000001).\n',
);
const TYPES = `record-types:
  risk:
    key: id
    fields:
      id: { type: text, label: ID }
      name: { type: text }
      owner: { type: text }
`;

async function plan(
  request: RecordFormRequest,
  changes: Readonly<Record<string, string>> = {},
  more = '',
) {
  const files = exampleProject();
  const project = await loadProject(
    memoryStorage({
      ...files,
      'stanza.yaml': `${files['stanza.yaml'] ?? ''}\n${TYPES}${more}`,
      'documents/risks.stanza.md': RISKS,
      'documents/note.stanza.md': NOTE,
      ...changes,
    }),
  );
  const path = 'documents/risks.stanza.md';
  const document = project.documents.find((each) => each.path === path)?.document;
  const { settings } = project;
  if (document === undefined || settings === undefined) throw new Error('No project.');
  let count = 0;
  return planRecordForm(
    { settings, documents: project.documents, data: project.data },
    path,
    document,
    request,
    () => `gg0000000${String((count += 1))}` as NodeId,
  );
}
const TABLE: RecordFormRequest = { into: 'sections', id: 'tt00000001' as NodeId };

describe('records in their other form', () => {
  it('takes the references of the other documents along', async () => {
    const made = await plan(TABLE);
    if ('refused' in made) throw new Error(made.refused);
    expect(made).toMatchObject({ records: 2, references: 0, set: 'risk' });
    expect(made.leaves).toBeUndefined();
    expect(made.others.map(({ path, count }) => [path, count])).toEqual([
      ['documents/note.stanza.md', 2],
    ]);
    expect(serializeDocument(made.others[0]?.document ?? made.document)).toContain(
      'See [the late one](risks.stanza.md#gg00000001), [all](#aa00000001) and [there](#aa00000001).',
    );
    expect(serializeDocument(made.document)).toContain('records="risk" title="name"');
  });

  it('makes a set of their own when their set has another table', async () => {
    const other = doc(
      'More',
      '<!-- stanza: #tt00000002 type="risk" -->\n| ID | Name |\n| --- | --- |\n| R-3 | Flood |\n',
    );
    const made = await plan(TABLE, { 'documents/more.stanza.md': other });
    expect(made).toMatchObject({ set: 'risk-sections', leaves: 'risk' });
    if ('refused' in made) return;
    expect(serializeDocument(made.document)).toContain('set="risk-sections"');
  });

  it('keeps the name that the catalogue gives, whose entry goes', async () => {
    const made = await plan(
      TABLE,
      {},
      'data:\n  register:\n    source: documents/risks.stanza.md#tt00000001\n',
    );
    expect(made).toMatchObject({ set: 'register', entry: 'register' });
    if ('refused' in made) return;
    expect(serializeDocument(made.document)).toContain('records="risk" set="register"');
  });

  it('goes back, with the references', async () => {
    const sections = doc(
      'Risks',
      `<!-- stanza: #aa00000001 records="risk" title="name" -->
# Risks

<!-- stanza: #hh00000001 -->
## R-1: Late

- owner: Ann

<!-- stanza: #pp00000001 -->
Because.
`,
    );
    const back = (target: string, type = TYPES) =>
      plan(
        { into: 'table', id: 'aa00000001' as NodeId },
        {
          'stanza.yaml': `${exampleProject()['stanza.yaml'] ?? ''}\n${type}`,
          'documents/risks.stanza.md': sections,
          'documents/note.stanza.md': doc('Note', `See [it](#${target}).\n`),
        },
      );
    const rich = `${TYPES}      why: { type: rich-text }\n`;
    const made = await back('hh00000001', rich);
    if ('refused' in made) throw new Error(made.refused);
    expect(serializeDocument(made.others[0]?.document ?? made.document)).toContain(
      'See [it](#gg00000001/R-1).',
    );
    expect(await back('pp00000001', rich)).toEqual({
      refused:
        'The reference "it" in documents/note.stanza.md points at text that would become part of a cell, where it cannot. Point it at the whole section first.',
    });
    expect(await back('hh00000001')).toEqual({
      refused: '"R-1: Late" has text, and Risk has no property for it.',
    });
  });

  it('says what is in the way, with the columns to choose others from', async () => {
    const made = await plan(TABLE, {
      'documents/risks.stanza.md': RISKS.replace('| Fire |', '|  |'),
    });
    expect(made).toMatchObject({
      refused: 'Row 2 has no Name, which is its heading.',
      columns: { title: 'name' },
    });
    expect(await plan({ into: 'table', id: 'aa00000001' as NodeId })).toEqual({
      refused: 'The sections under this heading have no properties.',
    });
  });
});
