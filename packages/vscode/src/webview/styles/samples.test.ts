// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseStylesheet } from '@stanza/format';
import type { StylesWebviewMessage } from '../../shared/styles-protocol.js';
import { createAddForm } from './add.js';
import { createSamples, type Samples } from './samples.js';
import type { Sample, SampleGroup } from './style-groups.js';

const SOURCE = `keimeno-format: 1
paragraph-styles:
  body: {}
  heading-1: { based-on: body }
  heading-2: { based-on: body }
  heading-3: { based-on: body }
  heading-4: { based-on: body }
  heading-5: { based-on: body }
  heading-6: { based-on: body }
  code: { based-on: body }
  list-bulleted: { based-on: body }
  list-numbered: { based-on: body }
  toc-1: { based-on: body }
  note: { based-on: body, label: 'Note' }
  table-text: { based-on: body }
character-styles:
  status: { bold: true }
table-styles:
  table: {}
  table-grid: { based-on: table, cell-style: table-text }
`;
const stylesheet = parseStylesheet(SOURCE).stylesheet;

let root: HTMLElement;
let samples: Samples;
const send = vi.fn<(message: StylesWebviewMessage) => void>();
const select = vi.fn<(sample: Sample | undefined) => void>();
const keepCollapsed = vi.fn<(groups: readonly SampleGroup[]) => void>();
const addForm = createAddForm({ send, added: () => undefined });

function make(collapsed: readonly SampleGroup[] = []): void {
  root.replaceChildren();
  samples = createSamples({ root, send, addForm, select, collapsed, keepCollapsed });
  samples.show(stylesheet);
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  root = document.createElement('div');
  document.body.append(root);
  send.mockClear();
  select.mockClear();
  keepCollapsed.mockClear();
  addForm.close();
  make();
});
afterEach(() => {
  document.body.replaceChildren();
});

const sample = (key: string): HTMLElement => {
  const found = root.querySelector<HTMLElement>(`[data-key="${key}"]`);
  if (found === null) throw new Error(`No sample ${key}.`);
  return found;
};
const groups = (): string[] =>
  [...root.querySelectorAll<HTMLElement>('.sample-group')].map(
    (group) =>
      `${group.dataset['group'] ?? ''} ${group.querySelector('.count')?.textContent ?? ''}`,
  );
const toggle = (group: string): HTMLButtonElement => {
  const found = root.querySelector<HTMLButtonElement>(`[data-group="${group}"] .group-toggle`);
  if (found === null) throw new Error(`No group ${group}.`);
  return found;
};

