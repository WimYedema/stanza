// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataModel, DataSetView } from '../../shared/data-protocol.js';
import type { Arrangement } from './arrangement.js';
import {
  FIRST_ROWS,
  newSetForm,
  recordInspector,
  recordTable,
  setInspector,
  setList,
  visibleSets,
  type SetsActions,
} from './sets-view.js';
import { EMPTY_PROJECT } from './project-view.testing.js';

const RISKS: DataSetView = {
  name: 'risks',
  group: 'files',
  catalogued: true,
  source: 'data/risks.yaml',
  type: 'risk',
  typeFrom: 'catalogue',
  key: 'number',
  access: 'owned',
  fields: [
    { name: 'number', label: 'No.', type: { kind: 'text' } },
    {
      name: 'status',
      label: 'Status',
      type: { kind: 'choice', values: ['open', 'closed'] },
    },
  ],
  records: [
    {
      place: 1,
      key: 'R-1',
      values: { number: 'R-1', status: 'open' },
      source: { path: 'data/risks.yaml', line: 1 },
      problems: 0,
    },
    {
      place: 2,
      key: 'R-2',
      values: { number: 'R-2' },
      source: { path: 'data/risks.yaml', line: 4 },
      problems: 1,
    },
  ],
  problems: [
    {
      severity: 'error',
      code: 'value-not-allowed',
      message: 'Record 2 of "risks": Status "wilted" is not one of open, closed.',
      state: 'shown',
      place: 2,
      source: { path: 'data/risks.yaml', line: 4 },
      notAllowed: { field: 'status', value: 'wilted' },
    },
    {
      severity: 'warning',
      code: 'unknown-field',
      message: 'Accepted one.',
      state: 'accepted',
      place: 1,
      source: { path: 'data/risks.yaml', line: 1 },
    },
  ],
  views: [{ document: 'register.k.md', nodeId: 'v1abcdefgh', layout: 'grid' }],
  referredBy: [{ set: 'actions', field: 'risk', records: 3 }],
};

const ACTIONS: DataSetView = {
  name: 'actions',
  group: 'tables',
  catalogued: true,
  source: 'register.k.md#t1abcdefgh',
  type: 'action',
  typeFrom: 'annotation',
  fields: RISKS.fields,
  problems: [],
  records: [],
  views: [],
  referredBy: [],
};

const MODEL: DataModel = {
  sets: [RISKS, ACTIONS],
  recordTypes: [
    {
      name: 'risk',
      label: 'Risk',
      fields: [],
      records: 2,
      sets: ['risks'],
      referredBy: [],
      forms: [],
      views: [],
      documentTypes: [],
    },
  ],
  documentTypes: [],
  documentTypeNames: ['adr'],
  cellStyles: [],
  project: EMPTY_PROJECT,
  problemCount: { shown: 1, accepted: 1 },
};

let root: HTMLElement;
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

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  for (const spy of Object.values(spies)) spy.mockClear();
});
afterEach(() => {
  document.body.replaceChildren();
});

const buttons = (within: HTMLElement): HTMLButtonElement[] => [
  ...within.querySelectorAll('button'),
];
const byText = (within: HTMLElement, text: string): HTMLButtonElement => {
  const found = buttons(within).find((button) => button.textContent === text);
  if (found === undefined) throw new Error(`No button "${text}".`);
  return found;
};

describe('visibleSets', () => {
  it('finds by the names of sets, types and fields, and leaves only sets with problems', () => {
    expect(visibleSets(MODEL, '', false).map((set) => set.name)).toEqual(['risks', 'actions']);
    expect(visibleSets(MODEL, 'ACTION', false).map((set) => set.name)).toEqual(['actions']);
    expect(visibleSets(MODEL, 'status', false).map((set) => set.name)).toEqual([
      'risks',
      'actions',
    ]);
    expect(visibleSets(MODEL, '', true).map((set) => set.name)).toEqual(['risks']);
  });
});

describe('setList', () => {
  it('groups the sets by where they are, with their problems, and selects one', () => {
    root.append(setList(MODEL.sets, 'risks', act));
    expect([...root.querySelectorAll('h2')].map((h) => h.textContent)).toEqual([
      'In documents',
      'Data files',
    ]);
    const risks = root.querySelector<HTMLElement>('[data-set="risks"]');
    expect(risks?.getAttribute('aria-selected')).toBe('true');
    expect(risks?.querySelector('.badge')?.textContent).toBe('1 problem');
    expect(risks?.querySelector('.about')?.textContent).toBe(
      'data/risks.yaml · risk · 2 records · owned',
    );
    root.querySelector<HTMLElement>('[data-set="actions"]')?.click();
    expect(spies.selectSet).toHaveBeenCalledWith('actions');
    byText(root, '+ New data set').click();
    expect(spies.newSet).toHaveBeenCalled();
  });
});

