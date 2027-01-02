// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  DataModel,
  DataSetView,
  FieldView,
  RecordTypeView,
} from '../../shared/data-protocol.js';
import { fieldProblem } from '../shared/field-control.js';
import { keysOf, recordForm } from './record-form.js';
import { recordInspector, recordTable, type SetsActions } from './sets-view.js';
import { EMPTY_PROJECT } from './project-view.testing.js';

const field = (name: string, type: FieldView['type'], required = false): FieldView => ({
  name,
  label: `${name.slice(0, 1).toUpperCase()}${name.slice(1)}`,
  type,
  required,
  filled: 0,
  views: [],
});

const RISK: RecordTypeView = {
  name: 'risk',
  label: 'Risk',
  key: 'number',
  fields: [
    { ...field('number', { kind: 'text' }, true), sequence: 'R-000' },
    field('status', { kind: 'choice', values: ['open', 'closed'] }, true),
    field('owner', { kind: 'reference', to: 'owner' }),
    field('insured', { kind: 'yes-no' }),
    field('review', { kind: 'date', month: true }),
    field('cost', { kind: 'number' }),
    field('mitigation', { kind: 'rich-text' }),
    field('areas', { kind: 'list', of: { kind: 'choice', values: ['site', 'office'] } }),
    field('tags', { kind: 'list', of: { kind: 'text' } }),
  ],
  records: 1,
  sets: ['risks'],
  referredBy: [],
  forms: [],
  views: [],
  documentTypes: [],
};

const RECORD = {
  place: 1,
  key: 'R-001',
  values: { number: 'R-001' },
  written: {
    number: 'R-001',
    status: 'wilted',
    owner: 'Ann',
    insured: 'yes',
    areas: ['site', 'roof'],
    tags: ['a', 'b'],
  },
  problems: 0,
};

const RISKS: DataSetView = {
  name: 'risks',
  group: 'files',
  catalogued: true,
  source: 'data/risks.yaml',
  type: 'risk',
  typeFrom: 'catalogue',
  key: 'number',
  access: 'owned',
  nextKey: 'R-002',
  fields: RISK.fields.map(({ name, label, type }) => ({ name, label, type })),
  records: [RECORD],
  problems: [],
  views: [],
  referredBy: [],
};

const OWNERS_READ: DataSetView = {
  name: 'owners',
  group: 'files',
  catalogued: true,
  source: 'data/owners.csv',
  type: 'owner',
  typeFrom: 'catalogue',
  key: 'name',
  access: 'read-only',
  fields: [{ name: 'name', label: 'Name', type: { kind: 'text' } }],
  records: [
    { place: 1, key: 'Ann', values: {}, problems: 0 },
    { place: 2, key: 'Ben', values: {}, problems: 0 },
  ],
  problems: [],
  views: [],
  referredBy: [],
};

const MODEL: DataModel = {
  sets: [RISKS, OWNERS_READ],
  recordTypes: [RISK],
  documentTypes: [],
  documentTypeNames: [],
  cellStyles: [],
  project: EMPTY_PROJECT,
  problemCount: { shown: 0, accepted: 0 },
};

const spies = {
  selectSet: vi.fn(),
  selectRow: vi.fn(),
  showAll: vi.fn(),
  open: vi.fn(),
  openRecordType: vi.fn(),
  addChoiceValue: vi.fn(),
  newSet: vi.fn(),
  addSet: vi.fn(),
  cancelNewSet: vi.fn(),
  addRecord: vi.fn(),
  removeRecord: vi.fn(),
  moveRecord: vi.fn(),
  stays: vi.fn(),
  keepRemoval: vi.fn(),
  cancelRemoval: vi.fn(),
  sortBy: vi.fn(),
  openFilter: vi.fn(),
  clearSorting: vi.fn(),
  clearFilters: vi.fn(),
};
const act: SetsActions = spies;
const edit = vi.fn();

let root: HTMLElement;
beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  for (const spy of [...Object.values(spies), edit]) spy.mockClear();
});
afterEach(() => {
  document.body.replaceChildren();
});

const control = (name: string): HTMLInputElement => {
  const found = root.querySelector<HTMLInputElement>(`[data-control="${name}"]`);
  if (found === null) throw new Error(`No control "${name}".`);
  return found;
};
const change = (name: string, value: string): void => {
  const input = control(name);
  input.value = value;
  input.dispatchEvent(new Event('change'));
};

