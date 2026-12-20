// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { plainCell, type NodeId, type RecordType, type Table, type TableCell } from '@stanza/core';
import type { ColumnMenuRequest } from '@stanza/editor';
import { planTableData, type TableDataPlan } from '@stanza/format';
import { columnTypeItems, createColumnMenu, menuPosition } from './column-menu.js';
import { tableSetUpSection } from './data-sections.js';

/** The column menu and Set column types (ADR 0145). */

const cell = (text: string): TableCell =>
  plainCell(text === '' ? [] : [{ type: 'text', text, marks: [] }]);
const TABLE: Table = {
  type: 'table',
  id: 'tb00000001' as NodeId,
  header: [cell('ID'), cell('Status')],
  rows: [
    [cell('R-1'), cell('open')],
    [cell('R-2'), cell('closed')],
    [cell('R-3'), cell('open')],
  ],
};
const PERSON: RecordType = { name: 'person', label: 'Person', fields: [] };

afterEach(() => {
  document.body.replaceChildren();
});

describe('columnTypeItems', () => {
  it('offers the types in the words of the editor, a choice of the values, and links', () => {
    expect(
      columnTypeItems(['open', 'closed', 'open', ''], [PERSON]).map((item) => item.label),
    ).toEqual([
      'Text',
      'Number',
      'Date',
      'Month',
      'Checkbox',
      'Choice: open, closed',
      'Multiple values',
      'Link to Person',
    ]);
    // A column with no values has no choice to offer.
    expect(columnTypeItems(['', ''], []).some((item) => item.label.startsWith('Choice'))).toBe(
      false,
    );
  });
});

describe('menuPosition', () => {
  const view = { width: 800, height: 600 };
  const menu = { width: 320, height: 200 };
  it('opens under the button when there is room', () => {
    expect(menuPosition({ left: 100, top: 100, bottom: 120 }, menu, view)).toEqual({
      left: 100,
      top: 122,
    });
  });
  it('opens upward near the bottom of the window (B-452)', () => {
    expect(menuPosition({ left: 100, top: 520, bottom: 540 }, menu, view)).toEqual({
      left: 100,
      top: 318,
    });
  });
  it('stays inside the window from side to side, and at the top', () => {
    expect(menuPosition({ left: 700, top: 100, bottom: 120 }, menu, view).left).toBe(476);
    // Too tall for either side: it starts at the top of the window.
    expect(
      menuPosition({ left: 0, top: 300, bottom: 320 }, { width: 320, height: 700 }, view),
    ).toEqual({ left: 4, top: 4 });
  });
});

describe('the column menu', () => {
  function opened(table: Table = TABLE, shown = false, ownKeys = true) {
    const root = document.createElement('div');
    document.body.append(root);
    const anchor = document.createElement('button');
    document.body.append(anchor);
    const choose = vi.fn();
    const setUp = vi.fn();
    const showKeys = vi.fn();
    const align = vi.fn();
    const menu = createColumnMenu(root, {
      table: () => table,
      recordTypes: () => [PERSON],
      choose,
      setUp,
      back: () => undefined,
      keysShown: () => shown,
      showKeys,
      align,
    });
    const request: ColumnMenuRequest = {
      table: 'tb00000001',
      column: 1,
      header: 'Status',
      anchor,
      ownKeys,
      typed: table.recordType !== undefined,
    };
    menu.open(request);
    const item = (label: string): HTMLButtonElement | undefined =>
      [...root.querySelectorAll('button')].find((button) => button.textContent === label);
    return { root, choose, setUp, showKeys, align, request, item };
  }

  it('offers the alignment and Show keys on a table of data (ADR 0145, ADR 0154)', () => {
    const typed: Table = { ...TABLE, recordType: 'risk' };
    const off = opened(typed);
    expect([...off.root.querySelectorAll('button')].map((each) => each.textContent)).toEqual([
      'Align left',
      'Align center',
      'Align right',
      'Align as the style does ✓',
      'Show keys',
    ]);
    off.item('Show keys')?.click();
    expect(off.showKeys).toHaveBeenCalledWith(true);
    expect(off.choose).not.toHaveBeenCalled();
    document.body.replaceChildren();
    const on = opened(typed, true);
    on.item('Hide keys')?.click();
    expect(on.showKeys).toHaveBeenCalledWith(false);
    document.body.replaceChildren();
    // A table of data whose ID is a column the author writes has no Show keys.
    const keyed = opened(typed, false, false);
    expect(keyed.item('Show keys')).toBeUndefined();
  });

  it('aligns a column, and marks the alignment it has (ADR 0154)', () => {
    const aligned: Table = { ...TABLE, align: ['default', 'right'] };
    const { item, align, request } = opened(aligned);
    expect(item('Align right ✓')?.getAttribute('aria-checked')).toBe('true');
    item('Align center')?.click();
    expect(align).toHaveBeenCalledWith(request, 'center');
  });

  it('makes the table data with the type chosen for the column', () => {
    const { root, choose, request, item } = opened();
    expect(root.hidden).toBe(false);
    expect(root.querySelector('.hint')?.textContent).toContain('What "Status" holds.');
    item('Link to Person')?.click();
    expect(choose).toHaveBeenCalledWith(request, {
      column: 1,
      type: { kind: 'reference', to: 'person' },
    });
    expect(root.hidden).toBe(true);
  });

  it('makes a column required, or opens Set column types', () => {
    const first = opened();
    first.item('Required')?.click();
    expect(first.choose).toHaveBeenCalledWith(first.request, { column: 1, required: true });
    document.body.replaceChildren();
    const second = opened();
    second.item('Set column types…')?.click();
    expect(second.setUp).toHaveBeenCalledWith(second.request);
    expect(second.choose).not.toHaveBeenCalled();
  });
});

