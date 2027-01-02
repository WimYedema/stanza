// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PageTemplate, StyleName, Stylesheet } from '@stanza/core';
import { parseStylesheet, placeTitle, setBlock } from '@stanza/format';
import type { StylesWebviewMessage } from '../../shared/styles-protocol.js';
import { createCoverEditor, heightText, parseHeight, type CoverEditor } from './cover.js';

const BASE = `keimeno-format: 1
paragraph-styles:
  body: {}
  heading-1: {}
  heading-2: {}
  heading-3: {}
  heading-4: {}
  heading-5: {}
  heading-6: {}
  code: {}
  list-bulleted: {}
  list-numbered: {}
  cover-title: {}
table-styles:
  table: {}
page-templates:
  page:
    size: A4
`;

const LIST = `${BASE}    cover: []
`;

const ROWS = `${BASE}    cover:
      margins: { top: 36 }
      rows:
        - height: 100
          content:
            - image: 'assets/logo.png'
              width: 120
        - height: 2fr
          valign: bottom
          content:
            - style: cover-title
              text: '[Untitled](keimeno:title)'
        - height: 1fr
`;

const GRID = `${BASE}    cover:
      margins: { top: 36 }
      columns: [200, 1fr]
      rows: [60, 1fr, 40]
      areas:
        - 'logo address'
        - 'title title'
        - '. .'
      area:
        logo:
          content:
            - style: cover-title
              text: 'Logo'
        address:
          content: []
        title:
          valign: bottom
          content:
            - style: cover-title
              text: '[Untitled](keimeno:title)'
`;

let text = BASE;
let editor: CoverEditor;
const sent: StylesWebviewMessage[] = [];
const send = vi.fn((message: StylesWebviewMessage) => {
  sent.push(message);
});