describe('the samples of the Styles view (ADR 0107)', () => {
  it('shows every style once, in groups with their counts', () => {
    expect(groups()).toEqual([
      'headings 7',
      'text 4',
      'lists 2',
      'figures 2',
      'contents 2',
      'tables 2',
      'breaks 1',
      'notes 5',
      'cells 0',
      'characters 1',
    ]);
  });

  it('labels each sample with its label, name and base, and marks a built-in style', () => {
    expect(sample('paragraph-style:note').querySelector('.sample-name')?.textContent).toBe(
      'Note notebased on body',
    );
    expect(sample('paragraph-style:caption').querySelector('.about')?.textContent).toBe(
      'built in · based on body',
    );
    expect(sample('paragraph-style:note').getAttribute('aria-label')).toBe(
      'Note, note, based on body',
    );
  });

  it('draws each sample with the classes of its style, on its label until there is real text', () => {
    expect(sample('paragraph-style:note').querySelector('p.stanza-p-note')?.textContent).toBe(
      'Note',
    );
    expect(
      sample('paragraph-style:list-numbered').querySelector(
        'ol.stanza-list > li.stanza-li-list-numbered',
      ),
    ).not.toBeNull();
    expect(sample('paragraph-style:code').querySelector('pre.stanza-p-code')).not.toBeNull();
    expect(
      sample('character-style:status').querySelector('span.stanza-c-status')?.textContent,
    ).toBe('status');
    const table = sample('table-style:table-grid').querySelector('table.stanza-t-table-grid');
    expect(table?.querySelectorAll('tr')).toHaveLength(7);
    expect(table?.querySelector('th > p.stanza-p-table-text')?.textContent).toBe('Pump');
    expect(sample('paragraph-style:note').querySelector('.sample-body')?.classList).toContain(
      'stanza-document',
    );
  });

  it('shows real content when the host sends it, and a contents entry as its heading', () => {
    samples.setTexts({
      paragraphStyles: {
        note: 'Note: the reserve pump is tested.',
        'heading-1': 'Harbour pump station',
      },
      characterStyles: { status: { before: 'Pump B is ', run: 'IN SERVICE', after: ' again.' } },
    });
    expect(sample('paragraph-style:note').querySelector('p')?.textContent).toBe(
      'Note: the reserve pump is tested.',
    );
    expect(sample('paragraph-style:toc-1').querySelector('p')?.textContent).toBe(
      'Harbour pump station',
    );
    expect(sample('character-style:status').querySelector('p')?.textContent).toBe(
      'Pump B is IN SERVICE again.',
    );
  });

  it('shows the block the person came from in place of the first use (ADR 0107)', () => {
    samples.setTexts({ paragraphStyles: { note: 'The first note.' }, characterStyles: {} });
    samples.setCameFrom('note', 'The note they were in.');
    expect(sample('paragraph-style:note').querySelector('p')?.textContent).toBe(
      'The note they were in.',
    );
    expect(sample('paragraph-style:body').querySelector('p')?.textContent).toBe('body');
  });

  it('selects a style on a click or Enter, and outlines it', () => {
    sample('paragraph-style:note').click();
    expect(select).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'note' }));
    expect(sample('paragraph-style:note').classList).toContain('selected');
    expect(sample('paragraph-style:note').getAttribute('aria-pressed')).toBe('true');
    sample('table-style:table').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(samples.selected()?.name).toBe('table');
    expect(sample('paragraph-style:note').classList).not.toContain('selected');
  });

  it('keeps the selection while the style is there, and says when it is gone', () => {
    samples.select('paragraph-style', 'note', false);
    samples.show(stylesheet);
    expect(samples.selected()?.name).toBe('note');
    select.mockClear();
    samples.show(
      parseStylesheet(SOURCE.replace("  note: { based-on: body, label: 'Note' }\n", '')).stylesheet,
    );
    expect(samples.selected()).toBeUndefined();
    expect(select).toHaveBeenCalledWith(undefined);
  });

  it('collapses a group, keeps that, and opens it to select a style in it', () => {
    toggle('headings').click();
    expect(keepCollapsed).toHaveBeenLastCalledWith(['headings']);
    expect(root.querySelector('[data-key="paragraph-style:heading-1"]')).toBeNull();
    expect(toggle('headings').getAttribute('aria-expanded')).toBe('false');
    make(['headings']);
    expect(root.querySelector('[data-key="paragraph-style:heading-1"]')).toBeNull();
    samples.select('paragraph-style', 'heading-1', false);
    expect(sample('paragraph-style:heading-1').classList).toContain('selected');
  });

  it('filters by Find, with the groups that match open', () => {
    toggle('text').click();
    samples.setFind('NOTE');
    expect(groups()).toEqual(['text 1', 'notes 1']);
    samples.setFind('nothing');
    expect(root.textContent).toBe('No style matches “nothing”.');
    samples.setFind('');
    expect(groups()).toHaveLength(10);
  });

  it('offers no new style for notes, whose kinds a document cannot choose (B-553)', () => {
    expect(root.querySelector('[data-group="notes"] .new-style')).toBeNull();
    expect(root.querySelector('[data-group="cells"] .new-style')).not.toBeNull();
  });

  it('opens the form for a new style in the group, based on its first style', () => {
    root.querySelector<HTMLButtonElement>('[data-group="lists"] .new-style')?.click();
    const form = root.querySelector('[data-group="lists"] form.add-style');
    expect(form).not.toBeNull();
    expect(addForm.openFor()).toBe('paragraph-style');
    expect(form?.querySelector('select')?.value).toBe('list-bulleted');
    root.querySelector<HTMLButtonElement>('[data-group="characters"] .new-style')?.click();
    expect(root.querySelector('[data-group="characters"] form.add-style')).not.toBeNull();
    expect(root.querySelector('[data-group="lists"] form.add-style')).toBeNull();
    expect(addForm.openFor()).toBe('character-style');
  });
});

