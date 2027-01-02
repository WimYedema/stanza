import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  editProjectDataSteps,
  editProjectFiles,
  parseDocument,
  parseProject,
  parseRecordTypeFile,
  planRecordSetup,
  planTableData,
  serializeDocument,
  withTableData,
  type DataStep,
  type TableDataPlan,
} from '@stanza/format';
import { loadProject, type LoadedProject, type ProjectStorage } from '@stanza/project';
import type { FieldDraft } from '../shared/data-protocol.js';
import { placedViews, recordSets } from './data-model.js';
import {
  addFieldSteps,
  changedType,
  createDataSetSteps,
  fieldDeclaration,
  tableDataSteps,
  fieldEffect,
  fieldSteps,
} from './field-change.js';

/** A project file with no type files of their own. */
const only = (project: string) => ({ project, types: new Map<string, string>() });

/** The steps made over a project file with no type files; it fails the test when refused. */
function applied(project: string, steps: readonly DataStep[]) {
  const edit = editProjectFiles(only(project), steps);
  if (!edit.ok) throw new Error(edit.message);
  return edit;
}

/** The record type a type file holds. */
function typeIn(name: string, text: string | undefined) {
  const read = parseRecordTypeFile(name, text ?? '');
  expect(read.diagnostics).toEqual([]);
  return read.type;
}

/** A project in memory, read only. */
function memoryOf(files: ReadonlyMap<string, string>): ProjectStorage {
  return {
    readText: (path) => {
      const text = files.get(path);
      return text === undefined ? Promise.reject(new Error(path)) : Promise.resolve(text);
    },
    readBytes: (path) => Promise.reject(new Error(path)),
    list: (directory) =>
      Promise.resolve(
        [...files.keys()]
          .filter((path) => (directory === '' ? true : path.startsWith(`${directory}/`)))
          .map((path) => (directory === '' ? path : path.slice(directory.length + 1)))
          .map((path) => path.split('/'))
          .map((parts) => ({ name: parts[0] ?? '', directory: parts.length > 1 }))
          .filter((entry, index, all) => all.findIndex((e) => e.name === entry.name) === index),
      ),
    writeFile: () => Promise.reject(new Error('read only')),
    writeText: () => Promise.reject(new Error('read only')),
  };
}

const EXAMPLE = fileURLToPath(new URL('../../../../examples/risk-register', import.meta.url));

const storage: ProjectStorage = {
  readText: (path) => readFile(join(EXAMPLE, path), 'utf8'),
  readBytes: async (path) => new Uint8Array(await readFile(join(EXAMPLE, path))),
  list: async (directory) =>
    (await readdir(join(EXAMPLE, directory), { withFileTypes: true }))
      .filter((entry) => entry.name !== 'build')
      .map((entry) => ({ name: entry.name, directory: entry.isDirectory() })),
  writeFile: () => Promise.reject(new Error('read only')),
  writeText: () => Promise.reject(new Error('read only')),
};

async function example(): Promise<{ project: LoadedProject; text: string }> {
  const project = await loadProject(storage);
  const text = (await readFile(join(EXAMPLE, 'keimeno.yaml'), 'utf8')).replaceAll('\r\n', '\n');
  return { project, text };
}

const STATUS: FieldDraft = {
  name: 'status',
  label: 'Status',
  type: { kind: 'choice', values: ['open', 'mitigated', 'closed'] },
  required: true,
};

describe('fieldDeclaration', () => {
  it('writes the label only when the name does not give it, and required only when so', () => {
    expect(fieldDeclaration(STATUS)).toEqual({
      type: 'choice',
      values: ['open', 'mitigated', 'closed'],
      required: true,
    });
    expect(
      fieldDeclaration({
        name: 'tags',
        label: 'Labels',
        type: { kind: 'list', of: { kind: 'reference', to: 'owner' } },
        required: false,
      }),
    ).toEqual({ label: 'Labels', type: 'list', of: 'reference', to: 'owner' });
    expect(
      fieldDeclaration({
        name: 'due',
        label: 'Due',
        type: { kind: 'date', month: true },
        required: false,
        sequence: 'X-0',
      }),
    ).toEqual({ type: 'date', month: true });
    expect(
      fieldDeclaration({
        name: 'mass',
        label: 'Mass',
        type: { kind: 'number', unit: 'kg', decimals: 0 },
        required: false,
      }),
    ).toEqual({ type: 'number', unit: 'kg', decimals: 0 });
  });
});

