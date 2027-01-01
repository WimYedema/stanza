import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { editProjectDataSteps, parseProject } from '@stanza/format';
import { loadProject, type LoadedProject, type ProjectStorage } from '@stanza/project';
import type { SectionChange, SectionDraft } from '../shared/data-protocol.js';
import { dataModel } from './data-model.js';
import { sectionDeclaration, sectionEffect, sectionSteps } from './section-change.js';

const PROJECT = `stanza-format: 1
title: 'Notes'
stylesheet: 'house.yaml'
record-types:
  note:
    key: number
    fields:
      number: { type: text, required: true, sequence: 'N-00' }
  action:
    fields:
      title: { type: text }
document-types:
  note:
    record: note
    file-name: '{number}-{title}'
    sections:
      - { heading: 'Context', content: text } # why it is written
      - { heading: 'Actions', required: false, content: [{ table: action }] }
      - { heading: 'Outcome' }
`;

const document = (number: string, body: string): string =>
  `---\nstanza-format: 1\ntitle: "Note ${number}"\ntype: "note"\nnumber: "${number}"\n---\n\n${body}`;

const STYLESHEET = readFileSync(
  new URL('../../../../examples/risk-register/styles/register.yaml', import.meta.url),
  'utf8',
);

const FILES: Readonly<Record<string, string>> = {
  'stanza.yaml': PROJECT,
  'house.yaml': STYLESHEET,
  // Fits its type.
  'N-01-a.stanza.md': document('N-01', '## Context\n\nWhy.\n\n## Outcome\n\nDone.\n'),
  // Has no Outcome, and a code block in its Context.
  'N-02-b.stanza.md': document(
    'N-02',
    '## Context\n\n<!-- stanza: #cd00000001 -->\n```\ncode\n```\n',
  ),
  // Another type: never counted.
  'other.stanza.md': '---\nstanza-format: 1\ntitle: "Other"\n---\n\n## Outcome\n',
};

const storage = (files: Readonly<Record<string, string>>): ProjectStorage => ({
  readText: (path) => {
    const text = files[path];
    return text === undefined ? Promise.reject(new Error(`No ${path}.`)) : Promise.resolve(text);
  },
  readBytes: (path) => Promise.resolve(new TextEncoder().encode(files[path] ?? '')),
  list: (directory) =>
    Promise.resolve(
      directory === '' ? Object.keys(files).map((name) => ({ name, directory: false })) : [],
    ),
  writeFile: () => Promise.reject(new Error('read only')),
  writeText: () => Promise.reject(new Error('read only')),
});

async function load(files: Readonly<Record<string, string>> = FILES): Promise<LoadedProject> {
  const project = await loadProject(storage(files));
  if (project.settings === undefined) throw new Error('The project has errors.');
  return project;
}

const modelOf = (project: LoadedProject) => {
  if (project.settings === undefined) throw new Error('The project has errors.');
  return dataModel(project, project.settings);
};

const noteType = (project: LoadedProject) => {
  const type = project.settings?.documentTypes?.find((each) => each.name === 'note');
  if (type === undefined) throw new Error('No type note.');
  return type;
};

const OUTCOME: SectionDraft = { heading: 'Outcome', level: 2, required: true };
const set = (draft: SectionDraft): SectionChange => ({ kind: 'set', draft });
const REMOVE: SectionChange = { kind: 'remove' };

describe('sectionDeclaration', () => {
  it('writes the level when it is not 2, required when it is not, content as one or a list', () => {
    expect(sectionDeclaration(OUTCOME)).toEqual({ heading: 'Outcome' });
    expect(
      sectionDeclaration({
        heading: 'Actions',
        level: 3,
        required: false,
        content: [{ kind: 'typed-table', recordType: 'action' }],
      }),
    ).toEqual({ heading: 'Actions', level: 3, required: false, content: { table: 'action' } });
    expect(
      sectionDeclaration({
        ...OUTCOME,
        content: [{ kind: 'text' }, { kind: 'form', recordType: 'note' }],
      }),
    ).toEqual({ heading: 'Outcome', content: ['text', { form: 'note' }] });
  });
});

describe('sectionSteps', () => {
  it('writes the section on its line, keeping the comments of the others, or removes it', () => {
    const type = parseProject(PROJECT).settings.documentTypes?.[0];
    if (type === undefined) throw new Error('No type.');
    const changed = editProjectDataSteps(
      PROJECT,
      sectionSteps(type, 2, set({ ...OUTCOME, required: false, content: [{ kind: 'text' }] })),
    );
    expect(changed.ok && changed.text).toContain(
      "      - { heading: 'Context', content: text } # why it is written\n",
    );
    expect(changed.ok && changed.text).toContain(
      '      - { heading: Outcome, required: false, content: text }\n',
    );
    const removed = editProjectDataSteps(PROJECT, sectionSteps(type, 1, REMOVE));
    expect(removed.ok && removed.text).not.toContain('Actions');
    const moved = editProjectDataSteps(PROJECT, sectionSteps(type, 2, { kind: 'move', to: 0 }));
    expect(moved.ok && moved.text).toContain(
      "      - { heading: 'Outcome' }\n      - { heading: 'Context', content: text } # why it is written\n",
    );
  });
});

