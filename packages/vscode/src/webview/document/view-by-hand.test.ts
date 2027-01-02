// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { createStanzaEditor, type StanzaEditor } from '@stanza/editor';
import { parseDocument, parseStylesheet, serializeDocument } from '@stanza/format';
import type { DataSetView } from '../../shared/protocol.js';
import { createFilterPanel } from '../shared/column-heads.js';
import { viewByHand } from './view-by-hand.js';
import { catalogued, viewDrawer } from './views.js';

const { stylesheet } = parseStylesheet(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../../../../fixtures/example-project/styles/default.yaml',
    ),
    'utf8',
  ),
);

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
        type: { kind: 'choice', values: ['open', 'closed'] },
        required: true,
      },
    ],
  },
  records: [
    { key: 'Flood', values: { title: 'Flood', status: 'closed' } },
    { key: 'Fire', values: { title: 'Fire', status: 'open' } },
    { key: 'Theft', values: { title: 'Theft', status: 'open' } },
  ],
};

let editor: StanzaEditor | undefined;
let heard = '';

afterEach(() => {
  editor?.destroy();
  editor = undefined;
  document.body.replaceChildren();
});

/** An editor with a view of the risks, with these lines of YAML after its set. */
function open(...yaml: string[]): void {
  const source = [
    ...['---', 'keimeno-format: 1', '---', '', 'Before.', '', '<!-- keimeno: #v4k8p2m7qa -->'],
    ...['```keimeno-view', 'data: risks', ...yaml, '```', ''],
  ].join('\n');
  const element = document.createElement('div');
  document.body.append(element);
  const panel = createFilterPanel();
  editor = createStanzaEditor({
    element,
    stylesheet,
    document: parseDocument(source).document,
    drawView: viewDrawer([RISKS], () => undefined),
    viewControls: (view) => {
      const line = viewByHand(view, {
        sets: () => catalogued([RISKS]),
        panel,
        heard: (text) => {
          heard = text;
        },
        back: () => {
          editor?.focus();
        },
      });
      return line === undefined ? {} : { below: [line] };
    },
  });
}

const all = (selector: string): HTMLElement[] => [
  ...document.querySelectorAll<HTMLElement>(selector),
];
const titles = (): (string | null | undefined)[] =>
  all('tr:has(td)').map((row) => row.querySelector('td')?.textContent);
const heading = (index: number): HTMLElement => {
  const found = all('th p')[index];
  if (found === undefined) throw new Error('No heading.');
  return found;
};
const click = (on: HTMLElement | undefined, shiftKey = false): void => {
  on?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey }));
};
const line = (): HTMLElement | undefined => all('.stanza-view-by-hand')[0];
const press = (text: string): void => {
  click(all('.stanza-view-by-hand button').find((each) => each.textContent === text));
};
const written = (): string => {
  const now = editor?.getDocument().document;
  if (now === undefined) throw new Error('No document.');
  return serializeDocument(now);
};