describe('fieldSteps', () => {
  it('renames the key field with the key of its type, as one edit', async () => {
    const { project, text } = await example();
    const risk = project.settings?.recordTypes?.find((type) => type.name === 'risk');
    if (risk === undefined) throw new Error('No risk.');
    const draft: FieldDraft = {
      name: 'code',
      label: 'No.',
      type: { kind: 'text' },
      required: true,
      sequence: 'R-000',
    };
    const edit = editProjectDataSteps(text, fieldSteps(risk, 'number', draft));
    if (!edit.ok) throw new Error(edit.message);
    const after = parseProject(edit.text).settings.recordTypes?.find((t) => t.name === 'risk');
    expect(after?.key).toBe('code');
    expect(after?.fields[0]).toMatchObject({ name: 'code', label: 'No.', sequence: 'R-000' });
    expect(changedType(risk, 'number', draft).key).toBe('code');
    expect(changedType(risk, 'number', undefined).key).toBeUndefined();
    expect(fieldSteps(risk, 'title', undefined)).toEqual([
      { part: { part: 'field', recordType: 'risk', field: 'title' }, change: { kind: 'remove' } },
    ]);
  });
});

describe('fieldEffect', () => {
  async function effectOf(field: string, draft: FieldDraft | undefined) {
    const { project, text } = await example();
    const settings = project.settings;
    const risk = settings?.recordTypes?.find((type) => type.name === 'risk');
    if (settings === undefined || risk === undefined) throw new Error('No risk.');
    return fieldEffect(
      only(text),
      project,
      recordSets(project, settings),
      placedViews(project),
      risk,
      field,
      draft,
    );
  }

  it('counts the records a removed value no longer fits, with where they are, and the views', async () => {
    const effect = await effectOf('status', {
      ...STATUS,
      type: { kind: 'choice', values: ['open', 'closed'] },
    });
    const risks = effect.sets.find((set) => set.set === 'risks');
    expect(risks?.breaks.length).toBeGreaterThan(0);
    expect(risks?.breaks[0]?.source?.path).toBe('data/risks.yaml');
    expect(risks?.breaks[0]?.problems.join(' ')).toContain('mitigated');
    expect(effect.views.some((view) => view.data === 'risks')).toBe(true);
    expect(effect.refused).toBeUndefined();
  });

  it('finds nothing for a new label, and refuses a change that makes keimeno.yaml invalid', async () => {
    expect(await effectOf('status', { ...STATUS, label: 'State' })).toEqual({
      sets: [],
      views: [],
    });
    const removed = await effectOf('number', undefined);
    expect(removed.refused).toContain('invalid');
  });
});

describe('a field added from a line of a record (ADR 0127)', () => {
  const text = `keimeno-format: 1
stylesheet: styles/register.yaml
# The items.
record-types:
  item:
    key: number
    fields:
      number: { type: text, required: true }
      title: { type: text, required: true }
      text: { type: rich-text }
`;

  it('adds the field with its guessed type at its place, and keeps the comment', () => {
    const edit = applied(
      text,
      addFieldSteps({ recordType: 'item', name: 'due', guess: 'month', at: 2 }),
    );
    expect(edit.types.size).toBe(0);
    expect(edit.project).toContain('# The items.');
    const { settings } = parseProject(edit.project);
    const item = settings.recordTypes?.find((type) => type.name === 'item');
    expect(item?.fields.map((field) => field.name)).toEqual(['number', 'title', 'due', 'text']);
    expect(item?.fields[2]?.type).toEqual({ kind: 'date', month: true });
  });

  it('refuses a field that the type has', () => {
    const steps = addFieldSteps({ recordType: 'item', name: 'title', guess: 'text', at: 0 });
    expect(editProjectFiles(only(text), steps).ok).toBe(false);
  });

  it('adds the field to the file of a type of its own (ADR 0151)', () => {
    const files = {
      project: 'keimeno-format: 1\nstylesheet: styles/default.yaml\n',
      types: new Map([['item', '# An item.\nfields:\n  title: { type: text }\n']]),
    };
    const edit = editProjectFiles(
      files,
      addFieldSteps({ recordType: 'item', name: 'due', guess: 'month', at: 1 }),
    );
    if (!edit.ok) throw new Error(edit.message);
    expect(edit.project).toBe(files.project);
    expect(edit.types.get('item')).toBe(
      '# An item.\nfields:\n  title: { type: text }\n  due: { type: date, month: true }\n',
    );
  });
});

