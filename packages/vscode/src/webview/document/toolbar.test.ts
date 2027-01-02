// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createStanzaEditor,
  type CommandResult,
  type EditorRecords,
  type StanzaEditor,
} from '@stanza/editor';
import type { RecordType, StyleName } from '@stanza/core';
import { parseDocument, parseStylesheet } from '@stanza/format';
import {
  buildToolbar,
  describeContext,
  parseTextParts,
  type BarPart,
  type ProjectList,
  type Toolbar,
  type ViewAction,
  type ViewButton,
} from './toolbar.js';

const STYLES_TEXT = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    '../../../../../fixtures/example-project/styles/default.yaml',
  ),
  'utf8',
).replaceAll('\r\n', '\n');
const stylesheet = parseStylesheet(STYLES_TEXT).stylesheet;

const TEXT = `---
keimeno-format: 1
title: "T"
---

<!-- keimeno: #k7m2q9x4zb -->
# Title

Some **strong** text.

\`\`\`ts
let x = 1;
\`\`\`

| A | B |
| - | - |
| 1 | 2 |

Plain words.
`;

let toolbar: HTMLElement;
let shown: Toolbar;
let editor: StanzaEditor;
const answered = vi.fn<(command: unknown, result: CommandResult) => void>();
const editLink = vi.fn<() => void>();
const insertImage = vi.fn<() => void>();
const insertDiagram = vi.fn<() => void>();
const altText = vi.fn<() => void>();
const editDiagram = vi.fn<() => void>();
const exportDocx = vi.fn<() => void>();
const editStyles = vi.fn<() => void>();
const editData = vi.fn<() => void>();
const addColumn = vi.fn<() => boolean>(() => false);
const replaceImage = vi.fn<() => void>();
const viewAction = vi.fn<(button: ViewButton) => ViewAction | undefined>(() => undefined);
const hostCalls = {
  replaceImage,
  viewAction,
  addColumn,
  editLink,
  insertImage,
  insertDiagram,
  altText,
  editDiagram,
  exportDocx,
  editStyles,
  editData,
};

beforeEach(() => {
  const element = document.createElement('div');
  toolbar = document.createElement('div');
  document.body.append(toolbar, element);
  const parsed = parseDocument(TEXT);
  editor = createStanzaEditor({ element, stylesheet, document: parsed.document });
  shown = buildToolbar(toolbar, { editor: () => editor, answered, ...hostCalls });
  answered.mockClear();
  editLink.mockClear();
  exportDocx.mockClear();
  editStyles.mockClear();
  editData.mockClear();
  addColumn.mockClear();
});
afterEach(() => {
  editor.destroy();
  document.body.replaceChildren();
});

const lists = (): { styles: HTMLSelectElement } => {
  const [styles] = toolbar.querySelectorAll('select');
  if (styles === undefined) throw new Error('No list.');
  return { styles };
};

const labelOf = (item: Element): string => item.querySelector('.menu-label')?.textContent ?? '';

/** Opens a menu of the bar by the label of its button, and gives its entries. */
const menuOf = (bar: HTMLElement, label: string): HTMLButtonElement[] => {
  const opener = bar.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (opener === null) throw new Error(`No menu ${label}.`);
  if (opener.getAttribute('aria-expanded') === 'true') opener.click();
  opener.click();
  const menu = document.querySelector<HTMLElement>(`.bar-menu[aria-label="${label}"]`);
  if (menu === null || menu.hidden) throw new Error(`Menu ${label} is not open.`);
  return [...menu.querySelectorAll<HTMLButtonElement>('button')];
};

const entry = (entries: HTMLButtonElement[], label: string): HTMLButtonElement => {
  const found = entries.find((item) => labelOf(item) === label);
  if (found === undefined) throw new Error(`No entry ${label}.`);
  return found;
};

const open = (select: HTMLSelectElement): HTMLOptionElement[] => {
  select.dispatchEvent(new Event('mousedown'));
  return [...select.options];
};
const option = (select: HTMLSelectElement, value: string): HTMLOptionElement => {
  const found = open(select).find((candidate) => candidate.value === value);
  if (found === undefined) throw new Error(`No option ${value}.`);
  return found;
};

const button = (label: string): HTMLButtonElement => {
  const found = toolbar.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (found === null) throw new Error(`No button ${label}.`);
  return found;
};