describe('moving records (ADR 0185)', () => {
  const record = (place: number, room: string, path = 'backlog.k.md') => ({
    place,
    key: `B-${String(place)}`,
    values: {},
    source: { path },
    room,
    problems: 0,
  });
  const BACKLOG: DataSetView = {
    ...ACTIONS,
    name: 'backlog',
    group: 'documents',
    groupLabel: 'Theme',
    records: [record(1, 'now'), record(2, 'now'), record(3, 'later'), record(4, 'x', 'b.md')],
  };
  const rows = (set: DataSetView): HTMLElement[] => {
    root.replaceChildren(recordTable(set, 1, false, act));
    return [...root.querySelectorAll<HTMLElement>('tbody tr')];
  };
  const press = (row: HTMLElement | undefined, key: string): void => {
    row?.dispatchEvent(new KeyboardEvent('keydown', { key, altKey: true, bubbles: true }));
  };

  it('has a handle only where the order can be changed', () => {
    rows(RISKS);
    expect(root.querySelector('.record-grip')).toBeNull();
    rows(BACKLOG);
    expect(root.querySelectorAll('.record-grip')).toHaveLength(4);
    expect(root.querySelector('tbody td')?.textContent).toBe('1');
  });

  it('moves a record with Alt+Up and Alt+Down within its group', () => {
    const [first, second] = rows(BACKLOG);
    press(second, 'ArrowUp');
    expect(spies.moveRecord).toHaveBeenLastCalledWith('backlog', 2, 1);
    press(first, 'ArrowDown');
    // After the last of the group is its end.
    expect(spies.moveRecord).toHaveBeenLastCalledWith('backlog', 1, undefined);
  });

  it('says why a record stays', () => {
    const [first, second, third, fourth] = rows(BACKLOG);
    press(second, 'ArrowDown');
    expect(spies.stays).toHaveBeenLastCalledWith(
      'Change its Theme to move it to another group.',
      true,
    );
    press(third, 'ArrowDown');
    expect(spies.stays).toHaveBeenLastCalledWith('A record stays in its own document.', true);
    press(first, 'ArrowUp');
    expect(spies.stays).toHaveBeenLastCalledWith('First record', false);
    press(fourth, 'ArrowDown');
    expect(spies.stays).toHaveBeenLastCalledWith('Last record', false);
    expect(spies.moveRecord).not.toHaveBeenCalled();
  });

  it('moves a record to where it is dropped', () => {
    const all = rows({ ...BACKLOG, records: [1, 2, 3].map((place) => record(place, 'now')) });
    all.forEach((row, index) => {
      row.getBoundingClientRect = () => new DOMRect(0, index * 20, 100, 20);
    });
    const drag = (target: Element | null | undefined, type: string, clientY = 0): void => {
      target?.dispatchEvent(new MouseEvent(type, { clientY, bubbles: true, cancelable: true }));
    };
    drag(all[0]?.querySelector('.record-grip'), 'dragstart');
    drag(all[1], 'dragover', 35);
    expect(all[1]?.className).toBe('land-after');
    drag(all[1], 'drop', 35);
    expect(all[1]?.className).toBe('');
    expect(spies.moveRecord).toHaveBeenLastCalledWith('backlog', 1, 3);
    drag(all[2]?.querySelector('.record-grip'), 'dragstart');
    drag(all[0], 'drop', 2);
    expect(spies.moveRecord).toHaveBeenLastCalledWith('backlog', 3, 1);
  });
});