describe('Create data set (ADR 0127)', () => {
  const settings = `keimeno-format: 1
# The look.
stylesheet: styles/register.yaml
`;
  const document = `---
keimeno-format: 1
title: Plans
---

# Plans

## T-2: Paint the shed

- size: M

The north wall first.

## Fix the gate

- due: 2026-12-01
`;

  it('writes the record type, document type and set, which the document then meets', async () => {
    const plan = planRecordSetup(parseDocument(document).document, {
      name: 'plans',
      level: 2,
      prefix: 'T-',
    });
    const edit = applied(
      settings,
      createDataSetSteps({ name: 'plans', level: 2, prefix: 'T-', fields: plan.fields }),
    );
    expect(edit.project).toContain('# The look.');
    // The type is a file of its own; the document type and set are in keimeno.yaml (ADR 0151).
    expect([...edit.created]).toEqual(['plans']);
    expect(edit.project).not.toContain('record-types');
    const type = typeIn('plans', edit.types.get('plans'));
    expect(type?.key).toBe('number');
    expect(type?.fields.map((field) => field.name)).toEqual([
      'number',
      'title',
      'size',
      'due',
      'text',
    ]);
    const files = new Map([
      ['keimeno.yaml', edit.project],
      ['types/plans.yaml', edit.types.get('plans') ?? ''],
      ['plans.k.md', serializeDocument(plan.document)],
      ['styles/register.yaml', await readFile(join(EXAMPLE, 'styles/register.yaml'), 'utf8')],
    ]);
    const project = await loadProject(memoryOf(files));
    const problems = project.diagnostics.filter((each) => each.severity === 'error');
    expect(problems).toEqual([]);
    const set = project.data.find((each) => each.name === 'plans')?.set;
    expect(set?.records.map(({ record }) => record.values.get('number'))).toEqual(['T-2', 'T-3']);
  });
});

async function tableProject(rows: string): Promise<{
  project: LoadedProject;
  plan: TableDataPlan;
  typed: string;
}> {
  const document = `---
keimeno-format: 1
title: "Plan"
---

<!-- keimeno: #hd00000001 -->
# Risks

<!-- keimeno: #tb00000001 -->
${rows}
`;
  const parsed = parseDocument(document).document;
  const table = parsed.blocks.find((block) => block.type === 'table');
  if (table?.type !== 'table') throw new Error('No table.');
  const plan = planTableData(table, { heading: 'Risks', taken: new Set() });
  if ('refused' in plan) throw new Error(plan.refused);
  const settings =
    'keimeno-format: 1\nstylesheet: styles/register.yaml\ndocuments:\n  - plan.k.md\n';
  const edit = applied(settings, tableDataSteps(plan));
  const keys = ['k1', 'k2', 'k3', 'k4'];
  const typed = serializeDocument({
    ...parsed,
    blocks: parsed.blocks.map((block) =>
      block.type === 'table'
        ? withTableData(
            block,
            plan.name,
            plan.key === undefined ? (): string => keys.shift() ?? 'none' : undefined,
          )
        : block,
    ),
  });
  const files = new Map([
    ['keimeno.yaml', edit.project],
    ...[...edit.types].map(([name, text]): [string, string] => [`types/${name}.yaml`, text]),
    ['plan.k.md', typed],
    ['styles/register.yaml', await readFile(join(EXAMPLE, 'styles/register.yaml'), 'utf8')],
  ]);
  return { project: await loadProject(memoryOf(files)), plan, typed };
}