describe('the document types in the model', () => {
  it('gives the key, sequence, next key, an example file name and the documents', async () => {
    const project = await load();
    const [note] = modelOf(project).documentTypes;
    expect(note).toMatchObject({
      name: 'note',
      record: 'note',
      key: 'number',
      sequence: 'N-00',
      nextKey: 'N-03',
      fileName: '{number}-{title}',
      example: 'N-03-a-new-document.stanza.md',
      documents: 2,
    });
  });

  it('gives each section its rule and the documents that break it', async () => {
    const project = await load();
    const [note] = modelOf(project).documentTypes;
    expect(note?.sections.map((section) => [section.heading, section.required])).toEqual([
      ['Context', true],
      ['Actions', false],
      ['Outcome', true],
    ]);
    expect(note?.sections[1]?.content).toEqual([{ kind: 'typed-table', recordType: 'action' }]);
    expect(note?.sections[0]?.breaks).toEqual([
      {
        path: 'N-02-b.stanza.md',
        source: { path: 'N-02-b.stanza.md', nodeId: 'cd00000001' },
        problems: ['The section "Context" holds paragraphs and lists, not a code block.'],
        state: 'shown',
      },
    ]);
    expect(note?.sections[1]?.breaks).toEqual([]);
    expect(note?.sections[2]?.breaks.map((each) => [each.path, each.state])).toEqual([
      ['N-02-b.stanza.md', 'shown'],
    ]);
  });

  it('marks a document whose problem the baseline accepts', async () => {
    const project = await load({
      ...FILES,
      'stanza-baseline.yaml': 'N-02-b.stanza.md:\n  missing-section: 1\n',
    });
    const [note] = modelOf(project).documentTypes;
    expect(note?.sections[2]?.breaks[0]?.state).toBe('accepted');
    expect(note?.sections[0]?.breaks[0]?.state).toBe('shown');
  });
});

describe('sectionEffect', () => {
  it('gives the documents that would no longer fit and those that would come to fit', async () => {
    const project = await load();
    const type = noteType(project);
    // Context at level 3 is missing from both documents.
    const breaks = sectionEffect(
      { project: PROJECT, types: new Map() },
      project.documents,
      type,
      0,
      set({ heading: 'Context', level: 3, required: true, content: [{ kind: 'text' }] }),
    );
    expect(breaks.breaks).toEqual([
      {
        path: 'N-01-a.stanza.md',
        problems: ['A document of the type note has the section "Context" at level 3.'],
      },
    ]);
    expect(breaks.fits).toEqual([]);
    expect(breaks.refused).toBeUndefined();
    // The second document has another problem, so an optional Outcome does not make it fit.
    expect(
      sectionEffect(
        { project: PROJECT, types: new Map() },
        project.documents,
        type,
        2,
        set({ ...OUTCOME, required: false }),
      ),
    ).toEqual({ breaks: [], fits: [] });
    const removed = sectionEffect(
      { project: PROJECT, types: new Map() },
      project.documents,
      type,
      0,
      REMOVE,
    );
    expect(removed.breaks).toEqual([]);
    expect(removed.fits).toEqual([]);
  });

  it('gives a document that only lacks the section as coming to fit when it is optional', async () => {
    const project = await load({
      ...FILES,
      'N-02-b.stanza.md': document('N-02', '## Context\n\nWhy.\n'),
    });
    expect(
      sectionEffect(
        { project: PROJECT, types: new Map() },
        project.documents,
        noteType(project),
        2,
        set({ ...OUTCOME, required: false }),
      ),
    ).toEqual({ breaks: [], fits: ['N-02-b.stanza.md'] });
  });

  it('refuses a heading that the type has already at that level, as stanza.yaml would be invalid', async () => {
    const project = await load();
    const effect = sectionEffect(
      { project: PROJECT, types: new Map() },
      project.documents,
      noteType(project),
      2,
      set({ ...OUTCOME, heading: 'Context' }),
    );
    expect(effect.refused).toContain('The section "Context" is named twice.');
  });

  it('gives the documents that a move puts out of order', async () => {
    const project = await load();
    // Outcome before Context: the first document has them the other way round.
    expect(
      sectionEffect(
        { project: PROJECT, types: new Map() },
        project.documents,
        noteType(project),
        2,
        { kind: 'move', to: 0 },
      ),
    ).toEqual({
      breaks: [
        {
          path: 'N-01-a.stanza.md',
          problems: [
            'The section "Outcome" comes before "Context" in a document of the type note.',
          ],
        },
      ],
      fits: [],
    });
  });
});