describe('the buttons', () => {
  it('have a short form, and the full name for a screen reader', () => {
    expect(button('Strong').textContent).toBe('B');
    expect(button('Emphasis').textContent).toBe('I');
    expect(button('Strong').classList.contains('look-bold')).toBe(true);
    expect(button('Strong').title).toBe('Strong (Ctrl+B)');
    // The lists have an icon, whose name is that of the button (ADR 0203).
    expect(button('Bulleted list').querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(button('Export DOCX').textContent).toBe('Export DOCX');
  });

  it('run their command and hand over the answer', () => {
    editor.setPosition({ block: 1, offset: 2 });
    button('Strong').click();
    expect(answered).toHaveBeenCalledWith({ type: 'toggle-mark', mark: 'strong' }, { ok: true });
  });

  it('open the list of Link with or without a selection, and are off where no link can be (ADR 0201)', () => {
    editor.setPosition({ block: 1, offset: 2 });
    shown.refresh();
    expect(button('Link').disabled).toBe(false);
    expect(button('Link').title).toBe('Link to a web page, heading, figure or term (Ctrl+Shift+K)');
    button('Link').click();
    expect(editLink).toHaveBeenCalledOnce();
    expect(answered).not.toHaveBeenCalled();
    editor.setPosition({ block: 2, offset: 2 });
    shown.refresh();
    expect(button('Link').disabled).toBe(true);
    expect(button('Link').title).toContain('Code blocks take no marks');
  });

  it('ask for a figure, and say what the selected figure is (ADR 0102)', () => {
    editor.setPosition({ block: 1, offset: 2 });
    shown.refresh();
    const kinds = menuOf(toolbar, 'Figure');
    expect(kinds.map(labelOf)).toEqual(['Image…', 'Diagram…']);
    entry(kinds, 'Image…').click();
    expect(insertImage).toHaveBeenCalledOnce();
    expect(answered).not.toHaveBeenCalled();
    expect(
      describeContext({
        ...editor.getContext(),
        figure: { id: undefined, src: 'p.png', alt: 'A pump', decorative: false, size: 'half' },
      }),
    ).toBe('Figure | half width | alt text: A pump');
  });

  it('ask for a diagram, and say what the selected diagram is (item 268)', () => {
    editor.setPosition({ block: 1, offset: 2 });
    shown.refresh();
    entry(menuOf(toolbar, 'Figure'), 'Diagram…').click();
    expect(insertDiagram).toHaveBeenCalledOnce();
    expect(answered).not.toHaveBeenCalled();
    expect(
      describeContext({
        ...editor.getContext(),
        figure: {
          id: undefined,
          src: '',
          alt: 'From A to B',
          decorative: false,
          size: 'full',
          mermaid: 'flowchart LR',
        },
      }),
    ).toBe('Diagram | full width | alt text: From A to B');
  });

  it('show Link as on with the cursor in a link', () => {
    editor.setDocument(
      parseDocument(TEXT.replace('Some **strong**', 'Some [ticket](https://a.b)')).document,
    );
    editor.setPosition({ block: 1, offset: 7 });
    shown.refresh();
    expect(button('Link').disabled).toBe(false);
    expect(button('Link').getAttribute('aria-pressed')).toBe('true');
    button('Link').click();
    expect(editLink).toHaveBeenCalledOnce();
    expect(answered).not.toHaveBeenCalled();
  });

  it('are in groups in the order of the mockup, and the table group is shown only in a table', () => {
    const names = [...toolbar.querySelectorAll<HTMLElement>('.group')].map(
      (g) => g.dataset['group'],
    );
    expect(names).toEqual([
      'block',
      'marks',
      'switch',
      'lists',
      'insert',
      'insert-menu',
      'table',
      'figure',
      'diagram',
      'view',
      'app',
      'more',
    ]);
    const inserts = [...toolbar.querySelectorAll<HTMLElement>('[data-group="insert"] button')]
      .filter((b) => !b.hidden)
      .map((b) => b.textContent);
    expect(inserts).toEqual(['Table ▾', 'Figure ▾', 'Other ▾']);
    expect(toolbar.querySelector('[data-group="insert"]')?.textContent).toMatch(/^Insert:/);
    const table = toolbar.querySelector<HTMLElement>('[data-group="table"]');
    editor.setPosition({ block: 1, offset: 2 });
    shown.refresh();
    expect(table?.hidden).toBe(true);
    editor.setPosition({ block: 3, offset: 0 });
    shown.refresh();
    expect(table?.hidden).toBe(false);
  });

  it('+ Column asks the host first, which takes the column of a table of data (ADR 0160)', () => {
    editor.setPosition({ block: 3, offset: 0 });
    shown.refresh();
    const add = toolbar.querySelector<HTMLButtonElement>('button[aria-label="Add column after"]');
    addColumn.mockReturnValueOnce(true);
    add?.click();
    expect(addColumn).toHaveBeenCalledTimes(1);
    expect(answered).not.toHaveBeenCalled();
    add?.click();
    expect(answered).toHaveBeenCalledWith({ type: 'add-column', where: 'after' }, { ok: true });
  });

  it('insert a form of a record type of the project (ADR 0113)', () => {
    const bar = document.createElement('div');
    document.body.append(bar);
    const supplier: RecordType = {
      name: 'supplier',
      label: 'Supplier',
      fields: [{ name: 'name', label: 'Name', type: { kind: 'text' }, required: true }],
    };
    let types: readonly RecordType[] = [];
    const built = buildToolbar(bar, {
      editor: () => editor,
      answered,
      ...hostCalls,
      recordTypes: () => types,
    });
    editor.setPosition({ block: 1, offset: 2 });
    built.refresh();
    // Only a project with record types has forms.
    expect(menuOf(bar, 'Other').map(labelOf)).not.toContain('Form of Supplier');
    types = [supplier];
    built.refresh();
    entry(menuOf(bar, 'Other'), 'Form of Supplier').click();
    expect(answered).toHaveBeenCalledWith(
      { type: 'insert-form', recordType: supplier },
      { ok: true },
    );
    expect(editor.getSelectionPath().some((level) => level.form !== undefined)).toBe(true);
  });

  it('insert an empty table, or a table of a list of the project, from one menu (B-427, B-448)', () => {
    const bar = document.createElement('div');
    document.body.append(bar);
    let lists: readonly ProjectList[] = [];
    const built = buildToolbar(bar, {
      editor: () => editor,
      answered,
      ...hostCalls,
      projectLists: () => lists,
    });
    editor.setPosition({ block: 1, offset: 2 });
    built.refresh();
    expect(bar.querySelector('button[aria-label="Table from a list"]')).toBeNull();
    // Without lists, From a list… is there, disabled, with its reason.
    const without = menuOf(bar, 'Table');
    expect(without.map(labelOf)).toEqual(['Empty table', 'From a list…']);
    expect(entry(without, 'From a list…').getAttribute('aria-disabled')).toBe('true');
    expect(entry(without, 'From a list…').title).toContain('no list');
    lists = [
      { name: 'risks', rows: 12 },
      { name: 'owners', rows: 1 },
    ];
    built.refresh();
    const shown = menuOf(bar, 'Table');
    expect(shown.map(labelOf)).toEqual(['Empty table', 'risks (12 rows)', 'owners (1 row)']);
    expect(document.querySelector('.bar-menu[aria-label="Table"] .menu-heading')?.textContent).toBe(
      'From a list',
    );
    entry(shown, 'risks (12 rows)').click();
    expect(answered).toHaveBeenCalledWith(
      { type: 'insert-stanza-block', kind: 'view', text: 'data: risks' },
      { ok: true },
    );
    expect(editor.getSelectionPath().some((level) => level.kind === 'view')).toBe(true);
    editor.setPosition({ block: 1, offset: 2 });
    entry(menuOf(bar, 'Table'), 'Empty table').click();
    expect(answered).toHaveBeenLastCalledWith(
      { type: 'insert-table', columns: 3, rows: 2 },
      { ok: true },
    );
  });

  it('insert a record in a document whose type has records (ADR 0118)', () => {
    const bar = document.createElement('div');
    document.body.append(bar);
    const item: RecordType = {
      name: 'item',
      label: 'Item',
      key: 'number',
      fields: [
        { name: 'number', label: 'Number', type: { kind: 'text' }, required: true, sequence: '0' },
        { name: 'title', label: 'Title', type: { kind: 'text' }, required: true },
      ],
    };
    const records: EditorRecords = {
      document: {
        rule: { type: 'item', level: 2 },
        recordType: item,
        keys: ['4'],
      },
    };
    let typed = false;
    const built = buildToolbar(bar, {
      editor: () => editor,
      answered,
      ...hostCalls,
      records: () => (typed ? { recordType: item, records } : undefined),
    });
    editor.setPosition({ block: 1, offset: 2 });
    built.refresh();
    const record = (): HTMLButtonElement | null =>
      bar.querySelector<HTMLButtonElement>('[data-group="insert"] button[title^="Insert a new"]');
    expect(record()?.hidden).toBe(true);
    typed = true;
    built.refresh();
    expect(record()?.hidden).toBe(false);
    expect(record()?.title).toBe('Insert a new Item after the section at the cursor');
    expect(record()?.textContent).toBe('New Item');
    record()?.click();
    expect(answered).toHaveBeenCalledWith({ type: 'insert-record', records }, { ok: true });
  });

  it('export the DOCX and open the style editor and the data editor', () => {
    button('Export DOCX').click();
    // The two editors are always in More (ADR 0203).
    entry(menuOf(toolbar, 'More actions'), 'Style editor').click();
    entry(menuOf(toolbar, 'More actions'), 'Data editor').click();
    expect(exportDocx).toHaveBeenCalledOnce();
    expect(editStyles).toHaveBeenCalledOnce();
    expect(editData).toHaveBeenCalledOnce();
  });

  it('that edit wait while the document cannot be edited; the others do not', () => {
    const group = (name: string): HTMLElement | null =>
      toolbar.querySelector<HTMLElement>(`[data-group="${name}"]`);
    shown.setEditable(false);
    expect(group('marks')?.inert).toBe(true);
    expect(group('block')?.inert).toBe(true);
    expect(group('app')?.inert).toBeFalsy();
    expect(group('more')?.inert).toBeFalsy();
    expect(entry(menuOf(toolbar, 'Other'), 'Table of contents').getAttribute('aria-disabled')).toBe(
      'true',
    );
    shown.setEditable(true);
    expect(group('marks')?.inert).toBe(false);
  });
});

describe('the menus', () => {
  it('Other inserts a note, a break, a table of contents, a list of figures or tables, or a glossary', () => {
    editor.setPosition({ block: 4, offset: 2 });
    const entries = menuOf(toolbar, 'Other');
    expect(entries.map(labelOf)).toEqual([
      'Note',
      'Break',
      'Table of contents',
      'List of figures',
      'List of tables',
      'Glossary',
    ]);
    entry(entries, 'List of figures').click();
    expect(answered).toHaveBeenCalledWith(
      { type: 'insert-stanza-block', kind: 'toc', text: 'of: figures' },
      { ok: true },
    );
    expect(button('Other').getAttribute('aria-expanded')).toBe('false');
  });

  it('show an entry that has no place here with its reason, and do nothing on it', () => {
    // A bar too narrow for anything that folds puts the list buttons in the More menu.
    Object.defineProperty(toolbar, 'clientWidth', { configurable: true, get: () => 1 });
    Object.defineProperty(toolbar, 'scrollWidth', { configurable: true, get: () => 1000 });
    shown.fit();
    editor.setPosition({ block: 2, offset: 0 });
    const indent = entry(menuOf(toolbar, 'More actions'), 'Indent list item');
    expect(indent.getAttribute('aria-disabled')).toBe('true');
    expect(indent.title).toMatch(/^Indent list item.*: ./);
    indent.click();
    expect(answered).not.toHaveBeenCalled();
  });

  it('move with the arrows, and Escape gives the focus back to the button', () => {
    const entries = menuOf(toolbar, 'Other');
    expect(document.activeElement).toBe(entries[0]);
    const key = (name: string): void => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key: name, bubbles: true }),
      );
    };
    key('ArrowDown');
    expect(document.activeElement).toBe(entries[1]);
    key('ArrowUp');
    key('ArrowUp');
    expect(document.activeElement).toBe(entries.at(-1));
    key('Escape');
    expect(document.activeElement).toBe(button('Other'));
    expect(button('Other').getAttribute('aria-expanded')).toBe('false');
  });
});

