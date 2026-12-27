import { expect, it, vi } from 'vitest';
import type { PathLevel } from '@stanza/editor';
import type { DataSetView } from '../../shared/protocol.js';
import type { ViewButton } from './toolbar.js';
import { viewAction, type ViewButtonsHost } from './view-buttons.js';

const set = (fields: readonly object[]): DataSetView =>
  ({
    name: 'top-risks',
    catalogued: true,
    type: { name: 'risk', label: 'Risk', fields },
    records: [],
  }) as unknown as DataSetView;
const CHOICE = { name: 'level', label: 'Level', type: { kind: 'choice', values: ['low'] } };
const TEXT = { name: 'title', label: 'Title', type: { kind: 'text' } };

const show = vi.fn<(selector: string) => void>();
const openData = vi.fn<(name: string) => void>();
const toggle = vi.fn<() => void>();
const act = (
  button: ViewButton,
  { yaml = 'data: top-risks', fields = [CHOICE, TEXT] as readonly object[], unlocked = false } = {},
): ReturnType<typeof viewAction> => {
  const host: ViewButtonsHost = {
    level: { kind: 'view', label: 'Table', id: 'vw00000001', view: { text: yaml } } as PathLevel,
    sets: new Map([['top-risks', set(fields)]]),
    lock: () => ({ unlocked, title: 'Change the risks', off: false, toggle }),
    show,
    openData,
  };
  return viewAction(button, host);
};

it('locks and unlocks, and names what a click does', () => {
  expect(act('lock')).toMatchObject({ label: 'Unlock', title: 'Change the risks', off: false });
  expect(act('lock', { unlocked: true })?.label).toBe('Lock');
  act('lock')?.run();
  expect(toggle).toHaveBeenCalledOnce();
});

it('goes to the places of the columns, the filter and the sort, and to the data', () => {
  for (const button of ['columns', 'filter', 'sort'] as const) act(button)?.run();
  expect(show.mock.calls.flat()).toEqual([
    '.inspector-view-fields input',
    '.inspector-view-filter input',
    '.inspector-view-sort :is(select, button)',
  ]);
  expect(act('data')?.title).toBe('Open top risks in the data editor');
  act('data')?.run();
  expect(openData).toHaveBeenCalledWith('top-risks');
});

it('says why a button cannot be used', () => {
  expect(act('filter', { fields: [TEXT] })).toMatchObject({ off: true });
  expect(act('filter', { fields: [TEXT] })?.title).toMatch(/^No column has a list of values/);
  expect(act('sort', { yaml: 'data: gone' })?.title).toBe('The project has no list gone');
  expect(act('columns', { yaml: 'data: [' })?.title).toMatch(/cannot be read/);
});
