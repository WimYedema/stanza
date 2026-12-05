// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  DataModel,
  DataSetView,
  FieldView,
  RecordTypeView,
} from '../../shared/data-protocol.js';
import { keysOf, recordForm } from './record-form.js';
import { recordInspector, recordTable, type SetsActions } from './sets-view.js';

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
  fields: RISK.fields.map(({ name, label }) => ({ name, label })),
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
  fields: [{ name: 'name', label: 'Name' }],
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

  it('picks a choice, yes or no, and a key of the referred type, keeping a value that does not fit', () => {
    root.append(recordForm(MODEL, RISK, RECORD, edit));
    const options = (name: string): string[] =>
      [...control(name).querySelectorAll('option')].map((each) => each.textContent);
    expect(options('status')).toEqual(['—', 'open', 'closed', 'wilted (not allowed)']);
    expect(control('status').value).toBe('wilted');
    expect(options('insured')).toEqual(['—', 'yes', 'no']);
    expect(options('owner')).toEqual(['—', 'Ann', 'Ben']);
    change('status', 'open');
    expect(edit).toHaveBeenLastCalledWith('status', 'open');
    change('insured', '');
    expect(edit).toHaveBeenLastCalledWith('insured', '');
  });

  it('sends a list as its items: checked choices, or text split at commas', () => {
    root.append(recordForm(MODEL, RISK, RECORD, edit));
    expect(control('areas:roof').parentElement?.textContent).toBe('roof (not allowed)');
    control('areas:office').click();
    expect(edit).toHaveBeenLastCalledWith('areas', ['site', 'roof', 'office']);
    control('areas:site').click();
    expect(edit).toHaveBeenLastCalledWith('areas', ['roof']);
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

  it('removes a record after asking, naming the records that refer to it', () => {
    const referred = {
      ...RECORD,
      referredBy: [
        {
          set: 'actions',
          place: 2,
          key: 'A-02',
          field: 'risk',
          source: { path: 'register.stanza.md', nodeId: 'r2abcdefgh' },
        },
      ],
    };
    root.append(recordInspector(RISKS, referred, act, recordForm(MODEL, RISK, referred, edit)));
    const buttonOf = (text: string): HTMLButtonElement => {
      const found = [...root.querySelectorAll('button')].find((b) => b.textContent === text);
      if (found === undefined) throw new Error(`No button "${text}".`);
      return found;
    };
    buttonOf('Remove record').click();
    expect(spies.removeRecord).not.toHaveBeenCalled();
    const confirm = root.querySelector('.confirm');
    expect(confirm?.querySelector('p')?.textContent).toBe('Remove R-001 from data/risks.yaml?');
    expect(confirm?.querySelector('.error')?.textContent).toBe(
      '1 record refers to it, and would then refer to a key that is not there:',
    );
    buttonOf('actions · A-02 · risk').click();
    expect(spies.open).toHaveBeenCalledWith({ path: 'register.stanza.md', nodeId: 'r2abcdefgh' });
    buttonOf('Cancel').click();
    expect(root.querySelector('.confirm')).toBeNull();
    buttonOf('Remove record').click();
    buttonOf('Remove').click();
    expect(spies.removeRecord).toHaveBeenCalledWith('risks', 1);
  });

  it('offers no removal for a record that is not in an owned file', () => {
    root.append(recordInspector(OWNERS_READ, RECORD, act));
    expect(root.querySelector('.removal')).toBeNull();
  });

  it('shows the form in the record inspector in place of the values', () => {
    root.append(recordInspector(RISKS, RECORD, act, recordForm(MODEL, RISK, RECORD, edit)));
    expect(root.querySelector('dl')).toBeNull();
    expect(root.querySelector('.record-form')).not.toBeNull();
    expect(root.textContent).toContain(
      'A change is written to data/risks.yaml in its normal form, and saved.',
    );
  });
});
