// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { plainCell, type NodeId, type RecordType, type Table, type TableCell } from '@stanza/core';
import type { ColumnMenuRequest } from '@stanza/editor';
import { planTableData, type TableDataPlan } from '@stanza/format';
import { columnTypeItems, createColumnMenu } from './column-menu.js';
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

describe('the column menu', () => {
  function opened(table: Table = TABLE, shown = false) {
    const root = document.createElement('div');
    document.body.append(root);
    const anchor = document.createElement('button');
    document.body.append(anchor);
    const choose = vi.fn();
    const setUp = vi.fn();
    const showKeys = vi.fn();
    const menu = createColumnMenu(root, {
      table: () => table,
      recordTypes: () => [PERSON],
      choose,
      setUp,
      back: () => undefined,
      keysShown: () => shown,
      showKeys,
    });
    const request: ColumnMenuRequest = { table: 'tb00000001', column: 1, header: 'Status', anchor };
    menu.open(request);
    const item = (label: string): HTMLButtonElement | undefined =>
      [...root.querySelectorAll('button')].find((button) => button.textContent === label);
    return { root, choose, setUp, showKeys, request, item };
  }

  it('offers Show keys, and only that, on a table of data (ADR 0145)', () => {
    const typed: Table = { ...TABLE, recordType: 'risk' };
    const off = opened(typed);
    expect([...off.root.querySelectorAll('button')].map((each) => each.textContent)).toEqual([
      'Show keys',
    ]);
    off.item('Show keys')?.click();
    expect(off.showKeys).toHaveBeenCalledWith(true);
    expect(off.choose).not.toHaveBeenCalled();
    document.body.replaceChildren();
    const on = opened(typed, true);
    on.item('Hide keys')?.click();
    expect(on.showKeys).toHaveBeenCalledWith(false);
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
    expect(root.textContent).toContain('Writes the type risks and its 2 columns to stanza.yaml');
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
    const root = document.createElement('div');
    root.append(
      ...tableSetUpSection(TABLE, plan, [PERSON], () => undefined, {
        type: PERSON,
        set: 'person-2',
        use,
      }),
    );
    document.body.append(root);
    const each = root.querySelector<HTMLSelectElement>('select[aria-label="Each row is a"]');
    if (each === null) throw new Error('No choice of type.');
    expect(each.value).toBe('person');
    expect(root.textContent).toContain('Adds the set person-2 to stanza.yaml and saves it.');
    const buttonOf = (text: string): HTMLButtonElement | undefined =>
      [...root.querySelectorAll('button')].find((button) => button.textContent === text);
    expect(buttonOf('Set column types')?.closest('[hidden]')).not.toBeNull();
    buttonOf('Make each row a Person')?.click();
    expect(use).toHaveBeenCalledTimes(1);
    each.value = '';
    each.dispatchEvent(new Event('change'));
    expect(buttonOf('Set column types')?.closest('[hidden]')).toBeNull();
    expect(buttonOf('Make each row a Person')?.closest('[hidden]')).not.toBeNull();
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
