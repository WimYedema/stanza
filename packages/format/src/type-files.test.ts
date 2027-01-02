import { describe, expect, it } from 'vitest';
import { parseRecordTypeFile } from './data-settings.js';
import { editRecordTypeFile, recordTypeFileText, type DataValue } from './edit-project-data.js';
import { editProjectFiles } from './edit-project-files.js';
import { parseProject } from './project.js';

const ACTION = `# What is done about a risk.
label: Action
key: code
fields:
  code: { type: text, required: true } # the key
  status: { type: choice, values: [open, done] }
`;

const PROJECT = `keimeno-format: 1
stylesheet: 'styles/house.yaml'
record-types:
  risk:
    fields:
      title: { type: text }
data:
  actions: { source: 'data/actions.yaml', type: action, owned: true }
`;

const action = () => {
  const read = parseRecordTypeFile('action', ACTION);
  if (read.type === undefined) throw new Error('No type.');
  return read.type;
};

describe('record types in files of their own (ADR 0151)', () => {
  it('reads a type from its file, named by the file', () => {
    const read = parseRecordTypeFile('action', ACTION);
    expect(read.diagnostics).toEqual([]);
    expect(read.type).toMatchObject({ name: 'action', label: 'Action', key: 'code' });
    expect(read.type?.fields.map((field) => field.name)).toEqual(['code', 'status']);
  });

  it('reports a file whose name is no record name, and problems at their place in the file', () => {
    expect(parseRecordTypeFile('Action', ACTION).diagnostics).toEqual([
      expect.objectContaining({ code: 'invalid-record-type' }),
    ]);
    const bad = parseRecordTypeFile('action', 'fields:\n  code: { type: txt }\n');
    expect(bad.diagnostics).toEqual([expect.objectContaining({ path: 'fields.code.type' })]);
    expect(parseRecordTypeFile('action', 'label: Action\n').diagnostics).toEqual([
      expect.objectContaining({ code: 'missing-property' }),
    ]);
  });

  it('gives the project the types of their files, after its own', () => {
    expect(parseProject(PROJECT).diagnostics.length).toBeGreaterThan(0);
    const read = parseProject(PROJECT, { types: [action()] });
    expect(read.diagnostics).toEqual([]);
    expect(read.settings.recordTypes?.map((type) => type.name)).toEqual(['risk', 'action']);
  });

  it('reports a type in both places at the project file, and keeps its own', () => {
    const twice = { ...action(), name: 'risk' };
    const read = parseProject(PROJECT, { types: [twice, action()] });
    expect(read.diagnostics).toEqual([
      expect.objectContaining({ code: 'duplicate-record-type', path: 'record-types.risk' }),
    ]);
    expect(read.settings.recordTypes?.map((type) => type.name)).toEqual(['risk', 'action']);
  });

  it('writes a new type as its file, which reads back as it was', () => {
    const text = recordTypeFileText('action', {
      label: 'Action',
      key: 'code',
      fields: { code: { type: 'text', required: true }, due: { type: 'date' } },
    });
    expect(text).toBe(
      'label: Action\nkey: code\nfields:\n  code: { type: text, required: true }\n  due: { type: date }\n',
    );
    expect(parseRecordTypeFile('action', text).diagnostics).toEqual([]);
  });

  it('changes a type in its file as in keimeno.yaml, and keeps its comments', () => {
    const context = parseProject(PROJECT, { types: [action()] }).settings;
    const edit = editRecordTypeFile(
      ACTION,
      'action',
      [
        {
          part: { part: 'field', recordType: 'action', field: 'due' },
          change: { kind: 'add', value: { type: 'date' } },
        },
        {
          part: { part: 'choice-value', recordType: 'action', field: 'status', value: 'late' },
          change: { kind: 'add' },
        },
        {
          part: { part: 'record-type', recordType: 'action' },
          change: { kind: 'set-property', property: 'label', value: 'Step' },
        },
      ],
      context,
    );
    expect(edit).toEqual({
      ok: true,
      text: `# What is done about a risk.
label: Step
key: code
fields:
  code: { type: text, required: true } # the key
  status: { type: choice, values: [open, done, late] }
  due: { type: date }
`,
    });
  });

  it('refuses a change that would make the type or the project invalid', () => {
    const context = parseProject(PROJECT, { types: [action()] }).settings;
    const keyless = editRecordTypeFile(
      ACTION,
      'action',
      [
        {
          part: { part: 'field', recordType: 'action', field: 'code' },
          change: { kind: 'remove' },
        },
      ],
      context,
    );
    expect(keyless).toMatchObject({ ok: false, code: 'invalid-result' });
    if (!keyless.ok) expect(keyless.message).toContain('types/action.yaml');
    const other = editRecordTypeFile(
      ACTION,
      'action',
      [
        {
          part: { part: 'field', recordType: 'risk', field: 'due' },
          change: { kind: 'add', value: { type: 'date' } },
        },
      ],
      context,
    );
    expect(other.ok).toBe(false);
  });
});

describe('editProjectFiles (ADR 0151)', () => {
  const files = { project: PROJECT, types: new Map([['action', ACTION]]) };

  it('writes a new type to a file of its own, and the rest to keimeno.yaml', () => {
    const edit = editProjectFiles(files, [
      {
        part: { part: 'record-type', recordType: 'owner' },
        change: { kind: 'add', value: { fields: { name: { type: 'text' } } } },
      },
      {
        part: { part: 'data-set', set: 'owners' },
        change: { kind: 'add', value: { source: 'data/owners.yaml', type: 'owner' } },
      },
    ]);
    if (!edit.ok) throw new Error(edit.message);
    expect([...edit.types]).toEqual([['owner', 'fields:\n  name: { type: text }\n']]);
    expect([...edit.created]).toEqual(['owner']);
    expect(edit.project).toContain("  owners: { source: 'data/owners.yaml', type: owner }");
    expect(edit.project).not.toContain('  owner:\n');
  });

  it('changes a type where it is: in its file, or in keimeno.yaml', () => {
    const edit = editProjectFiles(files, [
      {
        part: { part: 'field', recordType: 'action', field: 'due' },
        change: { kind: 'add', value: { type: 'date' } },
      },
      {
        part: { part: 'field', recordType: 'risk', field: 'due' },
        change: { kind: 'add', value: { type: 'date' } },
      },
    ]);
    if (!edit.ok) throw new Error(edit.message);
    expect(edit.types.get('action')).toContain('  due: { type: date }\n');
    expect(edit.created.size).toBe(0);
    expect(edit.project).toContain('      due: { type: date }');
  });

  it('refuses a type that is there, or would be invalid, and changes nothing', () => {
    const add = (name: string, value: DataValue) =>
      editProjectFiles(files, [
        { part: { part: 'record-type', recordType: name }, change: { kind: 'add', value } },
      ]);
    expect(add('action', { fields: {} })).toMatchObject({ ok: false, code: 'exists' });
    expect(add('owner', { fields: { name: { type: 'txt' } } })).toMatchObject({
      ok: false,
      code: 'invalid-result',
    });
    expect(add('risk', { fields: {} })).toMatchObject({ ok: false, code: 'exists' });
  });
});