describe('recordForm', () => {
  it('gives each field of the type a control in its order, marking required and key', () => {
    root.append(recordForm(MODEL, RISK, RECORD, edit));
    const labels = [...root.querySelectorAll('.record-form > label > span:first-child')];
    expect(labels.map((each) => each.textContent)).toEqual([
      'Number (required) (key)',
      'Status (required)',
      'Owner',
      'Insured',
      'Review',
      'Cost',
      'Mitigation',
      'Areas',
      'Tags',
    ]);
    expect(control('number').value).toBe('R-001');
    expect(control('review').placeholder).toBe('YYYY-MM');
    expect(control('mitigation').tagName).toBe('TEXTAREA');
    expect(control('tags').value).toBe('a, b');
  });

  it('picks a choice and a key of the referred type, and yes or no with a check box, as a form in a document does', () => {
    root.append(recordForm(MODEL, RISK, RECORD, edit));
    const options = (name: string): string[] =>
      [...control(name).querySelectorAll('option')].map((each) => each.textContent);
    expect(options('status')).toEqual(['—', 'open', 'closed', 'wilted (not allowed)']);
    expect(control('status').value).toBe('wilted');
    expect(options('owner')).toEqual(['—', 'Ann', 'Ben']);
    change('status', 'open');
    expect(edit).toHaveBeenLastCalledWith('status', 'open');
    const insured = control('insured');
    expect(insured.type).toBe('checkbox');
    expect(insured.checked).toBe(true);
    insured.click();
    expect(edit).toHaveBeenLastCalledWith('insured', 'no');
  });

  it('marks an empty required field and a value that does not read, with the reason', () => {
    const record = { ...RECORD, written: { number: '', status: 'open', review: '2027-13' } };
    root.append(recordForm(MODEL, RISK, record, edit));
    const label = (name: string) => control(name).closest('label');
    expect(label('number')?.className).toBe('form-required');
    expect(label('number')?.title).toBe('Number is required.');
    expect(label('status')?.className).toBe('');
    expect(label('review')?.className).toBe('form-invalid');
    expect(control('review').getAttribute('aria-invalid')).toBe('true');
    expect(label('review')?.title).toMatch(/^Review /);
    expect(fieldProblem(field('cost', { kind: 'number' }), 'many')?.kind).toBe('invalid');
    expect(fieldProblem(field('cost', { kind: 'number' }), '12')).toBeUndefined();
  });

  it('shows the unit of a number, and takes it off a value typed with it (ADR 0188)', () => {
    const mass = field('mass', { kind: 'number', unit: 'kg' });
    root.append(recordForm(MODEL, { ...RISK, fields: [mass] }, RECORD, edit));
    const input = control('mass');
    expect(input.closest('label')?.querySelector('span')?.textContent).toBe('Mass (kg)');
    for (const typed of ['12.5 kg', '12.5 g']) {
      input.value = typed;
      input.dispatchEvent(new Event('change'));
    }
    expect(edit.mock.calls).toEqual([
      ['mass', '12.5'],
      ['mass', '12.5 g'],
    ]);
  });

  it('sends a list as its items: checked choices, or text split at commas', () => {
    root.append(recordForm(MODEL, RISK, RECORD, edit));
    expect(control('areas:roof').parentElement?.textContent).toBe('roof (not allowed)');
    control('areas:office').click();
    expect(edit).toHaveBeenLastCalledWith('areas', ['site', 'roof', 'office']);
    control('areas:site').click();
    expect(edit).toHaveBeenLastCalledWith('areas', ['roof', 'office']);
    change('tags', ' x, ,y ');
    expect(edit).toHaveBeenLastCalledWith('tags', ['x', 'y']);
  });

  it('finds the keys of a type in its sets, each once', () => {
    expect(keysOf(MODEL, 'owner')).toEqual(['Ann', 'Ben']);
    expect(keysOf(MODEL, 'nothing')).toEqual([]);
  });
});

describe('records of an owned file in the Data sets view', () => {
  it('offers "+ New record" with the next key for an owned file only', () => {
    root.append(recordTable(RISKS, undefined, false, act));
    const add = root.querySelector<HTMLButtonElement>('.add-record');
    expect(add?.textContent).toBe('+ New record R-002');
    add?.click();
    expect(spies.addRecord).toHaveBeenCalledWith('risks');
    root.replaceChildren(recordTable(OWNERS_READ, undefined, false, act));
    expect(root.querySelector('.add-record')).toBeNull();
    root.replaceChildren(recordTable({ ...RISKS, records: [] }, undefined, false, act));
    expect(root.querySelector('.add-record')).not.toBeNull();
  });

  it('removes a record as a change to keep, naming the records that refer to it', () => {
    const referred = {
      ...RECORD,
      referredBy: [
        {
          set: 'actions',
          place: 2,
          key: 'A-02',
          field: 'risk',
          source: { path: 'register.k.md', nodeId: 'r2abcdefgh' },
        },
      ],
    };
    const form = () => recordForm(MODEL, RISK, referred, edit);
    root.append(recordInspector(RISKS, referred, act, form()));
    const buttonOf = (text: string): HTMLButtonElement => {
      const found = [...root.querySelectorAll('button')].find((b) => b.textContent === text);
      if (found === undefined) throw new Error(`No button "${text}".`);
      return found;
    };
    buttonOf('Remove record').click();
    expect(spies.removeRecord).toHaveBeenCalledWith('risks', 1);

    // While the removal waits, the inspector shows what it does, as for a field or a section.
    root.replaceChildren(recordInspector(RISKS, referred, act, form(), true));
    expect(root.querySelector('.record-form')).toBeNull();
    expect(root.textContent).toContain(
      'R-001 is removed from data/risks.yaml when the change is kept.',
    );
    expect([...root.querySelectorAll('h2')].map((h) => h.textContent)).toContain(
      'What this change does',
    );
    expect(root.querySelector('.effect b')?.textContent).toBe(
      '1 record would refer to a key that is not there',
    );
    buttonOf('actions · A-02 · risk').click();
    expect(spies.open).toHaveBeenCalledWith({ path: 'register.k.md', nodeId: 'r2abcdefgh' });
    buttonOf('Keep the change').click();
    expect(spies.keepRemoval).toHaveBeenCalled();
    buttonOf('Cancel').click();
    expect(spies.cancelRemoval).toHaveBeenCalled();

    root.replaceChildren(recordInspector(RISKS, RECORD, act, form(), true));
    expect(root.textContent).toContain('No record refers to it.');
  });

  it('offers no removal for a record that is not in an owned file', () => {
    root.append(recordInspector(OWNERS_READ, RECORD, act));
    expect(root.querySelector('.removal')).toBeNull();
  });

  it('shows the form in the record inspector in place of the values', () => {
    root.append(recordInspector(RISKS, RECORD, act, recordForm(MODEL, RISK, RECORD, edit)));
    expect(root.querySelector('dl')).toBeNull();
    expect(root.querySelector('.record-form')).not.toBeNull();
    // A change waits to be saved as any other, so nothing needs saying about saving.
    expect(root.textContent).not.toContain('saved');
  });
});