describe('Set column types', () => {
  it('shows the plan, lets each column be changed, and writes what was set', () => {
    const plan = planTableData(TABLE, { heading: 'Risks', taken: new Set() });
    if ('refused' in plan) throw new Error(plan.refused);
    const made: TableDataPlan[] = [];
    const root = document.createElement('div');
    root.append(...tableSetUpSection(TABLE, plan, [PERSON], (each) => made.push(each)));
    document.body.append(root);
    expect(root.textContent).toContain(
      'Writes the type risks and its 2 columns to types/risks.yaml',
    );
    expect(root.textContent).toContain('The column ID is the ID of each row.');
    const status = root.querySelector<HTMLSelectElement>('select[aria-label="Type of Status"]');
    const options = [...(status?.options ?? [])].map((option) => option.text);
    expect(options).toContain('Link to Person');
    if (status === null) throw new Error('No type of Status.');
    status.value = String(options.indexOf('Number'));
    status.dispatchEvent(new Event('change'));
    const required = root.querySelector<HTMLInputElement>('input[aria-label="Status is required"]');
    if (required === null) throw new Error('No required.');
    required.checked = true;
    required.dispatchEvent(new Event('change'));
    const key = root.querySelector<HTMLSelectElement>('select[aria-label="ID of each row"]');
    if (key === null) throw new Error('No ID.');
    key.value = '';
    key.dispatchEvent(new Event('change'));
    expect(root.textContent).toContain('an ID of Stanza’s own, in a new first column');
    [...root.querySelectorAll('button')]
      .find((button) => button.textContent === 'Set column types')
      ?.click();
    expect(made).toHaveLength(1);
    expect(made[0]?.key).toBeUndefined();
    expect(made[0]?.fields[1]).toEqual({
      name: 'status',
      label: 'Status',
      type: { kind: 'number' },
      required: true,
    });
  });

  it('offers a type of the project whose fields the headers name, in place of a new one', () => {
    const plan = planTableData(TABLE, { taken: new Set() });
    if ('refused' in plan) throw new Error(plan.refused);
    const use = vi.fn();
    const open = (join: readonly string[], mustOwn = false) => {
      document.body.replaceChildren();
      const root = document.createElement('div');
      root.append(
        ...tableSetUpSection(TABLE, plan, [PERSON], () => undefined, {
          type: PERSON,
          join,
          own: 'register',
          mustOwn,
          taken: new Set(['person', 'register-2']),
          use,
        }),
      );
      document.body.append(root);
      const buttonOf = (text: string): HTMLButtonElement | undefined =>
        [...root.querySelectorAll('button')].find((button) => button.textContent === text);
      const control = (label: string): HTMLInputElement | null =>
        root.querySelector<HTMLInputElement>(`[aria-label="${label}"]`);
      return { root, buttonOf, control };
    };
    // No other table of the type: no question, the rows are in the set named after it.
    const alone = open([]);
    expect(alone.control('Each row is a')?.value).toBe('person');
    expect(alone.root.textContent).toContain('nothing is written to stanza.yaml');
    expect(alone.buttonOf('Set column types')?.closest('[hidden]')).not.toBeNull();
    alone.buttonOf('Make each row a Person')?.click();
    expect(use).toHaveBeenLastCalledWith(undefined);
    // Other tables of the type: their set, or one of their own, which the table names.
    const joining = open(['person']);
    joining.buttonOf('Make each row a Person')?.click();
    expect(use).toHaveBeenLastCalledWith(undefined);
    const goes = joining.control('The rows go to');
    if (goes === null) throw new Error('No choice of set.');
    goes.value = '';
    goes.dispatchEvent(new Event('change'));
    expect(joining.root.textContent).toContain('set="register"');
    joining.buttonOf('Make each row a Person')?.click();
    expect(use).toHaveBeenLastCalledWith('register');
    const name = joining.control('Name of their set');
    if (name === null) throw new Error('No name of the set.');
    name.value = 'register-2';
    name.dispatchEvent(new Event('input'));
    expect(joining.buttonOf('Make each row a Person')?.disabled).toBe(true);
    // A set of the catalogue has the type's name: the rows get a set of their own.
    const owning = open([], true);
    owning.buttonOf('Make each row a Person')?.click();
    expect(use).toHaveBeenLastCalledWith('register');
    // A new type after all.
    const each = owning.control('Each row is a');
    if (each === null) throw new Error('No choice of type.');
    each.value = '';
    each.dispatchEvent(new Event('change'));
    expect(owning.buttonOf('Set column types')?.closest('[hidden]')).toBeNull();
    expect(owning.buttonOf('Make each row a Person')?.closest('[hidden]')).not.toBeNull();
  });

  it('refuses a name that is no name', () => {
    const plan = planTableData(TABLE, { taken: new Set() });
    if ('refused' in plan) throw new Error(plan.refused);
    const root = document.createElement('div');
    root.append(...tableSetUpSection(TABLE, plan, [], () => undefined));
    const name = root.querySelector<HTMLInputElement>('input[aria-label="Name of the type"]');
    if (name === null) throw new Error('No name.');
    name.value = 'Not A Name';
    name.dispatchEvent(new Event('input'));
    const go = [...root.querySelectorAll('button')].find(
      (button) => button.textContent === 'Set column types',
    );
    expect(go?.disabled).toBe(true);
  });
});