describe('sorting and filtering a view by hand (ADR 0195)', () => {
  it('sorts on the page only, from the headings', () => {
    open();
    const before = written();
    expect(line()).toBeUndefined();
    click(heading(1));
    expect(titles()).toEqual(['Fire', 'Theft', 'Flood']);
    expect(heading(1).textContent).toBe('Status↑');
    expect(heading(1).closest('th')?.getAttribute('aria-sort')).toBe('ascending');
    expect(line()?.querySelector('span')?.textContent).toBe(
      'Sorted here only; the document keeps its own order.',
    );
    expect(heard).toBe('Sorted by Status.');
    click(heading(0), true);
    click(heading(0), true);
    expect(titles()).toEqual(['Theft', 'Fire', 'Flood']);
    expect(heading(0).textContent).toBe('Title↓ 2');
    expect(heard).toBe('Sorted by Status, then Title (descending).');
    expect(written()).toBe(before);
  });

  it('goes on from the order of the view, and is the document again when it is back at it', () => {
    open('sort: [status]');
    click(heading(1));
    expect(titles()).toEqual(['Flood', 'Fire', 'Theft']);
    click(heading(1));
    expect(heading(1).textContent).toBe('Status');
    expect(line()).toBeDefined();
    click(heading(1));
    expect(titles()).toEqual(['Fire', 'Theft', 'Flood']);
    expect(line()).toBeUndefined();
  });

  it('filters a choice only, and shows each change while the filter is open', () => {
    open();
    const buttons = all('th button');
    expect(buttons.map((button) => button.title)).toEqual(['Filter Status']);
    click(buttons[0]);
    const boxes = all('.filter-panel input');
    expect(all('.filter-panel label').map((label) => label.textContent)).toEqual([
      'open (2)',
      'closed (1)',
    ]);
    boxes[1]?.click();
    expect(titles()).toEqual(['Flood']);
    boxes[0]?.click();
    expect(titles()).toEqual(['Flood', 'Fire', 'Theft']);
    boxes[1]?.click();
    expect(titles()).toEqual(['Fire', 'Theft']);
    expect(all('th button')[0]?.title).toBe('Filter Status: open');
    expect(line()?.textContent).toContain('Filtered here only; the document keeps its own rows.');
    // A sort after it keeps the filter.
    click(heading(0));
    expect(line()?.textContent).toContain('Sorted and filtered here only');
    expect(titles()).toEqual(['Fire', 'Theft']);
  });

  it('writes what is shown with Save to document, as one step', () => {
    open('written: false');
    const before = written();
    click(heading(1));
    click(heading(0), true);
    press('Save to document');
    expect(written()).toContain('sort: [status, title]');
    expect(written()).toContain('written: false');
    expect(line()).toBeUndefined();
    expect(titles()).toEqual(['Fire', 'Theft', 'Flood']);
    // As Undo does: the document has the old view again, and nothing is left of the sorting.
    editor?.run({ type: 'set-view', text: 'data: risks\nwritten: false' });
    expect(written()).toBe(before);
    expect(titles()).toEqual(['Flood', 'Fire', 'Theft']);
    expect(line()).toBeUndefined();
  });

  it('shows the document again with Reset, or when the view itself changes', () => {
    open();
    click(heading(1));
    press('Reset');
    expect(titles()).toEqual(['Flood', 'Fire', 'Theft']);
    expect(line()).toBeUndefined();
    // A click selects the view, so its form in the Properties tab can change it.
    click(heading(1));
    editor?.run({ type: 'set-view', text: 'data: risks\nsort: [-title]' });
    expect(titles()).toEqual(['Theft', 'Flood', 'Fire']);
    expect(line()).toBeUndefined();
  });

  it('cannot be saved while the document cannot be edited', () => {
    open();
    click(heading(1));
    const save = (): HTMLButtonElement | undefined =>
      all('.stanza-view-save')[0] as HTMLButtonElement | undefined;
    editor?.setEditable(false);
    expect(save()?.disabled).toBe(true);
    click(heading(0));
    expect(save()?.disabled).toBe(true);
    editor?.setEditable(true);
    expect(save()?.disabled).toBe(false);
  });

  it('sorts in the groups, and leaves the heading of merged cells alone (ADR 0184)', () => {
    open('group: { by: status, as: cells }');
    expect(all('th').map((cell) => cell.textContent)).toEqual(['Status', 'Title']);
    click(heading(0));
    expect(line()).toBeUndefined();
    click(heading(1));
    click(heading(1));
    expect(all('tr').map((row) => row.lastElementChild?.textContent)).toEqual([
      'Title↓',
      'Theft',
      'Fire',
      'Flood',
    ]);
  });

  it('has no controls on a key-value view', () => {
    open('layout: key-value', 'key: Fire');
    expect(all('.stanza-view-sort')).toEqual([]);
  });
});
