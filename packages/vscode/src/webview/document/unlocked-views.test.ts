// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createStanzaEditor, type StanzaEditor } from '@stanza/editor';
import { parseDocument, parseStylesheet } from '@stanza/format';
import type {
  DataSetView,
  RecordValueChange,
  RecordValueOutcome,
  WebviewMessage,
} from '../../shared/protocol.js';
import { UnlockedViews } from './unlocked-views.js';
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
    key: 'number',
    fields: [
      { name: 'number', label: 'ID', type: { kind: 'text' }, required: true },
      { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
      {
        name: 'status',
        label: 'Status',
        type: { kind: 'choice', values: ['open', 'closed'] },
        required: true,
      },
      { name: 'due', label: 'Due', type: { kind: 'date', month: false }, required: false },
      { name: 'notes', label: 'Notes', type: { kind: 'rich-text' }, required: false },
    ],
  },
  records: [
    {
      key: 'R-1',
      values: { number: 'R-1', title: 'Fire', status: 'open', due: '2027-01-01' },
      source: { path: 'documents/risks.stanza.md', nodeId: 'rk7c2m9x4a', row: 'R-1' },
    },
    {
      key: 'R-2',
      values: { number: 'R-2', title: 'Flood', status: 'open' },
      source: { path: 'documents/risks.stanza.md', nodeId: 'rk7c2m9x4a', row: 'R-2' },
    },
    {
      key: 'R-3',
      values: { number: 'R-3', title: 'Theft', status: 'closed' },
      source: { path: 'documents/risks.stanza.md', nodeId: 'rk7c2m9x4a', row: 'R-3' },
    },
  ],
};
const VIEW = 'v4k8p2m7qa';

let editor: StanzaEditor | undefined;
let unlocked: UnlockedViews;
let sets: readonly DataSetView[];
let sent: WebviewMessage[];
let heard: string[];
let said: string[];
let offered: { readonly text: string; readonly label: string; readonly act: () => void }[];
let own = false;

beforeEach(() => {
  sets = [RISKS];
  sent = [];
  heard = [];
  said = [];
  offered = [];
  own = false;
});
afterEach(() => {
  editor?.destroy();
  editor = undefined;
  document.body.replaceChildren();
});

const drawer = (): ReturnType<typeof viewDrawer> =>
  viewDrawer(
    sets,
    () => undefined,
    (id, text) => unlocked.heldRows(id, text),
  );

/** An editor with a view of the risks, with these lines of YAML after its set. */
function open(...yaml: string[]): void {
  const element = document.createElement('div');
  document.body.append(element);
  unlocked = new UnlockedViews({
    sets: () => catalogued(sets),
    allSets: () => sets,
    isOwn: () => own,
    editable: () => true,
    send: (message) => sent.push(message),
    heard: (text) => heard.push(text),
    say: (text) => said.push(text),
    offer: (text, label, _title, act) => offered.push({ text, label, act }),
    back: () => {
      editor?.focus();
    },
    changed: () => undefined,
  });
  editor = createStanzaEditor({
    element,
    stylesheet,
    document: parseDocument(
      [
        ...['---', 'stanza-format: 1', '---', '', 'Before.', '', `<!-- stanza: #${VIEW} -->`],
        ...['```stanza-view', 'data: risks', ...yaml, '```', ''],
      ].join('\n'),
    ).document,
    drawView: drawer(),
    viewControls: (view) => unlocked.controls(view),
    onViewTyping: (id) => {
      unlocked.typedOn(id);
    },
  });
}

const all = (selector: string): HTMLElement[] => [
  ...document.querySelectorAll<HTMLElement>(selector),
];
const button = (text: string): HTMLButtonElement | undefined =>
  all('.stanza-block button').find((each) => each.textContent === text) as
    HTMLButtonElement | undefined;
const rows = (): string[] =>
  all('tr:has(td)').map((row) =>
    [...row.querySelectorAll('td')]
      .map((cell) => cell.querySelector('p')?.textContent ?? '')
      .join('|'),
  );