describe('the keys of the bar (ADR 0203)', () => {
  const press = (name: string): void => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
    );
  };
  const stops = (): (string | null)[] =>
    [...toolbar.querySelectorAll<HTMLElement>('button, select')]
      .filter((control) => control.tabIndex === 0)
      .map((control) => control.getAttribute('aria-label'));

  it('stop at the bar once, and go along what can be used now', () => {
    editor.setPosition({ block: 1, offset: 2 });
    shown.refresh();
    expect(stops()).toEqual(['Block style']);
    lists().styles.focus();
    press('ArrowRight');
    expect(document.activeElement).toBe(button('Strong'));
    expect(stops()).toEqual(['Strong']);
    press('ArrowLeft');
    press('ArrowLeft');
    expect(document.activeElement).toBe(button('More actions'));
    press('Home');
    expect(document.activeElement).toBe(lists().styles);
    button('Numbered list').focus();
    // Outdent and Indent have no place in a paragraph outside a list.
    expect(button('Indent list item').disabled).toBe(true);
    press('ArrowRight');
    expect(document.activeElement).toBe(button('Table'));
  });

  it('come back to a control that is there when the last one went', () => {
    button('Bulleted list').focus();
    expect(stops()).toEqual(['Bulleted list']);
    editor.setPosition({ block: 3, offset: 0 });
    shown.refresh();
    expect(stops()).toEqual(['Block style']);
    editor.setPosition({ block: 1, offset: 2 });
    shown.refresh();
    shown.setEditable(false);
    expect(stops()).toEqual(['Export DOCX']);
    shown.setEditable(true);
  });
});