describe('the parts of a table style in its sample (ADR 0107)', () => {
  const partButton = (name: string, part: string): HTMLButtonElement => {
    const found = root.querySelector<HTMLButtonElement>(`[data-key="table-style:${name}#${part}"]`);
    if (found === null) throw new Error(`No button ${part} under ${name}.`);
    return found;
  };

  it('has a row of buttons under each sample table', () => {
    const bar = sample('table-style:table-grid').nextElementSibling;
    expect(bar?.classList).toContain('table-parts');
    expect([...(bar?.querySelectorAll('button') ?? [])].map((b) => b.textContent)).toEqual([
      'Table',
      'Header row',
      'Group row',
      'Banded rows',
      'Footer row',
      'Borders',
      'Cell text',
    ]);
  });

  it('selects a table style on the table part, from the label or by Enter', () => {
    sample('table-style:table').querySelector<HTMLElement>('.sample-name')?.click();
    expect(samples.selected()?.name).toBe('table');
    expect(samples.selectedPart()).toBe('table');
    expect(sample('table-style:table').dataset['part']).toBe('table');
    samples.select('table-style', 'table-grid', false, 'borders');
    sample('table-style:table-grid').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(samples.selectedPart()).toBe('table');
  });

  it('selects the header row, the group row or the banded rows by the cell clicked', () => {
    sample('table-style:table-grid').querySelector<HTMLElement>('th p')?.click();
    expect(samples.selected()?.name).toBe('table-grid');
    expect(samples.selectedPart()).toBe('header-row');
    expect(sample('table-style:table-grid').dataset['part']).toBe('header-row');
    sample('table-style:table-grid').querySelector<HTMLElement>('td[colspan]')?.click();
    expect(samples.selectedPart()).toBe('group-row');
    sample('table-style:table-grid').querySelector<HTMLElement>('td:not([colspan])')?.click();
    expect(samples.selectedPart()).toBe('banded-rows');
  });

  it('selects a part from its button, pressed while it is selected, and keeps it', () => {
    partButton('table-grid', 'borders').click();
    expect(samples.selected()?.name).toBe('table-grid');
    expect(samples.selectedPart()).toBe('borders');
    expect(select).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'table-grid' }));
    expect(partButton('table-grid', 'borders').getAttribute('aria-pressed')).toBe('true');
    expect(partButton('table', 'borders').getAttribute('aria-pressed')).toBe('false');
    partButton('table-grid', 'borders').focus();
    samples.show(stylesheet);
    expect(samples.selectedPart()).toBe('borders');
    expect(document.activeElement).toBe(partButton('table-grid', 'borders'));
  });

  it('selects the cell style, through the bases, with Cell text', () => {
    partButton('table-grid', 'cell-text').click();
    expect(samples.selected()).toMatchObject({ kind: 'paragraph-style', name: 'table-text' });
    expect(samples.selectedPart()).toBeUndefined();
    partButton('table', 'cell-text').click();
    expect(samples.selected()?.name).toBe('body');
  });

  it('draws a break between two paragraphs, with the line of the editor (ADR 0117)', () => {
    const scene = sample('break-style:break');
    expect(scene.querySelector('.about')?.textContent).toBe('built in');
    const body = scene.querySelector('.sample-body');
    expect([...(body?.children ?? [])].map((child) => child.className)).toEqual([
      'stanza-p-body',
      'stanza-break stanza-b-break',
      'stanza-p-body',
    ]);
    expect(body?.querySelector('.stanza-break > .break-line')).not.toBeNull();
    scene.click();
    expect(samples.selected()).toMatchObject({ kind: 'break-style', name: 'break', builtIn: true });
  });

  it('draws each kind of note in its frame, one without a style as built in (B-435)', () => {
    samples.show(
      parseStylesheet(
        `${SOURCE}note-styles:\n  note: { padding: 4, paragraph-style: table-text }\n  aside: { based-on: note, label: Aside }\n`,
      ).stylesheet,
    );
    expect(groups()).toContain('notes 6');
    const about = (name: string): string | null | undefined =>
      sample(`note-style:${name}`).querySelector('.about')?.textContent;
    expect(about('note')).toBeUndefined();
    expect(about('warning')).toBe('built in · based on note');
    expect(about('aside')).toBe('based on note');
    const frame = sample('note-style:aside').querySelector('.sample-body > aside');
    expect(frame?.className).toBe('stanza-note-aside');
    expect(frame?.querySelector('p')?.className).toBe('stanza-p-table-text');
    sample('note-style:warning').click();
    expect(samples.selected()).toMatchObject({ kind: 'note-style', name: 'warning' });
  });

  it('draws a derived table in the cell style it inherits', () => {
    const derived = parseStylesheet(`${SOURCE}  table-wide: { based-on: table-grid }\n`).stylesheet;
    samples.show(derived);
    expect(
      sample('table-style:table-wide').querySelector('th > p.stanza-p-table-text'),
    ).not.toBeNull();
  });
});

describe('the sample of a style with lead-ins (ADR 0189)', () => {
  it('starts with a lead-in', () => {
    const { stylesheet: sheet } = parseStylesheet(`keimeno-format: 1
paragraph-styles:
  body: {}
  list-bulleted: { based-on: body, variants: { lead-in: { bold: true } } }
`);
    samples.show(sheet);
    expect(
      sample('paragraph-style:list-bulleted').querySelector('.stanza-lead-in')?.textContent,
    ).toBe('Lead-in.');
    expect(sample('paragraph-style:body').querySelector('.stanza-lead-in')).toBeNull();
  });
});