describe('sorting and filtering by hand (B-465)', () => {
  const by = (sort: Arrangement['sort'], filters: Arrangement['filters'] = new Map()) => ({
    sort,
    filters,
  });
  const show = (set: DataSetView, arrangement?: Arrangement): string[] => {
    root.replaceChildren(recordTable(set, undefined, false, act, arrangement));
    return [...root.querySelectorAll('tbody tr td:first-child')].map((cell) => cell.textContent);
  };
  const control = (name: string): HTMLButtonElement => {
    const found = root.querySelector<HTMLButtonElement>(`[data-control="${name}"]`);
    if (found === null) throw new Error(`No control "${name}".`);
    return found;
  };

  it('sorts from a heading, and adds a field with Shift', () => {
    show(RISKS);
    expect(root.querySelector('.arranged')).toBeNull();
    control('sort:status').click();
    expect(spies.sortBy).toHaveBeenLastCalledWith('risks', 'status', false);
    control('sort:number').dispatchEvent(new MouseEvent('click', { shiftKey: true }));
    expect(spies.sortBy).toHaveBeenLastCalledWith('risks', 'number', true);
  });

  it('shows the order, says it, and clears it', () => {
    const sort = [
      { field: 'status', descending: false },
      { field: 'number', descending: true },
    ];
    expect(show(RISKS, by(sort))).toEqual(['1', '2']);
    expect(show(RISKS, by(sort.slice(1)))).toEqual(['2', '1']);
    expect(root.querySelector('th[aria-sort="descending"]')?.textContent).toBe('No.↓▾');
    show(RISKS, by(sort));
    expect(root.querySelectorAll('th[aria-sort]')).toHaveLength(1);
    expect(control('sort:number').getAttribute('aria-label')).toBe('No., sorted descending 2');
    expect(root.querySelector('.arranged span')?.textContent).toBe(
      '2 records, sorted by Status, then No. (descending).',
    );
    control('clear-sorting').click();
    expect(spies.clearSorting).toHaveBeenCalledWith('risks');
  });

  it('leaves the records that pass every filter, and keeps the headings when none does', () => {
    expect(show(RISKS, by([], new Map([['status', { values: ['open'] }]])))).toEqual(['1']);
    expect(root.querySelector('.arranged span')?.textContent).toBe('1 of 2 records.');
    expect(control('filter:status').title).toBe('Filter Status: open');
    control('filter:status').click();
    expect(spies.openFilter).toHaveBeenCalledWith('risks', 'status', control('filter:status'));
    expect(show(RISKS, by([], new Map([['status', { values: [''] }]])))).toEqual(['2']);
    const none = new Map<string, { values: string[] } | { contains: string }>([
      ['status', { values: ['open'] }],
      ['number', { contains: 'r-2' }],
    ]);
    expect(show(RISKS, by([], none))).toEqual([]);
    expect(root.textContent).toContain('No record passes the filters.');
    control('clear-filters').click();
    expect(spies.clearFilters).toHaveBeenCalledWith('risks');
  });

  it('has no handles while the order is not that of the file, and says why (ADR 0185)', () => {
    const set = { ...RISKS, records: RISKS.records.map((each) => ({ ...each, room: 'x' })) };
    show(set, by([{ field: 'status', descending: false }]));
    expect(root.querySelector('.record-grip')).toBeNull();
    expect(root.querySelector('.arranged')?.textContent).toContain(
      'Clear the sorting to move records.',
    );
    const up = new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true });
    root.querySelectorAll('tbody tr')[1]?.dispatchEvent(up);
    expect(spies.stays).toHaveBeenCalledWith('Clear the sorting to move records.', true);
    expect(spies.moveRecord).not.toHaveBeenCalled();
  });

  it('counts the first rows after the filter', () => {
    const records = Array.from({ length: 2 * FIRST_ROWS + 5 }, (_, index) => ({
      place: index + 1,
      values: { status: index % 2 === 0 ? 'open' : 'closed' },
      problems: 0,
    }));
    const filters = new Map([['status', { values: ['open'] }]]);
    expect(show({ ...RISKS, records }, by([], filters))).toHaveLength(FIRST_ROWS);
    byText(root, `Show all ${String(FIRST_ROWS + 3)} records`);
  });
});

