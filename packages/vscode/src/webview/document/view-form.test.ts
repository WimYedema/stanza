// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { DataSetView } from '../../shared/protocol.js';
import { viewForm } from './view-form.js';

const RISKS: DataSetView = {
  name: 'risks',
  catalogued: true,
  hasErrors: false,
  type: {
    name: 'risk',
    label: 'Risk',
    fields: [
      { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
      {
        name: 'status',
        label: 'Status',
        type: { kind: 'choice', values: ['open', 'mitigated'] },
        required: true,
      },
      { name: 'insured', label: 'Insured', type: { kind: 'yes-no' }, required: false },
      { name: 'cost', label: 'Cost', type: { kind: 'number' }, required: false },
      {
        name: 'document',
        label: 'Document',
        type: { kind: 'text' },
        required: false,
        builtIn: true,
      },
    ],
  },
  records: [
    { key: 'Flood', values: { title: 'Flood', status: 'open' } },
    { key: 'Fire', values: { title: 'Fire', status: 'mitigated' } },
  ],
};

const SETS = new Map([
  ['risks', RISKS],
  ['other', { ...RISKS, name: 'other' }],
]);

/** The form for a view, in the page, and the texts it writes. */
function form(text: string): { root: HTMLElement; written: string[] } {
  const written: string[] = [];
  const root = document.createElement('div');
  root.append(...viewForm(text, { sets: SETS, change: (next) => written.push(next) }));
  document.body.append(root);
  return { root, written };
}

afterEach(() => {
  document.body.replaceChildren();
});

const labelled = (root: HTMLElement, term: string): HTMLElement => {
  const found = [...root.querySelectorAll<HTMLElement>('.inspector-field')].find(
    (field) => field.querySelector('.term')?.textContent === term,
  );
  if (found === undefined) throw new Error(`No field "${term}".`);
  return found;
};

const box = (root: HTMLElement, text: string): HTMLInputElement => {
  const found = [...root.querySelectorAll('label')].find(
    (label) => label.textContent.trim() === text,
  );
  const input = found?.querySelector('input');
  if (input === null || input === undefined) throw new Error(`No box "${text}".`);
  return input;
};

const toggle = (input: HTMLInputElement): void => {
  input.checked = !input.checked;
  input.dispatchEvent(new Event('change'));
};

const choose = (select: HTMLSelectElement | null | undefined, value: string): void => {
  if (select === null || select === undefined) throw new Error('No select.');
  select.value = value;
  select.dispatchEvent(new Event('change'));
};

describe('a view in the inspector (ADR 0111)', () => {
  it('shows the fields of the record type, those of the view ticked and in order', () => {
    const { root } = form('data: risks\nfields: [status, title]');
    const fields = labelled(root, 'Columns');
    expect(
      [...fields.querySelectorAll('label')].map((label) => [
        label.textContent.trim(),
        label.querySelector('input')?.checked,
      ]),
    ).toEqual([
      ['Status', true],
      ['Title', true],
      ['Insured', false],
      ['Cost', false],
      ['Document (of the document)', false],
    ]);
  });

  it('writes the fields as they are ticked and moved', () => {
    const { root, written } = form('data: risks');
    toggle(box(root, 'Title'));
    toggle(box(root, 'Document (of the document)'));
    const up = [...root.querySelectorAll('button')].find((b) => b.title.includes('status'));
    up?.click();
    expect(written).toEqual([
      'data: risks\nfields: [status, insured, cost]',
      'data: risks\nfields: [title, status, insured, cost, document]',
      'data: risks\nfields: [status, title, insured, cost]',
    ]);
  });

  it('filters on the values of a choice or a yes-no field', () => {
    const { root, written } = form("data: risks\nfilter: { status: open, insured: 'yes' }");
    const filter = labelled(root, 'Filter: show the rows with');
    expect([...filter.querySelectorAll('legend')].map((legend) => legend.textContent)).toEqual([
      'Status',
      'Insured',
    ]);
    expect(box(filter, 'open').checked).toBe(true);
    expect(box(filter, 'yes').checked).toBe(true);
    toggle(box(filter, 'mitigated'));
    toggle(box(filter, 'open'));
    expect(written).toEqual([
      "data: risks\nfilter: { insured: 'yes', status: [open, mitigated] }",
      "data: risks\nfilter: { insured: 'yes' }",
    ]);
  });

  it('sorts by fields, each either way round', () => {
    const { root, written } = form('data: risks\nsort: [-status]');
    const sort = labelled(root, 'Sort');
    expect(sort.querySelectorAll('select')[1]?.value).toBe('down');
    choose(sort.querySelectorAll('select')[1], 'up');
    [...sort.querySelectorAll('button')].find((b) => b.textContent === 'Add sort')?.click();
    [...sort.querySelectorAll('button')].find((b) => b.textContent === 'Remove')?.click();
    expect(written).toEqual([
      'data: risks\nsort: [status]',
      'data: risks\nsort: [-status, title]',
      'data: risks',
    ]);
  });

  it('starts again with another set, and chooses the record of a key-value view', () => {
    const { root, written } = form('data: risks\nlayout: key-value\nfilter: { status: open }');
    choose(labelled(root, 'Row with ID').querySelector('select'), 'Fire');
    choose(labelled(root, 'Layout').querySelector('select'), 'grid');
    choose(labelled(root, 'Table of').querySelector('select'), 'other');
    expect(written).toEqual([
      "data: risks\nlayout: key-value\nfilter: { status: open }\nkey: 'Fire'",
      'data: risks\nfilter: { status: open }',
      'data: other\nlayout: key-value',
    ]);
  });

  it('names a set that is not in the catalogue, and a YAML text it cannot read', () => {
    const { root } = form('data: nothing');
    expect(labelled(root, 'Table of').querySelector('select')?.value).toBe('nothing');
    expect(root.textContent).toContain('Choose what the table shows');
    expect(form('data: [risks').root.textContent).toContain('cannot be read');
  });

  it('groups the rows by a field, and says when merged cells suit (ADR 0184)', () => {
    const plain = form('data: risks\nwritten: false');
    const by = labelled(plain.root, 'Group by').querySelector('select');
    expect([...(by?.options ?? [])].map((each) => each.text)).toEqual([
      'No groups',
      'Title',
      'Status',
      'Insured',
      'Cost',
      'Document',
    ]);
    choose(by, 'status');
    expect(plain.written).toEqual(['data: risks\ngroup: status\nwritten: false']);

    const { root, written } = form('data: risks\ngroup: status');
    expect(root.textContent).not.toContain('Merged cells suit short groups');
    choose(labelled(root, 'Show groups as').querySelector('select'), 'cells');
    choose(labelled(root, 'Group by').querySelectorAll('select')[1], 'down');
    choose(labelled(root, 'Group by').querySelector('select'), '');
    choose(labelled(root, 'Layout').querySelector('select'), 'key-value');
    expect(written).toEqual([
      'data: risks\ngroup: { by: status, as: cells }',
      'data: risks\ngroup: { by: -status, as: cells }',
      'data: risks',
      'data: risks\nlayout: key-value',
    ]);
    const cells = form('data: risks\ngroup: { by: status, as: cells }');
    expect(cells.root.textContent).toContain('Merged cells suit short groups');
  });
});