const cell = (text: string): HTMLElement => {
  const found = all('td').find((each) => each.querySelector('p')?.textContent === text);
  if (found === undefined) throw new Error(`No cell with ${text}.`);
  return found;
};
/** What is in focus: the text of a cell, or the value of a control. */
const active = (): string | undefined => {
  const now = document.activeElement;
  return now instanceof HTMLInputElement || now instanceof HTMLSelectElement
    ? `[${now.value}]`
    : now?.textContent;
};
/** Presses a key where the focus is, and says whether it came through to the window. */
function press(key: string, more: KeyboardEventInit = {}): boolean {
  let through = false;
  const hear = (): void => {
    through = true;
  };
  window.addEventListener('keydown', hear);
  document.activeElement?.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }),
  );
  window.removeEventListener('keydown', hear);
  return through;
}
const mouse = (on: HTMLElement, detail = 1): void => {
  on.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, detail }));
};
/** Puts a value in the open cell. */
function type(value: string): void {
  const control = document.activeElement;
  if (!(control instanceof HTMLInputElement) && !(control instanceof HTMLSelectElement)) {
    throw new Error('No open cell.');
  }
  control.value = value;
}
const note = (): string | undefined =>
  all('.stanza-view-by-hand span').map((each) => each.textContent)[0];
const asked = (): RecordValueChange => {
  const last = sent.at(-1);
  if (last?.type !== 'change-record-value') throw new Error('Nothing was changed.');
  return last.change;
};
/** The host has data in which the risk has this value. */
function has(key: string | undefined, field: string, value: RecordValueChange['value']): void {
  sets = sets.map((set) => ({
    ...set,
    records: set.records.map((record) =>
      record.key === key ? { ...record, values: { ...record.values, [field]: value } } : record,
    ),
  }));
  editor?.setViewDrawer(drawer());
}
/** The host writes the last change, and answers. */
function written(answer: Partial<Extract<RecordValueOutcome, { outcome: 'changed' }>> = {}): void {
  const { request, record, field, value, seen } = asked();
  has(record.key, field, value);
  unlocked.answered(request, {
    outcome: 'changed',
    path: 'documents/risks.stanza.md',
    own: false,
    saved: true,
    was: seen,
    ...answer,
  });
}

describe('unlocking a view (ADR 0191)', () => {
  it('says how to change the data when text is typed on a locked view', () => {
    open();
    unlocked.typedOn(VIEW);
    expect(offered[0]?.text).toBe('This table shows risks. Unlock it to change them here.');
    expect(offered[0]?.label).toBe('Unlock');
    offered[0]?.act();
    expect(all('.stanza-view-bar span')[0]?.textContent).toBe(
      'You are changing the risks themselves.',
    );
    expect(active()).toBe('Fire');
  });

  it('says once where else the data shows, with a link to each place', () => {
    open();
    button('Unlock')?.click();
    expect(sent).toEqual([{ type: 'find-data-places', set: 'risks', view: VIEW }]);
    unlocked.found({
      set: 'risks',
      view: VIEW,
      places: [
        { kind: 'view', path: 'documents/plan.stanza.md', nodeId: 'ab12cd34ef', name: 'Open' },
        { kind: 'reference', path: 'documents/plan.stanza.md' },
      ],
    });
    expect(heard).toContain(
      'Unlocked. You are changing the risks themselves. They also show in 2 other places.',
    );
    button('2 other places')?.click();
    expect(all('.stanza-view-bar li').map((each) => each.textContent)).toEqual([
      'The table "Open" in documents/plan.stanza.md',
      'Text in documents/plan.stanza.md',
    ]);
    button('The table "Open" in documents/plan.stanza.md')?.click();
    expect(sent.at(-1)).toEqual({
      type: 'open-record',
      path: 'documents/plan.stanza.md',
      nodeId: 'ab12cd34ef',
    });
  });

  it('stays locked when another tool writes the data, and says so', () => {
    sets = [{ ...RISKS, foreign: { file: 'data/risks.csv' } }];
    open();
    const reason = 'These come from risks.csv, which another tool writes.';
    expect(button('Unlock')?.title).toBe(reason);
    expect(button('Unlock')?.getAttribute('aria-disabled')).toBe('true');
    button('Unlock')?.click();
    expect(button('Lock')).toBeUndefined();
    expect(said).toEqual([reason]);
    unlocked.typedOn(VIEW);
    expect(said.at(-1)).toBe(`This table shows risks. ${reason}`);
    expect(unlocked.lockOf(VIEW)).toMatchObject({ unlocked: false, off: true, title: reason });
  });

  it('unlocks and locks from the inspector and the command too', () => {
    open();
    expect(unlocked.toggle(undefined)).toBe(false);
    unlocked.lockOf(VIEW)?.toggle();
    expect(unlocked.lockOf(VIEW)?.unlocked).toBe(true);
    expect(unlocked.hasFocus()).toBe(true);
    expect(unlocked.toggle(VIEW)).toBe(true);
    expect(button('Unlock')).toBeDefined();
    expect(unlocked.hasFocus()).toBe(false);
  });
});

