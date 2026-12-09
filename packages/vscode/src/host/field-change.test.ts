import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { editProjectDataSteps, parseProject } from '@stanza/format';
import { loadProject, type LoadedProject, type ProjectStorage } from '@stanza/project';
import type { FieldDraft } from '../shared/data-protocol.js';
import { placedViews, recordSets } from './data-model.js';
import {
  addFieldEdit,
  changedType,
  fieldDeclaration,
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
stylesheet: styles/default.yaml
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
