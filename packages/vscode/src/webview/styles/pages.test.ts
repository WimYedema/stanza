// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseStylesheet } from '@stanza/format';
import type { StylesWebviewMessage } from '../../shared/styles-protocol.js';
import { entriesOf, type Entry } from './families.js';
import { putCaret } from '../shared/dom.js';
import type { CoverPreview, GridHandlers } from './cover-preview.js';
import { createPagePanel, type PagePanel } from './pages.js';

const stylesheet = parseStylesheet(`keimeno-format: 1
paragraph-styles:
  body: {}
  header-footer:
    based-on: body
page-templates:
  page:
    size: A4
    margins: { top: 54, right: 90 }
    header:
      style: header-footer
      left: '[](keimeno:title)'
      right: 'Page [1](keimeno:page) of [1](keimeno:pages)'
  plain:
    size: Letter
`).stylesheet;

const entry = (kind: Entry['kind'], name: string): Entry => {
  const found = entriesOf(stylesheet).find(
    (candidate) => candidate.kind === kind && candidate.name === name,
  );
  if (found === undefined) throw new Error(`No entry ${name}.`);
  return found;
};

let root: HTMLElement;
let panel: PagePanel;
const send = vi.fn<(message: StylesWebviewMessage) => void>();

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  send.mockClear();
  panel = createPagePanel({ root, send });
  panel.show(entry('page-part', 'pages'), stylesheet);
});
afterEach(() => {
  document.body.replaceChildren();
});

/** The row of a group with a title, such as the Left slot of the Header. */
function rowOf(group: string, title: string): HTMLElement {
  const summary = [...root.querySelectorAll('summary')].find((s) => s.textContent === group);
  const found = [...(summary?.parentElement?.querySelectorAll('.row') ?? [])].find(
    (r) => r.querySelector('.title')?.textContent === title,
  );
  if (found === undefined) throw new Error(`No row ${title} in ${group}.`);
  return found as HTMLElement;
}
const inputOf = (group: string, title: string): HTMLInputElement => {
  const found = rowOf(group, title).querySelector('input');
  if (found === null) throw new Error('No input.');
  return found;
};
const selectOf = (group: string, title: string): HTMLSelectElement => {
  const found = rowOf(group, title).querySelector('select');
  if (found === null) throw new Error('No select.');
  return found;
};
const change = (field: HTMLInputElement | HTMLSelectElement, value: string): void => {
  field.value = value;
  field.dispatchEvent(new Event('change'));
};
const textOf = (group: string, title: string): HTMLElement => {
  const found = rowOf(group, title).querySelector<HTMLElement>('.value-text');
  if (found === null) throw new Error('No text.');
  return found;
};
/** Types a whole text in the place of what is there, and leaves it with Enter. */
const type = (field: HTMLElement, value: string): void => {
  field.textContent = value;
  field.dispatchEvent(new Event('input'));
  field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
};
const press = (within: HTMLElement, label: string): void => {
  const found = [...within.querySelectorAll('button')].find((b) => b.textContent === label);
  if (found === undefined) throw new Error(`No button ${label}.`);
  found.click();
};
const status = (): string => root.querySelector('.status')?.textContent ?? '';

