import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  editProjectDataSteps,
  parseDocument,
  parseProject,
  planRecordSetup,
  planTableData,
  serializeDocument,
  withTableData,
  type TableDataPlan,
} from '@stanza/format';
import { loadProject, type LoadedProject, type ProjectStorage } from '@stanza/project';
import type { FieldDraft } from '../shared/data-protocol.js';
import { placedViews, recordSets } from './data-model.js';
import {
  addFieldEdit,
  changedType,
  createDataSetEdit,
  fieldDeclaration,
  tableDataEdit,
  tableSetEdit,
  fieldEffect,
  fieldSteps,
} from './field-change.js';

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
  const text = (await readFile(join(EXAMPLE, 'stanza.yaml'), 'utf8')).replaceAll('\r\n', '\n');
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
      text,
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

  it('finds nothing for a new label, and refuses a change that makes stanza.yaml invalid', async () => {
    expect(await effectOf('status', { ...STATUS, label: 'State' })).toEqual({
      sets: [],
      views: [],
    });
    const removed = await effectOf('number', undefined);
    expect(removed.refused).toContain('invalid');
  });
});

describe('a field added from a line of a record (ADR 0127)', () => {
  const text = `stanza-format: 1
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
    const edit = addFieldEdit(text, { recordType: 'item', name: 'due', guess: 'month', at: 2 });
    if (!edit.ok) throw new Error(edit.message);
    expect(edit.text).toContain('# The items.');
    const { settings } = parseProject(edit.text);
    const item = settings.recordTypes?.find((type) => type.name === 'item');
    expect(item?.fields.map((field) => field.name)).toEqual(['number', 'title', 'due', 'text']);
    expect(item?.fields[2]?.type).toEqual({ kind: 'date', month: true });
  });

  it('refuses a field that the type has', () => {
    expect(addFieldEdit(text, { recordType: 'item', name: 'title', guess: 'text', at: 0 }).ok).toBe(
      false,
    );
  });
});

describe('Create data set (ADR 0127)', () => {
  const settings = `stanza-format: 1
# The look.
stylesheet: styles/register.yaml
`;
  const document = `---
stanza-format: 1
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
    const edit = createDataSetEdit(settings, {
      name: 'plans',
      level: 2,
      prefix: 'T-',
      fields: plan.fields,
    });
    if (!edit.ok) throw new Error(edit.message);
    expect(edit.text).toContain('# The look.');
    const parsed = parseProject(edit.text).settings;
    const type = parsed.recordTypes?.find((each) => each.name === 'plans');
    expect(type?.key).toBe('number');
    expect(type?.fields.map((field) => field.name)).toEqual([
      'number',
      'title',
      'size',
      'due',
      'text',
    ]);
    const files = new Map([
      ['stanza.yaml', edit.text],
      ['plans.stanza.md', serializeDocument(plan.document)],
      ['styles/register.yaml', await readFile(join(EXAMPLE, 'styles/register.yaml'), 'utf8')],
    ]);
    const memory: ProjectStorage = {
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
    const project = await loadProject(memory);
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
stanza-format: 1
title: "Plan"
---

<!-- stanza: #hd00000001 -->
# Risks

<!-- stanza: #tb00000001 -->
${rows}
`;
  const parsed = parseDocument(document).document;
  const table = parsed.blocks.find((block) => block.type === 'table');
  if (table?.type !== 'table') throw new Error('No table.');
  const plan = planTableData(table, { heading: 'Risks', taken: new Set() });
  if ('refused' in plan) throw new Error(plan.refused);
  const settings =
    'stanza-format: 1\nstylesheet: styles/register.yaml\ndocuments:\n  - plan.stanza.md\n';
  const edit = tableDataEdit(settings, { ...plan, source: 'plan.stanza.md#tb00000001' });
  if (!edit.ok) throw new Error(edit.message);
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
    ['stanza.yaml', edit.text],
    ['plan.stanza.md', typed],
    ['styles/register.yaml', await readFile(join(EXAMPLE, 'styles/register.yaml'), 'utf8')],
  ]);
  const memory: ProjectStorage = {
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
  return { project: await loadProject(memory), plan, typed };
}

describe('the edit of a table that becomes data (ADR 0145)', () => {
  it('writes the record type with its label, key and fields, and the set of the table', () => {
    const settings = 'stanza-format: 1\nstylesheet: styles/default.yaml\n';
    const edit = tableDataEdit(settings, {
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
      source: 'documents/plan.stanza.md#tb00000001',
    });
    if (!edit.ok) throw new Error(edit.message);
    const { settings: read, diagnostics } = parseProject(edit.text);
    expect(diagnostics).toEqual([]);
    const type = read.recordTypes?.find((each) => each.name === 'risks');
    expect(type?.label).toBe('Risks');
    expect(type?.key).toBe('id');
    expect(
      type?.fields.map((field) => [field.name, field.label, field.type, field.required]),
    ).toEqual([
      ['id', 'ID', { kind: 'text' }, true],
      ['status', 'Status', { kind: 'choice', values: ['open', 'closed'] }, false],
      ['due', 'Due', { kind: 'date', month: true }, false],
    ]);
    expect(edit.text).toContain("source: 'documents/plan.stanza.md#tb00000001'");
  });

  it('gives a project that reads the table as records, with the first column as the ID', async () => {
    const { project, plan, typed } = await tableProject(
      '| ID | Name | Status |\n| --- | --- | --- |\n| R-1 | Fire | open |\n| R-2 | Flood | closed |\n| R-3 | Theft | open |\n| R-4 | Storm | open |',
    );
    expect(project.diagnostics.filter((each) => each.severity === 'error')).toEqual([]);
    const set = project.data.find((each) => each.name === 'risks')?.set;
    expect(set?.records.map(({ key }) => key)).toEqual(['R-1', 'R-2', 'R-3', 'R-4']);
    expect(plan.fields[2]?.type).toEqual({ kind: 'choice', values: ['open', 'closed'] });
    expect(typed).toContain('<!-- stanza: #tb00000001 type="risks" -->');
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
    const edit = tableDataEdit('stanza-format: 1\n', {
      name: 'notes',
      label: 'Notes',
      fields: [{ name: 'note', label: 'Note', type: { kind: 'text' }, required: false }],
      source: 'notes.stanza.md#tb00000002',
    });
    if (!edit.ok) throw new Error(edit.message);
    expect(parseProject(edit.text).settings.recordTypes?.[0]?.key).toBeUndefined();
  });

  it('writes only the set for a type the project has', () => {
    const settings = [
      'stanza-format: 1',
      'stylesheet: styles/default.yaml',
      'record-types:',
      '  risk:',
      '    fields:',
      "      title: { label: 'Risk', type: text }",
      'data:',
      "  risk: { source: 'register.stanza.md#tb00000001' }",
      '',
    ].join('\n');
    const edit = tableSetEdit(settings, { name: 'risk-2', source: 'plan.stanza.md#tb00000002' });
    if (!edit.ok) throw new Error(edit.message);
    const { settings: read, diagnostics } = parseProject(edit.text);
    expect(diagnostics).toEqual([]);
    expect(read.recordTypes?.map((type) => type.name)).toEqual(['risk']);
    expect(read.data?.map((set) => set.name)).toEqual(['risk', 'risk-2']);
    expect(edit.text).toContain("source: 'plan.stanza.md#tb00000002'");
    expect(tableSetEdit(settings, { name: 'risk', source: 'x.stanza.md#tb00000003' }).ok).toBe(
      false,
    );
  });
});
