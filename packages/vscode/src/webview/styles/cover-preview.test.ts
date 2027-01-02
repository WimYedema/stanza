// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StyleName } from '@stanza/core';
import { parseStylesheet } from '@stanza/format';
import { createCoverPreview, sampleMeta, type CoverPreview } from './cover-preview.js';

const RESERVED = [
  'body',
  'heading-1',
  'heading-2',
  'heading-3',
  'heading-4',
  'heading-5',
  'heading-6',
  'code',
  'list-bulleted',
  'list-numbered',
]
  .map((name) => `  ${name}: {}`)
  .join('\n');

const stylesheet = parseStylesheet(
  [
    'keimeno-format: 1',
    'paragraph-styles:',
    RESERVED,
    'table-styles:',
    '  table: {}',
    'page-templates:',
    '  page:',
    '    size: Letter',
    '    margins: { top: 50, right: 60, bottom: 70, left: 80 }',
    '    cover:',
    "      - text: '[Untitled](keimeno:title) for [](keimeno:field:client)'",
    '    title-block:',
    '      - image: assets/logo.png',
    "      - text: '[](keimeno:authors)'",
    '  bare:',
    '    size: A4',
    '',
  ].join('\n'),
).stylesheet;
const template = (name: string) => stylesheet.pageTemplates.get(name as StyleName);

let preview: CoverPreview;
const elements = {
  root: document.createElement('div'),
  cover: document.createElement('div'),
  first: document.createElement('div'),
  titleBlock: document.createElement('div'),
};

beforeEach(() => {
  elements.first.append(elements.titleBlock);
  elements.root.append(elements.cover, elements.first);
  document.body.append(elements.root);
  preview = createCoverPreview(elements);
});
afterEach(() => {
  document.body.replaceChildren();
});

describe('sampleMeta', () => {
  it('has sample values, and the name of each field the template shows', () => {
    const page = template('page');
    if (page === undefined) throw new Error('No template.');
    expect(sampleMeta(page)).toEqual({
      title: 'Title of the document',
      authors: ['First Author', 'Second Author'],
      classification: 'Internal',
      fields: { client: '‹client›' },
    });
  });
});

describe('the cover preview', () => {
  it('draws the cover on a sheet of the page size with the margins of the page', () => {
    preview.show(template('page'), stylesheet);
    expect(elements.root.hidden).toBe(false);
    expect(elements.cover.textContent).toBe('Title of the document for ‹client›');
    expect(elements.cover.style.width).toBe('612pt');
    expect(elements.cover.style.padding).toBe('50pt 60pt 70pt 80pt');
    expect(elements.cover.classList.contains('stanza-document')).toBe(true);
  });

  it('draws the title block on the top of the first page, with its images once they are known', () => {
    preview.show(template('page'), stylesheet);
    expect(elements.first.hidden).toBe(false);
    expect(elements.titleBlock.textContent).toBe('[assets/logo.png]First Author, Second Author');
    preview.setImages(new Map([['assets/logo.png', 'data:image/png;base64,iVA=']]));
    expect(elements.titleBlock.querySelector('img')?.getAttribute('src')).toBe(
      'data:image/png;base64,iVA=',
    );
  });

  it('is hidden for a template without a cover or title block, and for none', () => {
    preview.show(template('bare'), stylesheet);
    expect(elements.root.hidden).toBe(true);
    preview.show(template('page'), stylesheet);
    preview.show(undefined, stylesheet);
    expect(elements.root.hidden).toBe(true);
  });
});

describe('the preview of the Title part (ADR 0207)', () => {
  it('shows the cover beside the first page, and offers a cover where there is none', () => {
    const noCover = document.createElement('div');
    const addCover = vi.fn();
    preview = createCoverPreview({ ...elements, noCover });
    preview.setEditing({ cells: vi.fn(), select: vi.fn(), addCover });
    preview.show(template('page'), stylesheet, 'title');
    expect([elements.cover.hidden, elements.first.hidden, noCover.hidden]).toEqual([
      false,
      false,
      true,
    ]);
    preview.show(template('bare'), stylesheet, 'title');
    expect([elements.cover.hidden, elements.first.hidden, noCover.hidden]).toEqual([
      true,
      false,
      false,
    ]);
    noCover.querySelector('button')?.click();
    expect(addCover).toHaveBeenCalledOnce();
  });

  it('makes two pages fit in the width, and puts them one under the other in a narrow one', () => {
    const width = vi.spyOn(elements.root, 'clientWidth', 'get');
    width.mockReturnValue(900);
    preview.show(template('page'), stylesheet, 'title');
    expect(elements.root.style.getPropertyValue('--page-zoom')).toBe('0.5');
    expect(elements.root.classList.contains('stacked')).toBe(false);
    width.mockReturnValue(500);
    preview.show(template('page'), stylesheet, 'title');
    expect(elements.root.classList.contains('stacked')).toBe(true);
    preview.show(template('page'), stylesheet, 'pages');
    expect(elements.root.style.getPropertyValue('--page-zoom')).toBe('');
    width.mockRestore();
  });
});