describe('the page panel', () => {
  it('shows only for a part of the page layout, and only what that part has (ADR 0207)', () => {
    expect(panel.show(entry('paragraph-style', 'body'), stylesheet)).toBe(false);
    expect(root.hidden).toBe(true);
    expect(panel.show(entry('page-part', 'title'), stylesheet)).toBe(true);
    expect(root.hidden).toBe(false);
    const shown = (title: string): boolean =>
      [...root.querySelectorAll('summary')].some(
        (summary) => summary.textContent === title && summary.closest('[hidden]') === null,
      );
    const question = root.querySelector('.title-places');
    expect(question?.closest('[hidden]')).toBeNull();
    expect(shown('Header')).toBe(false);
    panel.show(entry('page-part', 'pages'), stylesheet);
    expect(question?.closest('[hidden]')).not.toBeNull();
    expect(shown('Header')).toBe(true);
  });

  it('starts on the default layout, offers the others, and starts on that of a document', () => {
    const layout = root.querySelector<HTMLSelectElement>('.layout-box select');
    if (layout === null) throw new Error('No layout.');
    expect([...layout.options].map((option) => option.textContent)).toEqual([
      'page (default)',
      'plain',
    ]);
    expect(layout.value).toBe('page');
    change(layout, 'plain');
    expect(selectOf('Page', 'Size').value).toBe('Letter');
    panel.setDocumentLayout('page', 'memo.k.md');
    expect(layout.value).toBe('page');
    expect(root.querySelector('.layout-box')?.textContent).toContain('memo.k.md uses it.');
    change(layout, 'plain');
    expect(root.querySelector('.layout-box')?.textContent).not.toContain('memo.k.md');
  });

  it('shows the checks of the layout in hand, and not those of another (B-480)', () => {
    const checks = [
      {
        severity: 'warning',
        code: 'no-title-matter',
        message: 'Shows no title.',
        path: 'page-templates.plain',
      },
    ] as const;
    panel.show(entry('page-part', 'pages'), stylesheet, checks);
    const box = root.querySelector<HTMLElement>('.style-checks');
    expect(box?.hidden).toBe(true);
    const layout = root.querySelector<HTMLSelectElement>('.layout-box select');
    if (layout === null) throw new Error('No layout.');
    change(layout, 'plain');
    expect(box?.hidden).toBe(false);
    expect(box?.textContent).toContain('Shows no title.');
    // The Title part asks where the title shows, and says it there in its own words (ADR 0207).
    panel.show(entry('page-part', 'title'), stylesheet, checks);
    expect(box?.hidden).toBe(true);
    expect(root.querySelector('.title-places')?.textContent).toContain(
      'Readers do not see the title on a page',
    );
  });

  it('shows the size, the margins and the slots of the template', () => {
    expect(selectOf('Page', 'Size').value).toBe('A4');
    expect(inputOf('Margins', 'Top').value).toBe('54');
    expect(inputOf('Margins', 'Left').value).toBe('72');
    expect(selectOf('Header', 'Style').value).toBe('header-footer');
    expect(textOf('Header', 'Left').textContent).toBe('Title');
    expect(textOf('Header', 'Center').textContent).toBe('');
    expect(textOf('Header', 'Right').textContent).toBe('Page Page number of Number of pages');
    const layout = root.querySelector<HTMLSelectElement>('.layout-box select');
    if (layout === null) throw new Error('No layout.');
    change(layout, 'plain');
    expect(selectOf('Page', 'Size').value).toBe('Letter');
    expect(textOf('Header', 'Left').textContent).toBe('');
    expect(selectOf('Header', 'Style').value).toBe('');
  });

  it('sets the size', () => {
    change(selectOf('Page', 'Size'), 'Letter');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['page-templates', 'page', 'size'],
      value: 'Letter',
    });
  });

  it('sets one margin, and takes it off when it is emptied', () => {
    change(inputOf('Margins', 'Bottom'), '36');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['page-templates', 'page', 'margins', 'bottom'],
      value: 36,
    });
    change(inputOf('Margins', 'Top'), '');
    expect(send).toHaveBeenLastCalledWith({
      type: 'unset',
      path: ['page-templates', 'page', 'margins', 'top'],
    });
  });

  it('sets a slot as text, and takes it off when it is emptied', () => {
    type(textOf('Footer', 'Center'), 'Confidential');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['page-templates', 'page', 'footer', 'center'],
      value: 'Confidential',
    });
    type(textOf('Header', 'Left'), '');
    expect(send).toHaveBeenLastCalledWith({
      type: 'unset',
      path: ['page-templates', 'page', 'header', 'left'],
    });
  });

  it('sets the style of a line, or takes it off for the body', () => {
    change(selectOf('Footer', 'Style'), 'header-footer');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['page-templates', 'page', 'footer', 'style'],
      value: 'header-footer',
    });
    change(selectOf('Header', 'Style'), '');
    expect(send).toHaveBeenLastCalledWith({
      type: 'unset',
      path: ['page-templates', 'page', 'header', 'style'],
    });
  });

  it('inserts a value at the cursor of a slot', () => {
    const slot = textOf('Footer', 'Right');
    slot.textContent = 'Page  of';
    slot.focus();
    putCaret(slot, 5);
    press(rowOf('Footer', 'Right'), 'Insert');
    press(rowOf('Footer', 'Right'), 'Page number');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['page-templates', 'page', 'footer', 'right'],
      value: 'Page [1](keimeno:page) of',
    });
    press(rowOf('Footer', 'Left'), 'Insert');
    press(rowOf('Footer', 'Left'), 'Title');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['page-templates', 'page', 'footer', 'left'],
      value: '[](keimeno:title)',
    });
  });

  it('declares a new property with the text that shows it, and one that is not declared (ADR 0206)', () => {
    panel.setProperties({ listed: true, fields: [{ name: 'client', label: 'Client' }] });
    const line = rowOf('Footer', 'Left');
    press(line, 'Insert');
    press(line, 'New property…');
    const name = line.querySelector('input');
    if (name === null) throw new Error('No name.');
    name.value = 'Cost center';
    press(line, 'Add and insert');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['page-templates', 'page', 'footer', 'left'],
      value: '[](keimeno:field:cost-center)',
      property: { name: 'cost-center', label: 'Cost center' },
    });
    expect(line.textContent).not.toContain('does not declare');
    // A refusal takes the property back.
    panel.refused('No.');
    type(textOf('Footer', 'Left'), '[](keimeno:field:cost-center)');
    expect(send.mock.lastCall?.[0]).not.toHaveProperty('property');
    press(line, 'Declare it');
    expect(send).toHaveBeenLastCalledWith({
      type: 'declare-property',
      property: { name: 'cost-center', label: 'Cost center' },
    });
  });

  it('goes to the text of a line that is clicked in the preview, and marks it there', () => {
    let handlers: GridHandlers | undefined;
    const mark = vi.fn();
    const preview: CoverPreview = {
      show: vi.fn(),
      setImages: vi.fn(),
      setEditing: (next) => {
        handlers = next;
      },
      select: vi.fn(),
      mark,
      measure: vi.fn(),
    };
    root.replaceChildren();
    panel = createPagePanel({ root, send, preview });
    panel.show(entry('page-part', 'pages'), stylesheet);
    handlers?.line?.({ target: 'header', index: 2 });
    expect(document.activeElement).toBe(textOf('Header', 'Right'));
    expect(mark).toHaveBeenLastCalledWith({ target: 'header', index: 2 });
    inputOf('Margins', 'Top').focus();
    expect(mark).toHaveBeenLastCalledWith(undefined);
  });

  it('shows the reason a change was refused, and the stylesheet as it is', () => {
    inputOf('Margins', 'Top').value = '-5';
    panel.refused('The change would make the stylesheet invalid.');
    expect(status()).toBe('The change would make the stylesheet invalid.');
    expect(inputOf('Margins', 'Top').value).toBe('54');
  });

  it('sets the distance of the header from the edge, and clears it to the default (ADR 0095)', () => {
    const distance = inputOf('Header', 'Distance');
    expect(distance.value).toBe('');
    expect(distance.placeholder).toBe('35.4');
    change(distance, '20');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['page-templates', 'page', 'header', 'distance'],
      value: 20,
    });
    change(distance, '');
    expect(send).toHaveBeenLastCalledWith({
      type: 'unset',
      path: ['page-templates', 'page', 'header', 'distance'],
    });
  });

  it('asks before a header grid becomes slots, which cannot hold its areas (ADR 0096)', () => {
    const withGrid = parseStylesheet(`keimeno-format: 1
paragraph-styles:
  body: {}
page-templates:
  page:
    size: A4
    header:
      columns: [1fr]
      areas: ['mark']
      area:
        mark:
          content: []
`).stylesheet;
    const part = entriesOf(withGrid).find(
      (each) => each.kind === 'page-part' && each.name === 'pages',
    );
    if (part === undefined) throw new Error('No part.');
    panel.show(part, withGrid);
    const kind = selectOf('Header', 'Kind');
    expect(kind.value).toBe('grid');
    send.mockClear();
    change(kind, 'slots');
    expect(send).not.toHaveBeenCalled();
    expect(kind.value).toBe('grid');
    const box = root.querySelector('.confirm');
    expect(box?.textContent).toContain('the 1 area of the grid and their entries are removed');
    [...(box?.querySelectorAll('button') ?? [])].find((b) => b.textContent === 'Change')?.click();
    expect(send).toHaveBeenCalledWith({
      type: 'set-block',
      path: ['page-templates', 'page', 'header'],
      source: null,
    });
  });

  it('tells the preview what the field with the cursor sizes, and nothing when it leaves', () => {
    const measured: unknown[] = [];
    document.body.replaceChildren();
    root = document.createElement('div');
    document.body.append(root);
    panel = createPagePanel({
      root,
      send,
      preview: {
        show: () => undefined,
        setImages: () => undefined,
        setEditing: () => undefined,
        select: () => undefined,
        mark: vi.fn(),
        measure: (measure) => measured.push(measure),
      },
    });
    panel.show(entry('page-part', 'pages'), stylesheet);
    const left = inputOf('Margins', 'Left');
    left.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(measured.at(-1)).toEqual({ target: 'body', what: 'margin', side: 'left' });
    inputOf('Header', 'Distance').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(measured.at(-1)).toEqual({ target: 'header', what: 'distance' });
    selectOf('Header', 'Style').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(measured.at(-1)).toBeUndefined();
    left.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    expect(measured.at(-1)).toBeUndefined();
  });
});