describe('the cells of an unlocked view', () => {
  beforeEach(() => {
    open('fields: [title, status, due]');
    button('Unlock')?.click();
  });

  it('go with the arrow keys and Tab, and leave the view at its end', () => {
    expect(active()).toBe('Fire');
    press('ArrowRight');
    expect(active()).toBe('open');
    press('ArrowDown');
    press('ArrowDown');
    expect(active()).toBe('closed');
    press('ArrowDown');
    expect(active()).toBe('closed');
    press('Home');
    expect(active()).toBe('Theft');
    press('Tab', { shiftKey: true });
    expect(active()).toBe('');
    press('ArrowUp');
    expect(active()).toBe('2027-01-01');
    press('Tab');
    expect(active()).toBe('Flood');
    mouse(cell('closed'));
    press('End');
    // The browser takes Tab from the last cell to what comes after.
    expect(press('Tab')).toBe(true);
    press('Escape');
    expect(unlocked.hasFocus()).toBe(false);
  });

  it('open with the control of the field, and write what Enter keeps', () => {
    mouse(cell('closed'), 2);
    expect(active()).toBe('[closed]');
    press('Escape');
    expect(active()).toBe('closed');
    press('o');
    expect(active()).toBe('[open]');
    press('Enter');
    expect(asked()).toEqual({
      request: 1,
      set: 'risks',
      record: { key: 'R-3', place: 3, of: 3 },
      field: 'status',
      value: 'open',
      seen: 'closed',
    });
    expect(all('td[aria-busy]').map((each) => each.textContent)).toEqual(['open']);
    written();
    expect(note()).toBe('Changed Status of R-3 in risks.stanza.md.');
    expect(heard.at(-1)).toBe(note());
    expect(active()).toBe('open');
    button('Open')?.click();
    expect(sent.at(-1)).toMatchObject({ type: 'open-record', row: 'R-3' });
  });

  it('write nothing when the value is as it was', () => {
    press('Enter');
    press('Enter');
    expect(sent).toHaveLength(1);
    expect(active()).toBe('Fire');
  });

  it('stay open with the reason when the value does not fit', () => {
    mouse(cell('2027-01-01'), 2);
    type('soon');
    press('Tab');
    expect(all('.stanza-view-unfit')[0]?.textContent).toMatch(/^Due /);
    expect(active()).toBe('[soon]');
    expect(sent).toHaveLength(1);
    // Another cell or Lock does not throw away what was typed.
    mouse(cell('Flood'));
    button('Lock')?.click();
    expect(active()).toBe('[soon]');
    press('z', { ctrlKey: true });
    expect(active()).toBe('[2027-01-01]');
    type('2027-02-03');
    press('Tab');
    expect(asked().value).toBe('2027-02-03');
    expect(active()).toBe('Flood');
  });

  it('keep what was typed when the table is drawn again meanwhile', async () => {
    press('F');
    type('Fire in the hall');
    has('R-2', 'title', 'High water');
    await Promise.resolve();
    expect(active()).toBe('[Fire in the hall]');
    press('Enter');
    expect(asked()).toMatchObject({ field: 'title', value: 'Fire in the hall', seen: 'Fire' });
  });

  it('keep the value when the focus goes elsewhere', async () => {
    press('Enter');
    type('Smoke');
    const elsewhere = document.createElement('button');
    document.body.append(elsewhere);
    elsewhere.focus();
    await new Promise((done) => setTimeout(done, 5));
    expect(asked().value).toBe('Smoke');
    written();
    expect(document.activeElement).toBe(elsewhere);
  });

  it('open again with the reason when the host refuses the value', () => {
    press('Enter');
    type('Smoke');
    press('Enter');
    unlocked.answered(1, { outcome: 'refused', message: 'The file is not there.' });
    expect(active()).toBe('[Smoke]');
    expect(all('.stanza-view-unfit')[0]?.textContent).toBe('The file is not there.');
    expect(button('Open')).toBeDefined();
  });

  it('say that the record has changed since the table was drawn', () => {
    press('Enter');
    type('Smoke');
    press('Enter');
    has('R-1', 'title', 'Fire upstairs');
    unlocked.answered(1, { outcome: 'refused', message: 'Changed.', stale: true });
    expect(note()).toBe('This Risk has changed since the table was drawn.');
    expect(active()).toBe('Fire upstairs');
  });

  it('say when the file is not saved', () => {
    press('Enter');
    type('Smoke');
    press('Enter');
    written({ saved: false });
    expect(note()).toBe(
      'Changed Title of R-1 in risks.stanza.md. Not saved yet: it has other changes.',
    );
  });
});