describe('recordTable', () => {
  it('shows the records read only, marks those with problems, and selects a row', () => {
    root.append(recordTable(RISKS, 2, false, act));
    const rows = [...root.querySelectorAll('tbody tr')];
    expect(rows.map((row) => row.textContent)).toEqual(['1R-1open', '2R-2']);
    expect(rows[1]?.classList.contains('has-problems')).toBe(true);
    expect(rows[1]?.getAttribute('aria-selected')).toBe('true');
    (rows[0] as HTMLElement).click();
    expect(spies.selectRow).toHaveBeenCalledWith('risks', 1);
    expect(root.querySelector('input, select, textarea')).toBeNull();
  });

  it('opens a record from its key, by a double click, and by Enter on the selected row (B-365)', () => {
    root.append(recordTable(RISKS, 2, false, act));
    const rows = [...root.querySelectorAll<HTMLElement>('tbody tr')];
    const key = rows[0]?.querySelector<HTMLButtonElement>('button.link');
    expect(key?.textContent).toBe('R-1');
    key?.click();
    expect(spies.open).toHaveBeenLastCalledWith(RISKS.records[0]?.source);
    expect(spies.selectRow).not.toHaveBeenCalled();
    rows[0]?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(spies.open).toHaveBeenCalledTimes(2);
    rows[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(spies.selectRow).toHaveBeenCalledWith('risks', 1);
    rows[1]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(spies.open).toHaveBeenLastCalledWith(RISKS.records[1]?.source);
  });

  it('shows the first rows of a long set and a link to all', () => {
    const records = Array.from({ length: FIRST_ROWS + 5 }, (_, index) => ({
      place: index + 1,
      values: {},
      problems: 0,
    }));
    root.append(recordTable({ ...RISKS, records }, undefined, false, act));
    expect(root.querySelectorAll('tbody tr')).toHaveLength(FIRST_ROWS);
    byText(root, `Show all ${String(FIRST_ROWS + 5)} records`).click();
    expect(spies.showAll).toHaveBeenCalledWith('risks');
  });
});

describe('setInspector', () => {
  it('shows the set, its type as a link, its problems with their ways out, views and referrals', () => {
    root.append(setInspector(RISKS, act));
    expect(root.querySelector('.breadcrumb')?.textContent).toBe('Data sets › risks');
    const terms = [...root.querySelectorAll('dt')].map((dt) => dt.textContent);
    expect(terms).toEqual([
      'Name',
      'Source',
      'Record type',
      'Type named in',
      'Key',
      'Records',
      'File',
    ]);
    byText(root, 'risk').click();
    expect(spies.openRecordType).toHaveBeenCalledWith('risk');
    byText(root, 'Open row').click();
    expect(spies.open).toHaveBeenCalledWith({ path: 'data/risks.yaml', line: 4 });
    byText(root, 'Allow "wilted"').click();
    expect(spies.addChoiceValue).toHaveBeenCalledWith('risk', 'status', 'wilted');
    expect(root.querySelector('.problem.accepted .code')?.textContent).toBe(
      'unknown-field (accepted)',
    );
    expect(root.querySelector('.shown-in')?.textContent).toBe('register.k.md: the view (grid)');
    byText(root, 'the view (grid)').click();
    expect(spies.open).toHaveBeenLastCalledWith({
      path: 'register.k.md',
      nodeId: 'v1abcdefgh',
    });
    byText(root, 'actions').click();
    expect(spies.selectSet).toHaveBeenCalledWith('actions');
  });
});

describe('Shown in (B-366)', () => {
  it('lists the views by document, each named by its caption or section', () => {
    const views = [
      { document: 'index.k.md', nodeId: 'v1abcdefgh', name: 'Proposed', layout: 'table' },
      { document: 'index.k.md', nodeId: 'v2abcdefgh', name: 'Format', layout: 'table' },
      { document: 'other.k.md', layout: 'grid' },
    ];
    root.append(setInspector({ ...RISKS, views }, act));
    expect([...root.querySelectorAll('.shown-in li')].map((li) => li.textContent)).toEqual([
      'index.k.md: Proposed (table), Format (table)',
      'other.k.md: the view (grid)',
    ]);
    byText(root, 'Format (table)').click();
    expect(spies.open).toHaveBeenLastCalledWith({ path: 'index.k.md', nodeId: 'v2abcdefgh' });
  });
});

describe('recordInspector', () => {
  it('shows the record with its breadcrumb, where it is written and its problems', () => {
    const record = RISKS.records[1];
    if (record === undefined) throw new Error('No record.');
    root.append(recordInspector(RISKS, record, act));
    expect(root.querySelector('.breadcrumb')?.textContent).toBe('Data sets › risks › R-2');
    expect([...root.querySelectorAll('dd')].map((dd) => dd.textContent)).toEqual(['R-2', '—']);
    byText(root, 'data/risks.yaml, line 4').click();
    expect(spies.open).toHaveBeenCalledWith({ path: 'data/risks.yaml', line: 4 });
    expect(root.querySelectorAll('.problem')).toHaveLength(1);
    byText(root, 'risks').click();
    expect(spies.selectSet).toHaveBeenCalledWith('risks');
  });
});

describe('newSetForm', () => {
  it('adds a set with a source and a type, or the documents of a type', () => {
    root.append(newSetForm(MODEL, act));
    const inputs = [...root.querySelectorAll('input')];
    const [kind, type, documents] = [...root.querySelectorAll('select')];
    const form = root.querySelector('form');
    if (inputs[0] === undefined || inputs[1] === undefined || form === null)
      throw new Error('No form.');
    inputs[0].value = 'more';
    inputs[1].value = 'data/more.csv';
    if (type !== undefined) type.value = 'risk';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(spies.addSet).toHaveBeenCalledWith({
      name: 'more',
      source: 'data/more.csv',
      type: 'risk',
    });
    if (kind === undefined || documents === undefined) throw new Error('No selects.');
    kind.value = 'documents';
    kind.dispatchEvent(new Event('change'));
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(spies.addSet).toHaveBeenLastCalledWith({ name: 'more', documents: 'adr' });
    byText(root, 'Cancel').click();
    expect(spies.cancelNewSet).toHaveBeenCalled();
  });
});