describe('adding, renaming and removing a layout (ADR 0217)', () => {
  const tools = (): HTMLElement => {
    const found = root.querySelector<HTMLElement>('.layout-tools');
    if (found === null) throw new Error('No tools.');
    return found;
  };
  const submit = (name: string): void => {
    const input = tools().querySelector('input');
    const form = tools().querySelector('form');
    if (input === null || form === null) throw new Error('No form.');
    input.value = name;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
  };
  const said = (): string => tools().querySelector('.status')?.textContent ?? '';
  const picker = (): string =>
    root.querySelector<HTMLSelectElement>('.layout-box select')?.value ?? '';
  const withLayouts = (names: readonly string[]) =>
    parseStylesheet(
      `keimeno-format: 1\nparagraph-styles:\n  body: {}\npage-templates:\n${names.map((name) => `  ${name}: {}\n`).join('')}`,
    ).stylesheet;
  const layouts = {
    fallback: 'page',
    used: { page: 3 },
    named: { page: 2 },
    stays: { page: 'These documents use it.' },
  };

  it('adds a copy of the layout shown, and shows it once it is there', () => {
    press(tools(), 'New…');
    submit('Board report');
    expect(send).toHaveBeenCalledWith({ type: 'add-layout', name: 'board-report', from: 'page' });
    panel.show(entry('page-part', 'pages'), withLayouts(['page', 'board-report', 'plain']));
    expect(picker()).toBe('board-report');
    expect(tools().querySelector('form')).toBeNull();
  });

  it('asks the host for a Word template, and shows the layout that it made (B-527)', () => {
    press(tools(), 'Import from Word…');
    expect(send).toHaveBeenCalledWith({ type: 'import-cover' });
    panel.setDocumentLayout('report');
    panel.show(entry('page-part', 'pages'), withLayouts(['page', 'report']));
    expect(picker()).toBe('report');
    expect(root.querySelector('.layout-box')?.textContent).not.toContain('uses it.');
  });

  it('refuses a name that is taken, and one without a letter or digit', () => {
    press(tools(), 'New…');
    submit('plain');
    expect(said()).toBe('There is a layout plain already.');
    submit('!');
    expect(said()).toBe('Write a name, such as letter or report.');
    expect(send).not.toHaveBeenCalled();
  });

  it('says what changes with a new name, and why the host refused it', () => {
    panel.setLayouts(layouts);
    press(tools(), 'Rename…');
    expect(tools().querySelector('.hint')?.textContent).toBe(
      '2 documents and the default in keimeno.yaml change with it. All files that change are saved.',
    );
    submit('letter');
    expect(send).toHaveBeenCalledWith({ type: 'rename-layout', name: 'page', to: 'letter' });
    panel.refused('a.k.md has changes that are not saved.');
    expect(said()).toBe('a.k.md has changes that are not saved.');
    submit('letter');
    panel.show(entry('page-part', 'pages'), withLayouts(['letter', 'plain']));
    expect(picker()).toBe('letter');
  });

  it('says why a layout stays, and asks before it removes one', () => {
    panel.setLayouts(layouts);
    press(tools(), 'Remove…');
    expect(tools().querySelector('.hint')?.textContent).toBe('These documents use it.');
    panel.choose('plain');
    expect(tools().querySelector('.hint')).toBeNull();
    expect(root.querySelector('.layout-box')?.textContent).toContain('No document uses it yet.');
    press(tools(), 'Remove…');
    expect(send).not.toHaveBeenCalled();
    press(tools(), 'Remove');
    expect(send).toHaveBeenCalledWith({ type: 'remove-layout', name: 'plain' });
  });
});