describe('cells that cannot be changed here', () => {
  it('say where the value is', () => {
    open('fields: [number, notes]', 'group: status');
    button('Unlock')?.click();
    press('Enter');
    expect(note()).toBe('Change the ID where the Risk is, since references use it.');
    press('ArrowRight');
    press('x');
    expect(note()).toBe('This text has paragraphs. Change it where the Risk is.');
    press('ArrowUp');
    expect(active()).toBe('open');
    press('Enter');
    expect(note()).toBe('This table is grouped by Status. Change it where the Risk is.');
    expect(button('Open')).toBeDefined();
    // Through the row above the group, the column stays the same.
    press('ArrowDown');
    expect(document.activeElement).toBe(all('tr:nth-of-type(3) td')[1]);
    expect(sent).toHaveLength(1);
  });

  it('go beside merged cells of a group', () => {
    open('fields: [title]', 'group: { by: status, as: cells }');
    button('Unlock')?.click();
    press('ArrowLeft');
    expect(active()).toBe('open');
    press('ArrowDown');
    expect(active()).toBe('closed');
    press('ArrowUp');
    press('ArrowRight');
    expect(active()).toBe('Fire');
  });
});

describe('the rows of an unlocked view', () => {
  it('stay in their places till it is locked, with a mark', () => {
    open('fields: [title, status]', 'filter: { status: open }', 'sort: [title]');
    button('Unlock')?.click();
    press('Enter');
    type('Water');
    press('Enter');
    written();
    expect(rows()).toEqual(['Water|open', 'Flood|open']);
    expect(all('.stanza-view-drift').map((each) => each.title)).toEqual(['Moves when you lock it']);
    press('ArrowRight');
    press('c');
    press('Enter');
    written();
    expect(rows()).toEqual(['Water|closed', 'Flood|open']);
    expect(all('.stanza-view-drift').map((each) => each.title)).toEqual([
      'Leaves this table when you lock it',
    ]);
    button('Lock')?.click();
    expect(rows()).toEqual(['Flood|open']);
  });

  it('stay also in a table of one record', () => {
    open('layout: key-value', 'fields: [title, status]', 'filter: { status: closed }');
    button('Unlock')?.click();
    press('ArrowDown');
    press('o');
    press('Enter');
    written();
    expect(rows()).toEqual(['Theft', 'open']);
  });
});

describe('undo in an unlocked view', () => {
  beforeEach(() => {
    open('fields: [title, status]');
    button('Unlock')?.click();
    press('Enter');
    type('Smoke');
    press('Enter');
  });

  it('takes the last change back, then says that nothing is left', () => {
    // As it was written, which Undo gives back.
    written({ was: 'Fire' });
    expect(press('z', { ctrlKey: true })).toBe(false);
    expect(asked()).toMatchObject({ value: 'Fire', seen: 'Smoke', undo: true });
    written({ was: 'Smoke' });
    expect(note()).toBe('Undone: Title of R-1.');
    expect(rows()[0]).toBe('Fire|open');
    expect(press('z', { ctrlKey: true })).toBe(false);
    expect(note()).toBe('Nothing left to undo in this table.');
    press('y', { ctrlKey: true });
    expect(asked()).toMatchObject({ value: 'Smoke', seen: 'Fire' });
    written();
    expect(note()).toBe('Changed Title of R-1 in risks.stanza.md.');
    button('Undo')?.click();
    expect(asked()).toMatchObject({ value: 'Fire', undo: true });
  });

  it('waits for a change that is on its way', () => {
    press('z', { ctrlKey: true });
    expect(asked().request).toBe(1);
    written();
    expect(asked()).toMatchObject({ request: 2, undo: true });
  });

  it('leaves a value that was changed elsewhere since', () => {
    written();
    press('z', { ctrlKey: true });
    unlocked.answered(2, { outcome: 'refused', message: 'Changed.', stale: true });
    expect(note()).toBe('Title of R-1 was changed again elsewhere, so it was not undone.');
    expect(button('Open')).toBeDefined();
    press('z', { ctrlKey: true });
    expect(note()).toBe('Nothing left to undo in this table.');
  });

  it('is the undo of the document when the data is in it', () => {
    own = true;
    written({ own: true, saved: false });
    expect(note()).toBe('Changed Title of R-1 in this document.');
    expect(button('Undo')).toBeUndefined();
    expect(press('z', { ctrlKey: true })).toBe(true);
    expect(sent.filter((each) => each.type === 'change-record-value')).toHaveLength(1);
  });
});
