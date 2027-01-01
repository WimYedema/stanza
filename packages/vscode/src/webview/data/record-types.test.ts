// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  CellStyleView,
  DataModel,
  FieldEffectView,
  FieldView,
  RecordTypeView,
} from '../../shared/data-protocol.js';
import {
  draftOf,
  fieldInspector,
  onlyStylesDiffer,
  sameDraft,
  type FieldActions,
} from './field-inspector.js';
import {
  newFieldName,
  recordTypesView,
  shownRecordType,
  typeText,
  visibleRecordTypes,
  type TypesActions,
} from './types-view.js';

const RISK: RecordTypeView = {
  name: 'risk',
  label: 'Risk',
  key: 'number',
  fields: [
    {
      name: 'number',
      label: 'No.',
      type: { kind: 'text' },
      required: true,
      sequence: 'R-000',
      filled: 3,
      views: [],
    },
    {
      name: 'status',
      label: 'Status',
      type: { kind: 'choice', values: ['open', 'closed'] },
      required: true,
      filled: 3,
      counts: [
        { value: 'open', count: 2, allowed: true },
        { value: 'closed', count: 0, allowed: true },
        { value: 'wilted', count: 1, allowed: false },
      ],
      views: [{ document: 'register.stanza.md', nodeId: 'v1abcdefgh', layout: 'grid' }],
    },
    {
      name: 'owner',
      label: 'Owner',
      type: { kind: 'list', of: { kind: 'reference', to: 'owner' } },
      required: false,
      filled: 1,
      views: [],
    },
  ],
  records: 3,
  sets: ['risks'],
  referredBy: [{ type: 'action', field: 'risk' }],
  forms: [{ document: 'form.stanza.md', nodeId: 'f1abcdefgh' }],
  views: [{ document: 'register.stanza.md', nodeId: 'v1abcdefgh', layout: 'grid', data: 'risks' }],
  documentTypes: ['report'],
};

const MODEL: DataModel = {
  sets: [],
  recordTypes: [RISK, { ...RISK, name: 'owner', label: 'Owner', key: 'name', fields: [] }],
  documentTypes: [],
  documentTypeNames: [],
  cellStyles: [],
  problemCount: { shown: 0, accepted: 0 },
  everyDocument: { ...RISK, name: 'metadata-fields', label: 'Metadata' },
};

const spies = {
  selectRecordType: vi.fn(),
  selectDocumentType: vi.fn(),
  selectSection: vi.fn(),
  moveSection: vi.fn(),
  addSection: vi.fn(),
  selectSet: vi.fn(),
  selectField: vi.fn(),
  moveField: vi.fn(),
  addField: vi.fn(),
  open: vi.fn(),
};
const act: TypesActions = spies;

let root: HTMLElement;
beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  for (const spy of Object.values(spies)) spy.mockClear();
});
afterEach(() => {
  document.body.replaceChildren();
});

const rows = (): HTMLTableRowElement[] => [
  ...root.querySelectorAll<HTMLTableRowElement>('tbody tr'),
];
const byText = (text: string): HTMLButtonElement => {
  const found = [...root.querySelectorAll('button')].find((each) => each.textContent === text);
  if (found === undefined) throw new Error(`No button "${text}".`);
  return found;
};