describe('the edit of a table that becomes data (ADR 0145)', () => {
  it('writes the record type with its label, key and fields to its own file, and no set', () => {
    const settings = 'keimeno-format: 1\nstylesheet: styles/default.yaml\n';
    const edit = applied(
      settings,
      tableDataSteps({
        name: 'risks',
        label: 'Risks',
        key: 'id',
        fields: [
          { name: 'id', label: 'ID', type: { kind: 'text' }, required: true },
          {
            name: 'status',
            label: 'Status',
            type: { kind: 'choice', values: ['open', 'closed'] },
            required: false,
          },
          { name: 'due', label: 'Due', type: { kind: 'date', month: true }, required: false },
        ],
      }),
    );
    // The type is a file of its own, and the table names its set by its type: keimeno.yaml is as it
    // was (ADR 0151).
    expect(edit.project).toBe(settings);
    expect([...edit.created]).toEqual(['risks']);
    const type = typeIn('risks', edit.types.get('risks'));
    expect(type?.label).toBe('Risks');
    expect(type?.key).toBe('id');
    expect(
      type?.fields.map((field) => [field.name, field.label, field.type, field.required]),
    ).toEqual([
      ['id', 'ID', { kind: 'text' }, true],
      ['status', 'Status', { kind: 'choice', values: ['open', 'closed'] }, false],
      ['due', 'Due', { kind: 'date', month: true }, false],
    ]);
  });

  it('gives a project that reads the table as records, with the first column as the ID', async () => {
    const { project, plan, typed } = await tableProject(
      '| ID | Name | Status |\n| --- | --- | --- |\n| R-1 | Fire | open |\n| R-2 | Flood | closed |\n| R-3 | Theft | open |\n| R-4 | Storm | open |',
    );
    expect(project.diagnostics.filter((each) => each.severity === 'error')).toEqual([]);
    const set = project.data.find((each) => each.name === 'risks')?.set;
    expect(set?.records.map(({ key }) => key)).toEqual(['R-1', 'R-2', 'R-3', 'R-4']);
    expect(plan.fields[2]?.type).toEqual({ kind: 'choice', values: ['open', 'closed'] });
    expect(typed).toContain('<!-- keimeno: #tb00000001 type="risks" -->');
  });

  it("gives a project that reads the table as records, with Stanza's own keys", async () => {
    const { project, plan } = await tableProject(
      '| Name | Status |\n| --- | --- |\n| Fire | open |\n| Flood | closed |\n| Theft | open |\n| Storm | open |',
    );
    expect(plan.key).toBeUndefined();
    expect(project.diagnostics.filter((each) => each.severity === 'error')).toEqual([]);
    const set = project.data.find((each) => each.name === 'risks')?.set;
    expect(set?.records.map(({ key }) => key)).toEqual(['k1', 'k2', 'k3', 'k4']);
  });

  it("writes no key for a type with Stanza's own key", () => {
    const edit = applied(
      'keimeno-format: 1\nstylesheet: styles/default.yaml\n',
      tableDataSteps({
        name: 'notes',
        label: 'Notes',
        fields: [{ name: 'note', label: 'Note', type: { kind: 'text' }, required: false }],
      }),
    );
    expect(typeIn('notes', edit.types.get('notes'))?.key).toBeUndefined();
  });
});

describe('the cell styles of a choice (ADR 0181)', () => {
  const draft: FieldDraft = {
    name: 'status',
    label: 'Status',
    type: { kind: 'choice', values: ['high', 'low'] },
    required: false,
    styles: { gone: 'calm', high: 'alarm' },
  };

  it('are written for the values the choice still has', () => {
    expect(fieldDeclaration(draft)).toEqual({
      type: 'choice',
      values: ['high', 'low'],
      styles: { high: 'alarm' },
    });
    expect(fieldDeclaration({ ...draft, type: { kind: 'text' } })).toEqual({ type: 'text' });
  });

  it('stay with the type, as does the field its references show, when a field is renamed', () => {
    const type = {
      name: 'risk',
      label: 'Risk',
      shows: 'status',
      fields: [{ ...draft, styles: { high: 'alarm' } }],
    };
    const changed = changedType(type, 'status', { ...draft, name: 'state' });
    expect(changed.shows).toBe('state');
    expect(changed.fields[0]?.styles).toEqual({ high: 'alarm' });
    expect(fieldSteps(type, 'status', { ...draft, name: 'state' })).toContainEqual({
      part: { part: 'record-type', recordType: 'risk' },
      change: { kind: 'set-property', property: 'shows', value: 'state' },
    });
  });
});