describe('the preview of grids while they are edited (ADR 0096)', () => {
  const grids = parseStylesheet(
    [
      'keimeno-format: 1',
      'paragraph-styles:',
      RESERVED,
      'table-styles:',
      '  table: {}',
      'page-templates:',
      '  page:',
      '    size: A4',
      '    header:',
      '      distance: 20',
      '      columns: [1fr, 1fr]',
      "      areas: ['mark .']",
      '      area:',
      '        mark:',
      '          content: []',
      '    cover:',
      '      columns: [100, 1fr]',
      '      rows: [50, 1fr]',
      "      areas: ['logo .', 'title title']",
      '      area:',
      '        logo:',
      '          content: []',
      '        title:',
      '          content: []',
      '',
    ].join('\n'),
  ).stylesheet;

  it('draws empty grids with their cells and areas, and tells which target a drag was on', () => {
    const header = document.createElement('div');
    const bar = document.createElement('div');
    elements.first.append(header);
    elements.root.append(bar);
    preview = createCoverPreview({ ...elements, header, bar });
    const done: unknown[] = [];
    preview.setEditing({
      cells: (target, range, action) => done.push([target, range, action]),
      select: (target, name) => done.push([target, name]),
      addCover: () => done.push('add'),
    });
    const page = grids.pageTemplates.get('page' as StyleName);
    preview.show(page, grids, 'title');
    expect(elements.cover.hidden).toBe(false);
    expect(elements.first.hidden).toBe(false);
    expect(bar.textContent).toContain('Drag across cells');
    expect(elements.cover.querySelectorAll('.grid-cell')).toHaveLength(4);
    expect(
      [...elements.cover.querySelectorAll('.grid-label')].map((label) => label.textContent),
    ).toEqual(['logo', 'title']);
    preview.select('cover', 'title');
    expect(elements.cover.querySelector('.grid-frame.selected')?.getAttribute('data-area')).toBe(
      'title',
    );
    // The Pages part: a whole page, with the header grid at its distance, and no cover.
    preview.show(page, grids, 'pages');
    expect(elements.cover.hidden).toBe(true);
    expect(elements.first.hidden).toBe(false);
    expect(header.style.top).toBe('20pt');
    expect(header.querySelectorAll('.grid-cell')).toHaveLength(2);
    const cell = header.querySelector<HTMLElement>('.grid-cell[data-column="1"]');
    cell?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    [...bar.querySelectorAll('button')]
      .find((button) => button.textContent === 'New area')
      ?.click();
    // A click on an empty cell selects no area, and the action names the header.
    expect(done).toEqual([
      ['header', undefined],
      ['header', { row: 0, column: 1, rowSpan: 1, columnSpan: 1 }, { kind: 'new' }],
    ]);
  });
});

describe('the background image of the cover (ADR 0097)', () => {
  it('fills the cover sheet, stretched, once the image is known', () => {
    const sheet = parseStylesheet(
      [
        'keimeno-format: 1',
        'paragraph-styles:',
        RESERVED,
        'table-styles:',
        '  table: {}',
        'page-templates:',
        '  page:',
        '    size: A4',
        '    cover:',
        '      background-image: assets/cover.png',
        '      rows:',
        "        - content: [{ text: '[Untitled](keimeno:title)' }]",
        '',
      ].join('\n'),
    ).stylesheet;
    preview.show(sheet.pageTemplates.get('page' as StyleName), sheet);
    expect(elements.cover.style.backgroundImage).toBe('');
    preview.setImages(new Map([['assets/cover.png', 'data:image/png;base64,iVA=']]));
    expect(elements.cover.style.backgroundImage).toContain('data:image/png;base64,iVA=');
    expect(elements.cover.style.backgroundSize).toBe('100% 100%');
  });

  it('says which line was clicked, and marks the one that is edited (ADR 0206)', () => {
    const line = vi.fn();
    preview.setEditing({ cells: vi.fn(), select: vi.fn(), addCover: vi.fn(), line });
    preview.show(template('page'), stylesheet);
    const click = (target: Element | null, by = 0): void => {
      target?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      target?.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: by }));
    };
    const [image, authors] = elements.titleBlock.querySelectorAll('p');
    click(authors ?? null, 30);
    expect(line).not.toHaveBeenCalled();
    click(authors ?? null);
    expect(line).toHaveBeenLastCalledWith({ target: 'title-block', index: 1 });
    click(image?.firstElementChild ?? null);
    expect(line).toHaveBeenLastCalledWith({ target: 'title-block', index: 0 });
    click(elements.cover.querySelector('p'));
    expect(line).toHaveBeenLastCalledWith({ target: 'cover', index: 0 });
    preview.mark({ target: 'title-block', index: 1 });
    expect(authors?.classList.contains('line-marked')).toBe(true);
    // A change draws the page again, with the mark.
    preview.show(template('page'), stylesheet);
    expect(elements.root.querySelectorAll('.line-marked')).toHaveLength(1);
    preview.mark(undefined);
    expect(elements.root.querySelectorAll('.line-marked')).toHaveLength(0);
  });
});