describe('recordTypesView', () => {
  it('lists the types, metadata-fields under Every document, and finds by field', () => {
    root.append(recordTypesView(MODEL, '', 'risk', undefined, act));
    expect([...root.querySelectorAll('.type-list h2')].map((h) => h.textContent)).toEqual([
      'Record types',
      'Every document',
    ]);
    expect(visibleRecordTypes(MODEL, 'STATUS').map((type) => type.name)).toEqual([
      'risk',
      'metadata-fields',
    ]);
    expect(shownRecordType(MODEL, '', 'nothing')?.name).toBe('risk');
  });

  it('shows the fields as a table with their type and records, and selects one', () => {
    root.append(recordTypesView(MODEL, '', 'risk', 'status', act));
    expect(rows().map((row) => [...row.cells].map((cell) => cell.textContent))).toEqual([
      ['number (key)', 'No.', 'text', 'yes', '3 of 3'],
      ['status', 'Status', 'choice: open, closed', 'yes', '3 of 3'],
      ['owner', 'Owner', 'list of reference to owner', '', '1 of 3'],
    ]);
    expect(rows()[1]?.getAttribute('aria-selected')).toBe('true');
    rows()[2]?.click();
    expect(spies.selectField).toHaveBeenCalledWith('risk', 'owner');
  });

  it('moves the selected field with Alt+↑ and Alt+↓, not past either end', () => {
    root.append(recordTypesView(MODEL, '', 'risk', 'status', act));
    const key = (row: HTMLElement | undefined, name: string): void => {
      row?.dispatchEvent(new KeyboardEvent('keydown', { key: name, altKey: true }));
    };
    key(rows()[1], 'ArrowUp');
    expect(spies.moveField).toHaveBeenLastCalledWith('risk', 'status', 0);
    key(rows()[1], 'ArrowDown');
    expect(spies.moveField).toHaveBeenLastCalledWith('risk', 'status', 2);
    key(rows()[0], 'ArrowUp');
    rows()[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(spies.moveField).toHaveBeenCalledTimes(2);
  });

  it('adds a field with a name the type does not have, and shows what uses the type', () => {
    root.append(recordTypesView(MODEL, '', 'risk', undefined, act));
    byText('+ New field').click();
    expect(spies.addField).toHaveBeenCalledWith('risk', 'field');
    expect([...root.querySelectorAll('.used-by li')].map((li) => li.textContent)).toEqual([
      'Set risks',
      'Referred to by action.risk',
      'Form in form.stanza.md',
      'View of risks in register.stanza.md (grid)',
      'Metadata of report',
    ]);
    byText('action.risk').click();
    expect(spies.selectRecordType).toHaveBeenCalledWith('action');
    byText('form.stanza.md').click();
    expect(spies.open).toHaveBeenCalledWith({ path: 'form.stanza.md', nodeId: 'f1abcdefgh' });
  });

  it('shows metadata-fields read only', () => {
    root.append(recordTypesView(MODEL, '', 'metadata-fields', undefined, act));
    expect(root.querySelector('.add-field')).toBeNull();
    expect(rows()[0]?.draggable).toBe(false);
    rows()[0]?.click();
    expect(spies.selectField).not.toHaveBeenCalled();
  });
});

describe('typeText and newFieldName', () => {
  it('says a type shortly, and finds a free name', () => {
    expect(typeText({ kind: 'date', month: true })).toBe('date (month)');
    expect(typeText({ kind: 'number' })).toBe('number');
    expect(typeText({ kind: 'number', unit: 'kg', decimals: 1 })).toBe('number (kg, 1 decimal)');
    expect(typeText({ kind: 'list', of: { kind: 'choice', values: ['a', 'b'] } })).toBe(
      'list of choice: a, b',
    );
    const named = (...names: string[]): RecordTypeView => ({
      ...RISK,
      fields: names.map((name) => ({ ...RISK.fields[0], name }) as RecordTypeView['fields'][0]),
    });
    expect(newFieldName(named('field', 'field-2'))).toBe('field-3');
  });
});

const field = (name: string): FieldView => {
  const found = RISK.fields.find((each) => each.name === name);
  if (found === undefined) throw new Error(`No field ${name}.`);
  return found;
};
const STATUS = field('status');
const TYPES = ['risk', 'owner'];
const CELLS: readonly CellStyleView[] = [
  { name: 'alarm', label: 'Alarm', background: '#F9DEDA', color: '#9B2C1C', bold: true },
  { name: 'calm', label: 'Calm' },
];

const fieldSpies = {
  change: vi.fn(),
  keep: vi.fn(),
  cancel: vi.fn(),
  open: vi.fn(),
  selectSet: vi.fn(),
};
const fieldAct: FieldActions = fieldSpies;

beforeEach(() => {
  for (const spy of Object.values(fieldSpies)) spy.mockClear();
});

const control = (name: string): HTMLElement => {
  const found = root.querySelector<HTMLElement>(`[data-control="${name}"]`);
  if (found === null) throw new Error(`No control "${name}".`);
  return found;
};
const input = (name: string): HTMLInputElement => control(name) as HTMLInputElement;
const select = (name: string): HTMLSelectElement => control(name) as HTMLSelectElement;
const lastDraft = (): unknown => fieldSpies.change.mock.lastCall?.[0];

describe('fieldInspector', () => {
  it('edits the name, label, type and required as a draft of the whole field', () => {
    root.append(fieldInspector(RISK, STATUS, undefined, undefined, TYPES, CELLS, fieldAct));
    expect(root.querySelector('.breadcrumb')?.textContent).toBe('Record types › risk › status');
    const name = input('Name');
    name.value = 'state';
    name.dispatchEvent(new Event('change'));
    expect(lastDraft()).toEqual({ ...draftOf(STATUS), name: 'state' });
    const required = input('Required');
    required.checked = false;
    required.dispatchEvent(new Event('change'));
    expect(lastDraft()).toEqual({ ...draftOf(STATUS), required: false });
  });

  it('sets the unit and the decimals of a number (ADR 0188)', () => {
    const type = { kind: 'number', unit: 'kg' } as const;
    const mass: FieldView = { ...STATUS, name: 'mass', label: 'Mass', type };
    root.append(fieldInspector(RISK, mass, undefined, undefined, TYPES, CELLS, fieldAct));
    const set = (name: string, value: string): unknown => {
      input(name).value = value;
      input(name).dispatchEvent(new Event('change'));
      return (lastDraft() as { readonly type: unknown }).type;
    };
    expect(input('Unit').value).toBe('kg');
    expect(set('Unit', ' m³ ')).toEqual({ kind: 'number', unit: 'm³' });
    expect(set('Unit', '')).toEqual({ kind: 'number' });
    expect(set('Decimals', '2')).toEqual({ kind: 'number', unit: 'kg', decimals: 2 });
    expect(set('Decimals', 'two')).toEqual({ kind: 'number', unit: 'kg' });
    // A list of numbers has neither.
    select('Type').value = 'list';
    select('Type').dispatchEvent(new Event('change'));
    expect(lastDraft()).toMatchObject({ type: { kind: 'list', of: { kind: 'number' } } });
  });

  it('says where the document types with records take the value from (B-364)', () => {
    const theme: FieldView = {
      ...STATUS,
      sources: [
        { documentType: 'backlog', kind: 'group' },
        { documentType: 'backlog-done', kind: 'fields' },
      ],
    };
    root.append(fieldInspector(RISK, theme, undefined, undefined, TYPES, CELLS, fieldAct));
    expect([...root.querySelectorAll('.field-sources li')].map((each) => each.textContent)).toEqual(
      [
        'From the heading one level up, in backlog.',
        "Only from the record's own list of fields, in backlog-done; empty where it does not name it.",
      ],
    );
    root.replaceChildren(
      fieldInspector(RISK, STATUS, undefined, undefined, TYPES, CELLS, fieldAct),
    );
    expect(root.querySelector('.field-sources')).toBeNull();
  });

  it('lists the built-in types first, then a reference to each record type', () => {
    root.append(fieldInspector(RISK, STATUS, undefined, undefined, TYPES, CELLS, fieldAct));
    const type = select('Type');
    expect([...type.options].map((each) => each.textContent)).toEqual([
      'text',
      'rich-text',
      'number',
      'choice',
      'date',
      'yes-no',
      'list',
      'reference to risk',
      'reference to owner',
    ]);
    type.value = 'list';
    type.dispatchEvent(new Event('change'));
    expect(lastDraft()).toMatchObject({
      type: { kind: 'list', of: { kind: 'choice', values: ['open', 'closed'] } },
    });
    type.value = 'reference:owner';
    type.dispatchEvent(new Event('change'));
    expect(lastDraft()).toMatchObject({ type: { kind: 'reference', to: 'owner' } });
  });

  it('gives each value a cell style, which goes when the value goes (ADR 0181)', () => {
    const styled: FieldView = { ...STATUS, styles: { open: 'alarm' } };
    root.append(fieldInspector(RISK, styled, undefined, undefined, TYPES, CELLS, fieldAct));
    const value = root.querySelector<HTMLElement>('.choice-values .value');
    expect(value?.style.backgroundColor).toBe('rgb(249, 222, 218)');
    const open = select('Cell style of open');
    expect(open.value).toBe('alarm');
    expect([...open.options].map((each) => each.textContent)).toEqual([
      '(no cell style)',
      'Alarm',
      'Calm',
    ]);
    const closed = select('Cell style of closed');
    closed.value = 'calm';
    closed.dispatchEvent(new Event('change'));
    expect(lastDraft()).toMatchObject({ styles: { open: 'alarm', closed: 'calm' } });
    root.querySelector<HTMLButtonElement>('.choice-values button[title="Remove open"]')?.click();
    expect(lastDraft()).not.toHaveProperty('styles');
    open.value = '';
    open.dispatchEvent(new Event('change'));
    expect(lastDraft()).not.toHaveProperty('styles');
  });

  it('tells a change of the cell styles alone from any other (B-544)', () => {
    const now = draftOf(STATUS);
    expect(onlyStylesDiffer(STATUS, now)).toBe(false);
    expect(onlyStylesDiffer(STATUS, { ...now, styles: { open: 'alarm' } })).toBe(true);
    expect(onlyStylesDiffer(STATUS, { ...now, required: !now.required })).toBe(false);
    expect(onlyStylesDiffer(STATUS, { ...now, label: 'State', styles: { open: 'alarm' } })).toBe(
      false,
    );
    expect(onlyStylesDiffer(STATUS, null)).toBe(false);
  });

  it('says where to make a cell style when the stylesheet has none', () => {
    root.append(fieldInspector(RISK, STATUS, undefined, undefined, TYPES, [], fieldAct));
    expect(root.querySelector('select.cell-style')).toBeNull();
    expect(root.textContent).toContain('add one in the style editor, under Cell styles');
  });

  it('gives a choice its values with their records, moved, removed, added and allowed', () => {
    root.append(fieldInspector(RISK, STATUS, undefined, undefined, TYPES, CELLS, fieldAct));
    expect(
      [...root.querySelectorAll('.choice-values li')].map(
        (li) => li.querySelector('.muted')?.textContent,
      ),
    ).toEqual(['2 records', '0 records', 'not listed, 1 record']);
    expect(byText('↑').disabled).toBe(true);
    byText('↓').click();
    expect(lastDraft()).toMatchObject({ type: { values: ['closed', 'open'] } });
    root
      .querySelectorAll<HTMLButtonElement>('.choice-values button[title="Remove open"]')[0]
      ?.click();
    expect(lastDraft()).toMatchObject({ type: { values: ['closed'] } });
    byText('Allow').click();
    expect(lastDraft()).toMatchObject({ type: { values: ['open', 'closed', 'wilted'] } });
    const text = input('New value');
    text.value = 'parked';
    root.querySelector('form.add-value')?.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(lastDraft()).toMatchObject({ type: { values: ['open', 'closed', 'parked'] } });
  });

  it('gives the key field its sequence and no Remove, and a list what it holds', () => {
    root.append(
      fieldInspector(RISK, field('number'), undefined, undefined, TYPES, CELLS, fieldAct),
    );
    expect(input('Sequence').value).toBe('R-000');
    expect([...root.querySelectorAll('button')].map((b) => b.textContent)).not.toContain(
      'Remove field',
    );
    root.replaceChildren(
      fieldInspector(RISK, field('owner'), undefined, undefined, TYPES, CELLS, fieldAct),
    );
    expect(select('A list of').value).toBe('reference:owner');
    byText('Remove field').click();
    expect(lastDraft()).toBeNull();
  });

  it('shows where the field is used', () => {
    root.append(fieldInspector(RISK, STATUS, undefined, undefined, TYPES, CELLS, fieldAct));
    expect(root.textContent).toContain('3 of 3 records have a value.');
    byText('register.stanza.md (grid)').click();
    expect(fieldSpies.open).toHaveBeenCalledWith({
      path: 'register.stanza.md',
      nodeId: 'v1abcdefgh',
    });
  });
});

describe('a change not kept yet', () => {
  const draft = { ...draftOf(STATUS), type: { kind: 'choice', values: ['open'] } } as const;
  const EFFECT: FieldEffectView = {
    sets: [
      {
        set: 'risks',
        breaks: [
          {
            place: 2,
            key: 'R-2',
            source: { path: 'data/risks.yaml', line: 4 },
            problems: ['Status "closed" is not one of open.'],
          },
        ],
        fits: 1,
      },
    ],
    views: [
      {
        document: 'register.stanza.md',
        nodeId: 'v1abcdefgh',
        data: 'risks',
        problems: ['The filter names "closed", which status does not have.'],
        rows: { before: 3, after: 2 },
      },
    ],
  };

  it('waits for what it does before it can be kept', () => {
    root.append(fieldInspector(RISK, STATUS, draft, undefined, TYPES, CELLS, fieldAct));
    expect(root.textContent).toContain('Working out what it does…');
    expect(byText('Keep the change').disabled).toBe(true);
    byText('Cancel').click();
    expect(fieldSpies.cancel).toHaveBeenCalled();
  });

  it('shows the records that would no longer fit, those that would, and the views', () => {
    root.append(fieldInspector(RISK, STATUS, draft, EFFECT, TYPES, CELLS, fieldAct));
    expect([...root.querySelectorAll('.effect > li')].map((li) => li.textContent)).toEqual([
      '1 record of risks would no longer fitR-2: Status "closed" is not one of open.',
      '1 record of risks would come to fit',
      'The view of risks in register.stanza.md3 rows, then 2; The filter names "closed", which status does not have.',
    ]);
    byText('R-2').click();
    expect(fieldSpies.open).toHaveBeenCalledWith({ path: 'data/risks.yaml', line: 4 });
    byText('Keep the change').click();
    expect(fieldSpies.keep).toHaveBeenCalled();
  });

  it('cannot keep a change that stanza.yaml refuses, and says when nothing changes', () => {
    root.append(
      fieldInspector(
        RISK,
        STATUS,
        null,
        { sets: [], views: [], refused: 'No.' },
        TYPES,
        CELLS,
        fieldAct,
      ),
    );
    expect(root.textContent).toContain('The field status is removed when the change is kept.');
    expect(root.querySelector('p.error')?.textContent).toBe('No.');
    expect(root.textContent).toContain('No record or view changes.');
    expect(byText('Keep the change').disabled).toBe(true);
  });

  it('knows a draft that says the same as the field', () => {
    expect(sameDraft(STATUS, draftOf(STATUS))).toBe(true);
    expect(sameDraft(STATUS, draft)).toBe(false);
    expect(sameDraft(STATUS, null)).toBe(false);
  });
});