const stylesheetOf = (source: string): Stylesheet => {
  const parsed = parseStylesheet(source);
  expect(parsed.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  return parsed.stylesheet;
};
const templateOf = (stylesheet: Stylesheet): PageTemplate => {
  const template = stylesheet.pageTemplates.get('page' as StyleName);
  if (template === undefined) throw new Error('No template.');
  return template;
};

/** Shows the text, as the panel does after the host sent it. */
function show(source: string): void {
  text = source;
  const stylesheet = stylesheetOf(source);
  editor.update('page', templateOf(stylesheet), stylesheet);
}

/** Applies what the editor sent last, as the host does, and shows the result. */
function applyLast(): void {
  const message = sent.at(-1);
  if (message?.type !== 'set-block') throw new Error('Nothing was sent.');
  const result = setBlock(text, message.path, message.source ?? undefined);
  if (!result.ok) throw new Error(result.message);
  show(result.text);
}

const buttonOf = (label: string, index = 0): HTMLButtonElement => {
  const found = [...editor.element.querySelectorAll('button')].filter(
    (button) => button.textContent === label || button.title === label,
  )[index];
  if (found === undefined) throw new Error(`No button ${label}.`);
  return found;
};
const change = (field: HTMLInputElement | HTMLSelectElement, value: string): void => {
  field.value = value;
  field.dispatchEvent(new Event('change'));
};
/** The kind of the cover, under More. */
const kind = (): HTMLSelectElement => {
  const select = editor.element.querySelector<HTMLSelectElement>('.cover-more select');
  if (select === null) throw new Error('No kind.');
  return select;
};
/** The answers to where the title shows, and the one that is chosen (ADR 0207). */
const place = (answer: string): HTMLInputElement => {
  const label = [...editor.element.querySelectorAll('.title-place')].find(
    (each) => each.textContent === answer,
  );
  const radio = label?.querySelector('input');
  if (radio === null || radio === undefined) throw new Error(`No answer ${answer}.`);
  return radio;
};
const chosen = (): string | undefined =>
  editor.element.querySelector('.title-place:has(input:checked)')?.textContent;

beforeEach(() => {
  sent.length = 0;
  editor = createCoverEditor(send);
  document.body.append(editor.element);
  show(BASE);
});
afterEach(() => {
  document.body.replaceChildren();
});

describe('parseHeight and heightText', () => {
  it('read points, shares and nothing, and write them back', () => {
    for (const [written, height] of [
      ['100', { kind: 'points', pt: 100 }],
      ['2.5fr', { kind: 'share', fr: 2.5 }],
      ['', { kind: 'auto' }],
    ] as const) {
      expect(parseHeight(written)).toEqual(height);
      expect(heightText(height)).toBe(written);
    }
    expect(parseHeight('tall')).toBeUndefined();
  });
});

describe('the cover editor', () => {
  it('makes rows of a list, and adds an entry to a row', () => {
    show(LIST);
    change(kind(), 'rows');
    expect(sent.at(-1)).toEqual({
      type: 'set-block',
      path: ['page-templates', 'page', 'cover'],
      source: 'rows:\n  - content: []',
    });
    applyLast();
    buttonOf('Add a paragraph').click();
    applyLast();
    expect(templateOf(stylesheetOf(text)).cover).toEqual({
      kind: 'rows',
      rows: [
        {
          height: { kind: 'auto' },
          valign: 'top',
          content: [{ kind: 'paragraph', text: [] }],
        },
      ],
    });
  });

  it('writes text with values as links, which the stylesheet reads as tokens', () => {
    show(LIST);
    buttonOf('Add a paragraph').click();
    applyLast();
    const field = editor.element.querySelector<HTMLElement>('.cover-entry .value-text');
    if (field === null) throw new Error('No text.');
    field.textContent = 'By [](keimeno:authors)';
    field.dispatchEvent(new Event('input'));
    expect(field.textContent).toBe('By Authors');
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    applyLast();
    const cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'list' && cover.entries[0]).toEqual({
      kind: 'paragraph',
      text: [
        { kind: 'text', text: 'By ' },
        { kind: 'token', token: 'authors', label: '' },
      ],
    });
  });

  it('changes a height, refuses one it cannot read, and keeps the focus where it was', () => {
    show(ROWS);
    const heights = [
      ...editor.element.querySelectorAll<HTMLInputElement>('.cover-row-box > .row input'),
    ].filter((input) => input.placeholder === 'grows');
    expect(heights.map((input) => input.value)).toEqual(['100', '2fr', '1fr']);
    const first = heights[0];
    if (first === undefined) throw new Error('No height.');
    first.focus();
    change(first, 'tall');
    expect(sent).toEqual([]);
    expect(editor.element.querySelector('.status')?.textContent).toContain('is not a height');
    change(first, '120');
    applyLast();
    // The panel is drawn again with the new model, and the focus is on the same field.
    const focused = document.activeElement;
    expect(focused instanceof HTMLInputElement && focused.value).toBe('120');
    expect(focused instanceof HTMLInputElement && focused.placeholder).toBe('grows');
    const cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'rows' && cover.rows[0]?.height).toEqual({ kind: 'points', pt: 120 });
  });

  it('moves and removes rows, and keeps the entries when a list becomes rows and back', () => {
    show(ROWS);
    buttonOf('Move the row down').click();
    applyLast();
    let cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'rows' && cover.rows.map((row) => row.height.kind)).toEqual([
      'share',
      'points',
      'share',
    ]);
    buttonOf('Remove the row', 2).click();
    applyLast();
    // Rows become a list only when the person says so, since the heights go (ADR 0096).
    const count = sent.length;
    change(kind(), 'list');
    expect(sent).toHaveLength(count);
    expect(kind().value).toBe('rows');
    expect(editor.element.querySelector('.confirm')?.textContent).toContain(
      'not the heights, alignment and backgrounds of the 2 rows',
    );
    buttonOf('Cancel').click();
    expect(editor.element.querySelector('.confirm')).toBeNull();
    change(kind(), 'list');
    buttonOf('Change').click();
    applyLast();
    cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'list' && cover.entries.map((entry) => entry.kind)).toEqual([
      'paragraph',
      'image',
    ]);
  });

  it('sets and clears the margins of the cover, and the width of an image', () => {
    show(ROWS);
    const margin = editor.element.querySelector<HTMLInputElement>('.cover-margins input');
    if (margin === null) throw new Error('No margin.');
    expect(margin.value).toBe('36');
    change(margin, '');
    applyLast();
    let cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'rows' && cover.margins).toBeUndefined();
    const width = [...editor.element.querySelectorAll<HTMLInputElement>('input')].find(
      (input) => input.placeholder === 'own size',
    );
    if (width === undefined) throw new Error('No width.');
    change(width, '');
    applyLast();
    cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'rows' && cover.rows[0]?.content[0]).toEqual({
      kind: 'image',
      path: 'assets/logo.png',
    });
  });

  it('offers the images of the project, and adds a table with the first table style', () => {
    editor.setImages(['assets/a.png', 'assets/b.jpg']);
    expect(
      [...editor.element.querySelectorAll('datalist option')].map((o) => o.textContent),
    ).toEqual(['assets/a.png', 'assets/b.jpg']);
    show(`${BASE}    title-block: []\n`);
    buttonOf('Add an image').click();
    applyLast();
    buttonOf('Add a table of labels and values').click();
    applyLast();
    buttonOf('Add a row of a label and a value').click();
    applyLast();
    expect(templateOf(stylesheetOf(text)).titleBlock).toEqual([
      { kind: 'image', path: 'assets/a.png' },
      { kind: 'table', style: 'table', rows: [{ label: 'Label', value: [] }] },
    ]);
  });

  it('sets and clears the background of a row from the color tokens (ADR 0093)', () => {
    show(
      ROWS.replace(
        'keimeno-format: 1\n',
        "keimeno-format: 1\ntokens:\n  colors:\n    band: '#17607F'\n",
      ),
    );
    const pick = (name: string | undefined): void => {
      editor.element.querySelector<HTMLButtonElement>('.cover-row-box .color-button')?.click();
      const options = [
        ...editor.element.querySelectorAll<HTMLButtonElement>('.cover-row-box .color-option'),
      ];
      expect(options.map((option) => option.dataset['color'])).toEqual([undefined, 'band']);
      options.find((option) => option.dataset['color'] === name)?.click();
    };
    pick('band');
    applyLast();
    let cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'rows' && cover.rows[0]?.background).toEqual({
      kind: 'token',
      name: 'band',
    });
    pick(undefined);
    applyLast();
    cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'rows' && cover.rows[0]?.background).toBeUndefined();
  });

  it('adds a new color for the background of a row in the same change (ADR 0205)', () => {
    show(ROWS);
    editor.element.querySelector<HTMLButtonElement>('.cover-row-box .color-button')?.click();
    editor.element.querySelector<HTMLButtonElement>('.color-action')?.click();
    const code = editor.element.querySelector<HTMLInputElement>('.color-code');
    const form = editor.element.querySelector<HTMLFormElement>('.color-form');
    if (code === null || form === null) throw new Error('No form.');
    code.value = '#17607F';
    const count = sent.length;
    form.requestSubmit();
    expect(sent).toHaveLength(count + 1);
    const message = sent.at(-1);
    if (message?.type !== 'set-block') throw new Error('Nothing was sent.');
    expect(message.color?.hex).toBe('#17607F');
    expect(message.source).toContain(`background: ${message.color?.name ?? '?'}`);
  });

  it('turns rows into a grid of one column, and that grid back into the same rows (ADR 0096)', () => {
    show(ROWS);
    const rows = templateOf(stylesheetOf(text)).cover;
    change(kind(), 'grid');
    applyLast();
    const grid = templateOf(stylesheetOf(text)).cover;
    expect(grid?.kind === 'grid' && grid.areas).toEqual([['row-1'], ['row-2'], ['row-3']]);
    expect(grid?.kind === 'grid' && grid.margins).toEqual({ topPt: 36 });
    expect(editor.element.querySelectorAll('.grid-area')).toHaveLength(3);
    change(kind(), 'rows');
    applyLast();
    expect(templateOf(stylesheetOf(text)).cover).toEqual(rows);
  });

  it('refuses to make rows of a grid of two columns, and makes a list of its entries', () => {
    show(GRID);
    const count = sent.length;
    change(kind(), 'rows');
    expect(sent).toHaveLength(count);
    expect(kind().value).toBe('grid');
    expect(editor.element.querySelector('.status')?.textContent).toContain('one column');
    change(kind(), 'list');
    buttonOf('Change').click();
    applyLast();
    const cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'list' && cover.entries.map((entry) => entry.kind)).toEqual([
      'paragraph',
      'paragraph',
    ]);
  });

  it('makes, joins and clears areas of cells that the preview gives, and selects the new area', () => {
    const selected = vi.fn();
    document.body.replaceChildren();
    editor = createCoverEditor(send, selected);
    document.body.append(editor.element);
    show(GRID);
    editor.cells({ row: 2, column: 0, rowSpan: 1, columnSpan: 1 }, { kind: 'new' });
    applyLast();
    let cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'grid' && cover.areas[2]).toEqual(['area-1', '.']);
    expect(selected).toHaveBeenLastCalledWith('area-1');
    expect(editor.element.querySelector('.grid-area.selected')?.getAttribute('data-area')).toBe(
      'area-1',
    );
    editor.cells({ row: 2, column: 1, rowSpan: 1, columnSpan: 1 }, { kind: 'add', name: 'area-1' });
    applyLast();
    cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'grid' && cover.areas[2]).toEqual(['area-1', 'area-1']);
    editor.cells({ row: 0, column: 1, rowSpan: 1, columnSpan: 1 }, { kind: 'clear' });
    applyLast();
    cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'grid' && Object.keys(cover.area)).toEqual(['logo', 'title', 'area-1']);
    const count = sent.length;
    // The logo and a cell two rows below it are no rectangle: refused, and nothing is sent.
    editor.cells({ row: 2, column: 0, rowSpan: 1, columnSpan: 1 }, { kind: 'add', name: 'logo' });
    expect(sent).toHaveLength(count);
    expect(editor.element.querySelector('.status')?.textContent).toContain('not a rectangle');
    editor.cells({ row: 1, column: 1, rowSpan: 1, columnSpan: 1 }, { kind: 'new' });
    expect(sent).toHaveLength(count + 1);
  });

  it('keeps a change when another follows it in the same panel', () => {
    show(ROWS);
    const style = editor.element.querySelectorAll<HTMLSelectElement>('.cover-entry select')[0];
    if (style === undefined) throw new Error('No style.');
    change(style, 'cover-title');
    applyLast();
    const width = editor.element.querySelector<HTMLInputElement>('.cover-entry input[type=number]');
    if (width === null) throw new Error('No width.');
    change(width, '90');
    applyLast();
    const cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'rows' && cover.rows[0]?.content[0]).toEqual({
      kind: 'image',
      path: 'assets/logo.png',
      widthPt: 90,
      style: 'cover-title',
    });
  });

  it('changes and removes columns, and renames an area to a free name', () => {
    show(GRID);
    const width = editor.element.querySelector<HTMLInputElement>('.grid-sizes input');
    if (width === null) throw new Error('No width.');
    change(width, '180');
    applyLast();
    change(width, 'wide');
    expect(editor.element.querySelector('.status')?.textContent).toContain('is not a size');
    buttonOf('Remove the column, and the areas that are only in it', 1).click();
    applyLast();
    let cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'grid' && cover.columns).toEqual([{ kind: 'points', pt: 180 }]);
    expect(cover?.kind === 'grid' && Object.keys(cover.area)).toEqual(['logo', 'title']);
    const name = editor.element.querySelector<HTMLInputElement>('.grid-area-name');
    if (name === null) throw new Error('No name.');
    change(name, 'title');
    expect(editor.element.querySelector('.status')?.textContent).toContain('already');
    change(name, 'mark');
    applyLast();
    cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'grid' && cover.areas[0]).toEqual(['mark']);
  });

  it('starts a cover from a preset, and asks first when there is a cover (ADR 0100)', () => {
    const presetChoice = (): HTMLSelectElement => {
      const found = [...editor.element.querySelectorAll('select')].find(
        (select) => select.title === 'Start the cover from a preset, which you then change',
      );
      if (found === undefined) throw new Error('No presets.');
      return found;
    };
    show(ROWS);
    change(presetChoice(), 'band');
    buttonOf('Replace').click();
    expect(sent.at(-1)).toEqual({ type: 'apply-preset', template: 'page', preset: 'band' });
    expect(editor.element.textContent).toContain(
      'A property that the project does not declare yet is marked below',
    );
    const count = sent.length;
    change(presetChoice(), 'classic');
    expect(sent).toHaveLength(count);
    expect(editor.element.querySelector('.confirm')?.textContent).toContain(
      '"Classic, centered" replaces the cover.',
    );
    buttonOf('Replace').click();
    expect(sent.at(-1)).toEqual({ type: 'apply-preset', template: 'page', preset: 'classic' });
  });

  it('asks where the title shows, and adds what an answer needs at once (ADR 0207)', () => {
    expect(chosen()).toBe('Nowhere');
    expect(editor.element.textContent).toContain('Readers do not see the title on a page');
    place('At the top of the first page').click();
    const block = { type: 'place-title', template: 'page', cover: false, titleBlock: true };
    expect(sent).toEqual([block]);
    const added = placeTitle(text, 'page', { cover: false, titleBlock: true });
    if (!added.ok) throw new Error(added.message);
    show(added.text);
    expect(chosen()).toBe('At the top of the first page');
    editor.addCover();
    expect(sent.at(-1)).toEqual({ ...block, cover: true });
  });

  it('asks before an answer removes what was made, and goes back with Cancel (ADR 0207)', () => {
    show(ROWS);
    expect(chosen()).toBe('On a cover page');
    place('At the top of the first page').click();
    expect(sent).toEqual([]);
    expect(editor.element.querySelector('.confirm')?.textContent).toContain(
      'This removes the cover page with its 2 entries.',
    );
    buttonOf('Cancel').click();
    expect(chosen()).toBe('On a cover page');
    expect(editor.element.querySelector('.confirm')).toBeNull();
    // Going on to an answer that removes nothing needs no question.
    place('Nowhere').click();
    place('On both').click();
    expect(editor.element.querySelector('.confirm')).toBeNull();
    expect(sent).toEqual([
      { type: 'place-title', template: 'page', cover: true, titleBlock: true },
    ]);
    place('Nowhere').click();
    buttonOf('Remove').click();
    expect(sent.at(-1)).toEqual({
      type: 'place-title',
      template: 'page',
      cover: false,
      titleBlock: false,
    });
  });

  it('draws the stylesheet again after a refusal', () => {
    show(ROWS);
    buttonOf('Remove the row').click();
    expect(editor.element.querySelectorAll('.cover-row-box')).toHaveLength(2);
    editor.reset();
    expect(editor.element.querySelectorAll('.cover-row-box')).toHaveLength(3);
  });

  it('sets and clears the background image of the cover, kept when rows become a grid (ADR 0097)', () => {
    show(ROWS);
    const field = [
      ...editor.element.querySelectorAll<HTMLInputElement>('.cover-margins input'),
    ].find((input) => input.placeholder === 'none');
    if (field === undefined) throw new Error('No background image.');
    change(field, 'assets/cover.png');
    applyLast();
    let cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'rows' && cover.backgroundImage).toBe('assets/cover.png');
    change(kind(), 'grid');
    applyLast();
    cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'grid' && cover.backgroundImage).toBe('assets/cover.png');
    const again = [
      ...editor.element.querySelectorAll<HTMLInputElement>('.cover-margins input'),
    ].find((input) => input.placeholder === 'none');
    if (again === undefined) throw new Error('No background image.');
    change(again, '');
    applyLast();
    cover = templateOf(stylesheetOf(text)).cover;
    expect(cover?.kind === 'grid' && cover.backgroundImage).toBeUndefined();
  });
});