describe('folding when narrow', () => {
  /** Lays the bar out as if each control were 60 px wide, in a bar of the given width. */
  const layOut = (width: number): void => {
    Object.defineProperty(toolbar, 'clientWidth', { configurable: true, get: () => width });
    Object.defineProperty(toolbar, 'scrollWidth', {
      configurable: true,
      get: () =>
        [...toolbar.querySelectorAll('button, select')].filter(
          (control) => control.closest('[hidden]') === null,
        ).length * 60,
    });
  };
  const visible = (): string[] =>
    [...toolbar.querySelectorAll<HTMLElement>('.group')]
      .filter((group) => !group.hidden)
      .map((group) => group.dataset['group'] ?? '');

  it('keeps every group when the bar is wide enough', () => {
    layOut(2000);
    shown.fit();
    expect(visible()).toEqual(['block', 'marks', 'lists', 'insert', 'app', 'more']);
  });

  it('folds the rarest actions first, then the insert group, never the block list and the marks', () => {
    // 1 + 5 + 4 + 3 + 1 + 1 controls: 15.
    layOut(14 * 60);
    shown.fit();
    expect(visible()).toEqual(['block', 'marks', 'lists', 'insert', 'more']);
    layOut(10 * 60);
    shown.fit();
    expect(visible()).toEqual(['block', 'marks', 'insert-menu', 'more']);
    layOut(100);
    shown.fit();
    expect(visible()).toEqual(['block', 'marks', 'insert-menu', 'more']);
    layOut(2000);
    shown.fit();
    expect(visible()).toContain('app');
  });

  it('offers what folded in the Insert and More menus', () => {
    layOut(10 * 60);
    shown.fit();
    expect(menuOf(toolbar, 'Insert').map(labelOf)).toEqual([
      'Empty table',
      'Image…',
      'Diagram…',
      'Note',
      'Break',
      'Table of contents',
      'List of figures',
      'List of tables',
      'Glossary',
    ]);
    const more = menuOf(toolbar, 'More actions');
    expect(more.map(labelOf)).toEqual(expect.arrayContaining(['Indent list item', 'Style editor']));
    entry(more, 'Export DOCX').click();
    expect(exportDocx).toHaveBeenCalledOnce();
  });

  it('folds a group of the host first, and never one without entries', () => {
    const zoom = document.createElement('button');
    const inspector = document.createElement('button');
    const zoomed = vi.fn<() => void>();
    shown.addGroup(
      {
        name: 'view',
        title: 'View',
        element: zoom,
        entries: () => [{ label: 'Zoom in', run: zoomed }],
      },
      'middle',
    );
    shown.addGroup({ name: 'inspector', title: 'Inspector', element: inspector }, 'end');
    layOut(16 * 60);
    shown.fit();
    expect(visible()).toEqual(['block', 'marks', 'lists', 'insert', 'app', 'inspector', 'more']);
    layOut(100);
    shown.fit();
    expect(visible()).toEqual(['block', 'marks', 'insert-menu', 'inspector', 'more']);
    entry(menuOf(toolbar, 'More actions'), 'Zoom in').click();
    expect(zoomed).toHaveBeenCalledOnce();
  });
});

describe('the state at the cursor', () => {
  const stateLine = (): string => describeContext(editor.getContext());

  it('shows the block, its style and the marks that are on', () => {
    editor.setPosition({ block: 0, offset: 1 });
    shown.refresh();
    expect(stateLine()).toBe('Heading 1 | style: default | no marks');
    editor.setPosition({ block: 1, offset: 8 });
    shown.refresh();
    expect(stateLine()).toBe('Paragraph | style: default | strong');
    editor.setPosition({ block: 3, offset: 0 });
    shown.refresh();
    expect(stateLine()).toBe('Table cell | table style: default | no marks');
  });

  it('shows which buttons are on', () => {
    editor.setPosition({ block: 1, offset: 8 });
    shown.refresh();
    expect(button('Strong').getAttribute('aria-pressed')).toBe('true');
    expect(button('Emphasis').getAttribute('aria-pressed')).toBe('false');
  });

  it('disables a command that has no place at the cursor, and says why', () => {
    editor.setPosition({ block: 1, offset: 2 });
    shown.refresh();
    expect(button('Indent list item').disabled).toBe(true);
    expect(button('Emphasis').disabled).toBe(false);
    editor.setPosition({ block: 3, offset: 0 });
    shown.refresh();
    expect(button('Add row below').disabled).toBe(false);
  });

  it('keeps a command enabled when the stylesheet decides it, drawing a mark left off quietly', () => {
    // The heading leaves strong off on purpose: a choice, not a gap (principle 18).
    editor.setPosition({ block: 0, offset: 1 });
    shown.refresh();
    const bold = button('Strong');
    expect(bold.disabled).toBe(false);
    expect(bold.classList.contains('left-off')).toBe(true);
    expect(bold.classList.contains('needs-variant')).toBe(false);
    expect(bold.title).toContain('does not allow strong');
  });

  it('follows the cursor after a pause, and not for every move', () => {
    vi.useFakeTimers();
    try {
      editor.setPosition({ block: 1, offset: 8 });
      shown.schedule();
      shown.schedule();
      expect(button('Strong').getAttribute('aria-pressed')).toBeNull();
      vi.advanceTimersByTime(200);
      expect(button('Strong').getAttribute('aria-pressed')).toBe('true');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the list of the block', () => {
  it('shows the kind of the block, and offers the kinds and then the other styles', () => {
    editor.setPosition({ block: 1, offset: 2 });
    const { styles } = lists();
    const values = open(styles).map((o) => o.value);
    expect(values.slice(0, 8)).toEqual([
      'paragraph',
      'heading:1',
      'heading:2',
      'heading:3',
      'heading:4',
      'heading:5',
      'heading:6',
      'code-block',
    ]);
    // The styles that the kinds stand for are not offered a second time.
    expect(values).toContain('cover-meta');
    expect(values).not.toContain('heading-2');
    expect(values).not.toContain('body');
    expect(values).not.toContain('table-grid');
    expect(styles.value).toBe('paragraph');
    editor.setPosition({ block: 0, offset: 1 });
    shown.refresh();
    expect(styles.value).toBe('heading:1');
  });

  it('makes a code block of a paragraph and a paragraph of it again (ADR 0203)', () => {
    editor.setPosition({ block: 2, offset: 0 });
    shown.refresh();
    const { styles } = lists();
    expect(styles.value).toBe('code-block');
    expect(styles.selectedOptions[0]?.textContent).toBe('Code block');
    const choose = (value: string): void => {
      option(styles, value).selected = true;
      styles.dispatchEvent(new Event('change'));
      shown.refresh();
    };
    choose('paragraph');
    expect(editor.getContext().block).toBe('paragraph');
    expect(styles.value).toBe('paragraph');
    choose('code-block');
    expect(answered).toHaveBeenLastCalledWith({ type: 'toggle-code-block' }, { ok: true });
    expect(editor.getContext().block).toBe('code-block');
    // Marks have no place in code, and the option says so.
    editor.setPosition({ block: 1, offset: 2 });
    expect(option(styles, 'code-block').disabled).toBe(true);
    expect(option(styles, 'code-block').title).toContain('Remove the marks');
  });

  it('disables a heading that would skip a level, and says why', () => {
    editor.setPosition({ block: 1, offset: 2 });
    const { styles } = lists();
    const deep = option(styles, 'heading:3');
    expect(deep.disabled).toBe(true);
    expect(deep.title).toBe(
      'A heading here is at most level 2, one deeper than the heading before it (level 1).',
    );
    expect(option(styles, 'heading:2').disabled).toBe(false);
  });

  it('marks a kind that needs a variant, and still lets it be chosen to get the offer', () => {
    editor.setPosition({ block: 1, offset: 2 });
    const { styles } = lists();
    const needing = option(styles, 'heading:1');
    // heading-1 leaves strong off on purpose (ADR 0107): the note then offers Edit style.
    expect(needing.textContent).toBe('Heading 1 (strong left off)');
    expect(needing.disabled).toBe(false);

    styles.value = 'heading:1';
    styles.dispatchEvent(new Event('change'));
    expect(answered).toHaveBeenCalledWith(
      { type: 'set-heading', level: 1 },
      expect.objectContaining({
        ok: false,
        leftOff: { style: 'heading-1', mark: 'strong', from: 'heading-1' },
      }),
    );
    // The list shows what the block is, since nothing was changed.
    expect(styles.value).toBe('paragraph');
  });

  it('makes a heading of the block, and a paragraph of it again', () => {
    editor.setPosition({ block: 4, offset: 2 });
    const { styles } = lists();
    open(styles);
    styles.value = 'heading:2';
    styles.dispatchEvent(new Event('change'));
    expect(answered).toHaveBeenLastCalledWith({ type: 'set-heading', level: 2 }, { ok: true });
    expect(editor.getContext()).toMatchObject({ block: 'heading', level: 2 });
    expect(styles.value).toBe('heading:2');

    open(styles);
    styles.value = 'paragraph';
    styles.dispatchEvent(new Event('change'));
    expect(editor.getContext().block).toBe('paragraph');
    expect(styles.value).toBe('paragraph');
  });

  it('sets a style that is allowed, and the paragraph option takes it off again', () => {
    editor.setPosition({ block: 1, offset: 2 });
    const { styles } = lists();
    open(styles);
    styles.value = 'cover-meta';
    styles.dispatchEvent(new Event('change'));
    expect(answered).toHaveBeenCalledWith({ type: 'set-style', style: 'cover-meta' }, { ok: true });
    expect(editor.getContext().style).toBe('cover-meta');
    expect(styles.value).toBe('cover-meta');

    open(styles);
    styles.value = 'paragraph';
    styles.dispatchEvent(new Event('change'));
    expect(answered).toHaveBeenLastCalledWith({ type: 'set-paragraph' }, { ok: true });
    expect(editor.getContext().style).toBeUndefined();
    expect(styles.value).toBe('paragraph');
  });

  it('offers the table styles in a table cell', () => {
    editor.setPosition({ block: 3, offset: 0 });
    const values = open(lists().styles).map((o) => o.value);
    expect(values).toEqual(['', 'table', 'table-grid', 'glossary']);
  });
});

describe('the labels of styles', () => {
  it('are shown in place of the names, which stay the values and the commands', () => {
    const labelled = parseStylesheet(
      STYLES_TEXT.replace(
        '  cover-meta:\n    based-on: body',
        "  cover-meta:\n    label: 'Cover details'\n    based-on: body",
      )
        .replace(
          '  marker:\n    bold: true',
          "  marker:\n    label: 'Status marker'\n    bold: true",
        )
        .replace(
          '  table-grid:\n    based-on: table',
          "  table-grid:\n    label: 'Grid with lines'\n    based-on: table",
        ),
    ).stylesheet;
    const element = document.createElement('div');
    const bar = document.createElement('div');
    document.body.append(bar, element);
    const other = createStanzaEditor({
      element,
      stylesheet: labelled,
      document: parseDocument(TEXT).document,
    });
    try {
      const view = buildToolbar(bar, { editor: () => other, answered, ...hostCalls });
      const [styles] = bar.querySelectorAll('select');
      if (styles === undefined) throw new Error('No list.');
      const shown = (select: HTMLSelectElement): (string | null)[][] =>
        open(select).map((o) => [o.value, o.textContent]);

      other.setPosition({ block: 1, offset: 2 });
      expect(shown(styles)).toContainEqual(['cover-meta', 'Cover details']);

      expect(other.run({ type: 'set-style', style: 'cover-meta' as StyleName })).toEqual({
        ok: true,
      });
      expect(other.run({ type: 'toggle-character-style', style: 'marker' as StyleName })).toEqual({
        ok: true,
      });
      view.refresh();
      expect(describeContext(other.getContext())).toBe(
        'Paragraph | style: Cover details | Status marker',
      );

      other.setPosition({ block: 3, offset: 0 });
      expect(shown(styles)).toContainEqual(['table-grid', 'Table: Grid with lines']);
    } finally {
      other.destroy();
    }
  });
});

describe('the Aa menu (ADRs 0167, 0213)', () => {
  it('stands after Link, and lists the scripts and the character styles, each on or off', () => {
    editor.setPosition({ block: 1, offset: 2 });
    shown.refresh();
    const marks = [...toolbar.querySelectorAll<HTMLButtonElement>('[data-group="marks"] button')];
    expect(marks.map((b) => b.textContent).slice(-2)).toEqual(['Link', 'Aa ▾']);
    expect(button('More marks').title).toBe(
      'Subscript, superscript and the character styles of the stylesheet',
    );
    const entries = menuOf(toolbar, 'More marks');
    expect(entries.map(labelOf)).toEqual(['Subscript', 'Superscript', 'marker', 'muted']);
    expect(entries.map((item) => item.getAttribute('aria-checked'))).toEqual([
      'false',
      'false',
      'false',
      'false',
    ]);
  });

  it('applies a character style to the selection, and shows it on', () => {
    editor.setPosition({ block: 1, offset: 6 });
    editor.selectAt(editor.getPosition().block);
    shown.refresh();
    entry(menuOf(toolbar, 'More marks'), 'marker').click();
    expect(answered).toHaveBeenCalledWith(
      { type: 'toggle-character-style', style: 'marker' },
      expect.anything(),
    );
  });

  it('has the scripts alone when the stylesheet has no character styles', () => {
    editor.setStylesheet(
      parseStylesheet(
        STYLES_TEXT.replace(/character-styles:[\s\S]*?\n\ntable-styles:/u, 'table-styles:'),
      ).stylesheet,
    );
    shown.refresh();
    expect(menuOf(toolbar, 'More marks').map(labelOf)).toEqual(['Subscript', 'Superscript']);
  });
});

describe('the part of the bar for a table (ADR 0200)', () => {
  const TABLE = { block: 3, offset: 0 };
  const TEXT_BLOCK = { block: 1, offset: 2 };
  const group = (name: string): HTMLElement => {
    const found = toolbar.querySelector<HTMLElement>(`[data-group="${name}"]`);
    if (found === null) throw new Error(`No group ${name}.`);
    return found;
  };
  const go = (place: { block: number; offset: number }): void => {
    editor.setPosition(place);
    shown.refresh();
  };
  const shownGroups = (): string[] =>
    ['switch', 'lists', 'insert', 'table', 'app'].filter((name) => !group(name).hidden);
  const [text, part] = [0, 1].map((at) => (): HTMLButtonElement => {
    const found = group('switch').querySelectorAll('button')[at];
    if (found === undefined) throw new Error('No switch.');
    return found;
  }) as [() => HTMLButtonElement, () => HTMLButtonElement];

  it('takes the middle of the bar, and the ends stay', () => {
    go(TEXT_BLOCK);
    expect(shownGroups()).toEqual(['lists', 'insert', 'app']);
    go(TABLE);
    expect(shownGroups()).toEqual(['switch', 'table', 'app']);
    expect([...group('table').querySelectorAll('button')].map((each) => each.textContent)).toEqual([
      '+ Row below',
      '+ Column after',
      'Group row',
      'Footer row',
      '\u2212 Row',
      '\u2212 Column',
      '\u2212 Table',
    ]);
  });

  it('has a switch that names both, says which is shown, and leaves the cursor', () => {
    go(TABLE);
    expect(group('switch').getAttribute('aria-label')).toBe('Buttons for');
    expect([text(), part()].map((each) => [each.textContent, each.ariaPressed])).toEqual([
      ['Text', 'false'],
      ['Table', 'true'],
    ]);
    const before = editor.getPosition();
    text().click();
    expect(shownGroups()).toEqual(['switch', 'lists', 'insert', 'app']);
    expect([text().ariaPressed, part().ariaPressed]).toEqual(['true', 'false']);
    expect(editor.getPosition()).toEqual(before);
    part().click();
    expect(shownGroups()).toEqual(['switch', 'table', 'app']);
  });

  it('remembers the choice for the next table, and for the next session', () => {
    go(TABLE);
    text().click();
    go(TEXT_BLOCK);
    go(TABLE);
    expect(shownGroups()).toContain('lists');

    const bar = document.createElement('div');
    document.body.append(bar);
    let kept: readonly BarPart[] = ['table'];
    const built = buildToolbar(bar, {
      editor: () => editor,
      answered,
      ...hostCalls,
      textParts: () => kept,
      keepTextParts: (parts) => {
        kept = parts;
      },
    });
    built.refresh();
    expect(bar.querySelector<HTMLElement>('[data-group="table"]')?.hidden).toBe(true);
    bar.querySelectorAll<HTMLButtonElement>('[data-group="switch"] button')[1]?.click();
    expect(kept).toEqual([]);
    expect(parseTextParts(['table', 'other', 3])).toEqual(['table']);
    expect(parseTextParts(undefined)).toEqual([]);
  });

  it('stays for a list in a cell, and is not there for a form, which can be deleted from More', () => {
    editor.setDocument(
      parseDocument(
        '---\nkeimeno-format: 1\n---\n\n<!-- keimeno: #tb00000004 form="note" -->\n| Name | Fire |\n| --- | --- |\n| Size | 3 |\n',
      ).document,
    );
    go({ block: 0, offset: 0 });
    expect(editor.getContext().inTable).toBe(true);
    expect(shownGroups()).toEqual(['lists', 'insert', 'app']);
    entry(menuOf(toolbar, 'More actions'), 'Delete table').click();
    expect(answered).toHaveBeenCalledWith({ type: 'delete-table' }, { ok: true });
  });

  it('folds its buttons one by one after those of the document, adding and deleting a row last', () => {
    go(TABLE);
    const layOut = (width: number): void => {
      Object.defineProperty(toolbar, 'clientWidth', { configurable: true, get: () => width });
      Object.defineProperty(toolbar, 'scrollWidth', {
        configurable: true,
        get: () =>
          [...toolbar.querySelectorAll('button, select')].filter(
            (control) => control.closest('[hidden]') === null,
          ).length * 60,
      });
      shown.fit();
    };
    const buttons = (): (string | null)[] =>
      [...group('table').querySelectorAll('button')]
        .filter((each) => !each.hidden)
        .map((each) => each.textContent);
    // 1 + 5 + 2 + 7 + 3 + 1 controls: 19.
    layOut(16 * 60);
    expect(shownGroups()).toEqual(['switch', 'table']);
    expect(buttons()).toHaveLength(7);
    layOut(14 * 60);
    expect(buttons()).toEqual([
      '+ Row below',
      '+ Column after',
      'Group row',
      '\u2212 Row',
      '\u2212 Column',
    ]);
    expect(toolbar.classList.contains('tight')).toBe(false);
    const more = menuOf(toolbar, 'More actions').map(labelOf);
    expect(more).toEqual(expect.arrayContaining(['Footer row', 'Delete table']));
    expect(more).not.toContain('Delete row');
    layOut(11 * 60);
    expect(buttons()).toEqual(['+ Row below', '\u2212 Row']);
    layOut(60);
    expect(shownGroups()).toEqual(['switch']);
    expect(toolbar.classList.contains('tight')).toBe(true);
    expect(menuOf(toolbar, 'More actions').map(labelOf)).toContain('Add row below');
    layOut(2000);
    expect(buttons()).toHaveLength(7);
  });

  it('has a block list that names the style of the table, or what is selected', () => {
    go(TABLE);
    expect(lists().styles.selectedOptions[0]?.textContent).toBe('Table: default');
    editor.setDocument(
      parseDocument(
        '---\nkeimeno-format: 1\n---\n\n<!-- keimeno: #fg00000001 -->\n![A pump](p.png)\n\n<!-- keimeno: #vw00000001 -->\n```keimeno-view\ndata: risks\n```\n',
      ).document,
    );
    for (const [block, name] of ['Figure', 'Table of risks'].entries()) {
      go({ block, offset: 0 });
      expect(lists().styles.disabled).toBe(true);
      expect(lists().styles.selectedOptions[0]?.textContent).toBe(name);
    }
  });

  /** A page with a figure, a diagram and a view, selected by the place of its block. */
  const showBlocks = (): void => {
    editor.setDocument(
      parseDocument(
        '---\nkeimeno-format: 1\n---\n\n<!-- keimeno: #fg00000001 -->\n![A pump](p.png)\n\n<!-- keimeno: #dg00000001 alt="The flow" -->\n```mermaid\nflowchart LR\n```\n\n<!-- keimeno: #vw00000001 -->\n```keimeno-view\ndata: risks\n```\n',
      ).document,
    );
  };
  const FIGURE = { block: 0, offset: 0 };
  const DIAGRAM = { block: 1, offset: 0 };
  const VIEW = { block: 2, offset: 0 };
  const texts = (name: string): (string | null)[] =>
    [...group(name).querySelectorAll('button')].map((each) => each.textContent);

  it('is that of a figure or a diagram when one is selected, with its size on (B-500)', () => {
    showBlocks();
    go(FIGURE);
    expect(group('figure').hidden).toBe(false);
    expect([group('lists'), group('insert'), group('table')].every((each) => each.hidden)).toBe(
      true,
    );
    expect(part().textContent).toBe('Figure');
    expect(texts('figure')).toEqual(['Replace image…', 'Full width', 'Half width', 'Alt text…']);
    const [replace, full, half, alt] = group('figure').querySelectorAll('button');
    expect([full?.ariaPressed, half?.ariaPressed]).toEqual(['true', 'false']);
    expect(full?.disabled).toBe(false);
    half?.click();
    shown.refresh();
    expect(editor.getContext().figure).toMatchObject({ size: 'half', alt: 'A pump' });
    expect([full?.ariaPressed, half?.ariaPressed]).toEqual(['false', 'true']);
    replace?.click();
    expect(replaceImage).toHaveBeenCalledOnce();
    altText.mockClear();
    alt?.click();
    expect(altText).toHaveBeenCalledOnce();

    go(DIAGRAM);
    expect(part().textContent).toBe('Diagram');
    expect(group('figure').hidden).toBe(true);
    expect(texts('diagram')).toEqual(['Edit diagram…', 'Full width', 'Half width', 'Alt text…']);
    editDiagram.mockClear();
    group('diagram').querySelector('button')?.click();
    expect(editDiagram).toHaveBeenCalledOnce();
  });

  it('remembers the choice of Text for each kind on its own', () => {
    showBlocks();
    go(FIGURE);
    text().click();
    expect(group('figure').hidden).toBe(true);
    expect(group('insert').hidden).toBe(false);
    go(DIAGRAM);
    expect(group('diagram').hidden).toBe(false);
    go(FIGURE);
    expect(group('figure').hidden).toBe(true);
    expect(parseTextParts(['figure', 'diagram', 'view'])).toEqual(['figure', 'diagram', 'view']);
  });

  it('is that of a view when one is selected, as the host says what it can do (B-501)', () => {
    const run = vi.fn<(button: ViewButton) => void>();
    let label = 'Unlock';
    viewAction.mockImplementation((name) => ({
      ...(name === 'lock' ? { label } : {}),
      title: `About ${name}`,
      off: name === 'filter',
      run: () => {
        run(name);
      },
    }));
    showBlocks();
    go(VIEW);
    expect(part().textContent).toBe('Table');
    expect(texts('view')).toEqual(['Unlock', 'Columns…', 'Filter…', 'Sort…', 'Open data']);
    const buttons = [...group('view').querySelectorAll('button')];
    expect(buttons.map((each) => each.disabled)).toEqual([false, false, true, false, false]);
    expect(buttons[2]?.title).toBe('About filter');
    for (const each of buttons) each.click();
    expect(run.mock.calls.flat()).toEqual(['lock', 'columns', 'sort', 'data']);
    label = 'Lock';
    shown.refresh();
    expect(texts('view')[0]).toBe('Lock');
    expect(buttons[0]?.ariaLabel).toBe('Lock');

    // Folded, they are in More with the same names and reasons.
    Object.defineProperty(toolbar, 'clientWidth', { configurable: true, get: () => 60 });
    Object.defineProperty(toolbar, 'scrollWidth', { configurable: true, get: () => 600 });
    shown.fit();
    const folded = menuOf(toolbar, 'More actions');
    expect(folded.map(labelOf)).toEqual(expect.arrayContaining(['Lock', 'Columns…', 'Open data']));
    expect(entry(folded, 'Filter…').title).toContain('About filter');
    viewAction.mockImplementation(() => undefined);
  });
});
