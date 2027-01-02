// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_VARIANTS, parseStylesheet } from '@stanza/format';
import type { StylesWebviewMessage } from '../../shared/styles-protocol.js';
import { entriesOf, type Entry } from './families.js';
import { createPanel, specsOf, type Panel } from './panel.js';
import { underMore } from './groups.js';

const stylesheet = parseStylesheet(`keimeno-format: 1
tokens:
  colors:
    brand: '#2E75B6'
    rule: '#BFBFBF'
    pale: '#F2F2F2'
  fonts:
    body: ['Calibri', 'Arial']
paragraph-styles:
  body:
    font: body
    size: 11
    space-after: 6
    line-spacing: { multiple: 1.15 }
    variants:
      strong: { bold: true }
  heading-1:
    label: Title
    based-on: body
    size: 18
    bold: true
    variants:
      strong: false
      emphasis: { italic: true }
  list-bulleted:
    based-on: body
    indent-left: 36
    first-line-indent: -18
character-styles:
  quote:
    italic: true
    label: Quotation
  loud-quote:
    based-on: quote
    bold: true
table-styles:
  table:
    cell-style: body
    cell-padding: 4
    border:
      outer: { width: 0.75, color: brand }
      inside-horizontal: { width: 0.5, color: rule }
    header-row:
      bold: true
      repeat: true
    banded-rows:
      odd: pale
  table-grid:
    based-on: table
    border:
      inside-vertical: { width: 0.5, color: brand }
`).stylesheet;

const entry = (name: string): Entry => {
  const found = entriesOf(stylesheet).find((candidate) => candidate.name === name);
  if (found === undefined) throw new Error(`No entry ${name}.`);
  return found;
};

let root: HTMLElement;
let panel: Panel;
const send = vi.fn<(message: StylesWebviewMessage) => void>();
const openToken = vi.fn<(kind: 'color' | 'font', name: string) => void>();

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  send.mockClear();
  openToken.mockClear();
  panel = createPanel({ root, send, openToken });
  panel.show(entry('heading-1'), stylesheet);
});
afterEach(() => {
  document.body.replaceChildren();
});

const rowOf = (title: string): HTMLElement => {
  const found = [...root.querySelectorAll<HTMLElement>('.row')].find(
    (candidate) => candidate.querySelector('.title')?.textContent === title,
  );
  if (found === undefined) throw new Error(`No row ${title}.`);
  return found;
};
interface Controls {
  readonly input: HTMLInputElement;
  readonly select: HTMLSelectElement;
  readonly '.reset': HTMLButtonElement;
}
const control = <K extends keyof Controls>(title: string, selector: K): Controls[K] => {
  const found = rowOf(title).querySelector(selector);
  if (found === null) throw new Error(`No ${selector} in ${title}.`);
  return found as Controls[K];
};
/** The color a property shows, and the picking of another from its list (ADR 0205). */
const colorButton = (title: string): HTMLButtonElement => {
  const found = rowOf(title).querySelector<HTMLButtonElement>('.color-button');
  if (found === null) throw new Error(`No color in ${title}.`);
  return found;
};
const colorText = (title: string): string =>
  colorButton(title).querySelector('.color-text')?.textContent ?? '';
const colorOptions = (title: string): HTMLButtonElement[] => {
  if (colorButton(title).getAttribute('aria-expanded') !== 'true') colorButton(title).click();
  return [...rowOf(title).querySelectorAll<HTMLButtonElement>('.color-option')];
};
const pickColor = (title: string, name: string | undefined): void => {
  const found = colorOptions(title).find((option) => option.dataset['color'] === name);
  if (found === undefined) throw new Error(`No color ${String(name)} in ${title}.`);
  found.click();
};
const change = (node: HTMLInputElement | HTMLSelectElement, value: string): void => {
  node.value = value;
  node.dispatchEvent(new Event('change'));
};

describe('showing a paragraph style', () => {
  it('has a row for the label, the base and each property, and is shown', () => {
    expect(root.hidden).toBe(false);
    for (const title of ['Label', 'Based on', 'Font', 'Size', 'Bold', 'Space after', 'Alignment']) {
      expect(() => rowOf(title)).not.toThrow();
    }
  });

  it('is hidden for anything but a style', () => {
    panel.show(entry('brand'), stylesheet);
    expect(root.hidden).toBe(true);
    panel.show(undefined, stylesheet);
    expect(root.hidden).toBe(true);
  });

  it('shows what the style sets, with a button to take it off', () => {
    expect(control('Size', 'input').value).toBe('18');
    expect(control('Size', '.reset').hidden).toBe(false);
    expect(control('Label', 'input').value).toBe('Title');
    expect(control('Based on', 'select').value).toBe('body');
  });

  it('shows what comes from a base in the place of a value, and says from which', () => {
    const input = control('Space after', 'input');
    expect(input.value).toBe('');
    expect(input.placeholder).toBe('6 pt');
    expect(control('Space after', '.reset').hidden).toBe(true);
    expect(rowOf('Space after').querySelector('.note')?.textContent).toBe('from body');
  });

  it('shows a flag as yes, no or what the base gives', () => {
    expect(control('Bold', 'select').value).toBe('true');
    expect(control('Italic', 'select').value).toBe('');
    expect(control('Italic', 'select').options[0]?.textContent).toBe('(not set)');
  });

  it('shows the line spacing of the base', () => {
    const select = control('Line spacing', 'select');
    expect(select.value).toBe('');
    expect(select.options[0]?.textContent).toBe('(from base: 1.15 lines)');
  });

  it('offers the tokens of the theme for colors and fonts, and says where they come from', () => {
    expect(
      colorOptions('Color')
        .slice(1)
        .map((o) => o.dataset['color'])
        .sort(),
    ).toEqual(['brand', 'pale', 'rule']);
    expect([...control('Font', 'select').options].slice(1).map((o) => o.value)).toEqual(['body']);
  });

  it('shows a font token with a sample in its families, and the token it comes from', () => {
    expect(control('Font', 'select').value).toBe('');
    expect(control('Font', 'select').options[0]?.textContent).toBe('(from base: body)');
    const sample = rowOf('Font').querySelector<HTMLElement>('.sample');
    expect(sample?.style.fontFamily).toBe('"Calibri", "Arial"');
    expect(rowOf('Font').querySelector('.note')?.textContent).toBe('from body \u00b7 Theme: body');
    panel.show(entry('body'), stylesheet);
    expect(control('Font', 'select').value).toBe('body');
    expect(rowOf('Font').querySelector('.note')?.textContent).toBe('Theme: body');
  });

  it('shows what the file says again after an undo, also in the control that has the focus', () => {
    const input = control('Size', 'input');
    input.focus();
    change(input, '20');
    panel.show(entry('heading-1'), stylesheet);
    expect(input.value).toBe('18');
    expect(document.activeElement).toBe(input);
  });
});

describe('showing a character style', () => {
  const path = (...keys: string[]): string[] => ['character-styles', 'loud-quote', ...keys];

  beforeEach(() => {
    panel.show(entry('loud-quote'), stylesheet);
  });

  it('has the label, the base and the text properties, and nothing of paragraphs or marks', () => {
    expect(root.hidden).toBe(false);
    expect(() => rowOf('Bold')).not.toThrow();
    expect(() => rowOf('Space after')).toThrow();
    expect(root.querySelector<HTMLElement>('.marks')?.closest('section')?.hidden).toBe(true);
    expect(root.querySelectorAll('.mark-row')).toHaveLength(0);
  });

  it('shows what it sets and what its base gives', () => {
    expect(control('Bold', 'select').value).toBe('true');
    expect(control('Italic', 'select').value).toBe('');
    expect(rowOf('Italic').querySelector('.note')?.textContent).toBe('from quote');
    expect(control('Based on', 'select').value).toBe('quote');
  });

  it('offers only character styles as a base', () => {
    const names = [...control('Based on', 'select').options].map((o) => o.value);
    expect(names).toEqual(['', 'quote']);
  });

  it('sends changes with the path of a character style', () => {
    change(control('Size', 'input'), '9');
    expect(send).toHaveBeenLastCalledWith({ type: 'set', path: path('size'), value: 9 });
    control('Bold', '.reset').click();
    expect(send).toHaveBeenLastCalledWith({ type: 'unset', path: path('bold') });
  });

  it('is built again for a paragraph style of the same name', () => {
    panel.show(entry('heading-1'), stylesheet);
    expect(root.querySelector<HTMLElement>('.marks')?.closest('section')?.hidden).toBe(false);
    expect(root.querySelectorAll('.mark-row')).toHaveLength(5);
  });
});

describe('showing a table style', () => {
  const path = (name: string, ...keys: string[]): string[] => ['table-styles', name, ...keys];
  const width = (title: string): HTMLInputElement => control(title, 'input');
  const border = (title: string): string[] => [width(title).value, colorText(title)];

  beforeEach(() => {
    panel.show(entry('table'), stylesheet);
  });

  it('says that it is shown, and is not for a theme entry', () => {
    expect(panel.show(entry('table'), stylesheet)).toBe(true);
    expect(panel.show(entry('brand'), stylesheet)).toBe(false);
    expect(root.hidden).toBe(true);
  });

  it('has the groups of a table style, and no marks', () => {
    const groups = [...new Set(specsOf('table-style', 'tables').map((spec) => spec.group))];
    expect(groups).toEqual([
      'Table',
      'Borders',
      'Header row',
      'Group row',
      'Footer row',
      'Banded rows',
    ]);
    expect(root.querySelectorAll('.mark-row')).toHaveLength(0);
  });

  it('shows the cell style, the padding and the borders it sets', () => {
    expect(control('Cell style', 'select').value).toBe('body');
    expect(control('Cell padding', 'input').value).toBe('4');
    panel.show(entry('table'), stylesheet, { part: 'borders' });
    expect(border('Outer')).toEqual(['0.75', 'brand']);
    expect(border('Inside horizontal')).toEqual(['0.5', 'rule']);
    expect(border('Inside vertical')).toEqual(['', '(not set)']);
  });

  it('shows the header row properties', () => {
    panel.show(entry('table'), stylesheet, { part: 'header-row' });
    expect(control('Bold', 'select').value).toBe('true');
    expect(control('Repeat', 'select').value).toBe('true');
    expect(control('Italic', 'select').value).toBe('');
  });

  it('shows the colors of the banded rows, and where the even one comes from', () => {
    panel.show(entry('table'), stylesheet, { part: 'banded-rows' });
    expect(colorText('Odd')).toBe('pale');
    expect(rowOf('Odd').querySelector<HTMLElement>('.swatch')?.style.background).toBe(
      'rgb(242, 242, 242)',
    );
    expect(colorText('Even')).toBe('(not set)');
    panel.show(entry('table-grid'), stylesheet, { part: 'banded-rows' });
    expect(colorText('Odd')).toBe('(from base: pale)');
    expect(rowOf('Odd').textContent).toContain('from table');
  });

  it('sends changes of the banded rows and takes one off', () => {
    panel.show(entry('table'), stylesheet, { part: 'banded-rows' });
    pickColor('Even', 'brand');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: path('table', 'banded-rows', 'even'),
      value: 'brand',
    });
    control('Odd', '.reset').click();
    expect(send).toHaveBeenLastCalledWith({
      type: 'unset',
      path: path('table', 'banded-rows', 'odd'),
    });
  });

  it('offers the paragraph styles for the cell style and the other table styles as a base', () => {
    expect([...control('Cell style', 'select').options].map((o) => o.value)).toContain('body');
    expect([...control('Based on', 'select').options].map((o) => o.value)).toEqual([
      '',
      'table-grid',
    ]);
  });

  it('shows a border from the base as a whole, with where it comes from', () => {
    panel.show(entry('table-grid'), stylesheet, { part: 'borders' });
    expect(border('Outer')).toEqual(['', '(from base: brand)']);
    expect(width('Outer').placeholder).toBe('0.75');
    expect(rowOf('Outer').querySelector('.note')?.textContent).toBe('from table');
    expect(border('Inside vertical')).toEqual(['0.5', 'brand']);
    panel.show(entry('table-grid'), stylesheet);
    expect(control('Cell padding', '.reset').hidden).toBe(true);
  });

  it('sends the whole border when the width or the color changes', () => {
    panel.show(entry('table'), stylesheet, { part: 'borders' });
    change(width('Outer'), '1');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: path('table', 'border', 'outer'),
      value: { width: 1, color: 'brand' },
    });
    pickColor('Outer', 'rule');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: path('table', 'border', 'outer'),
      value: { width: 1, color: 'rule' },
    });
  });

  it('fills the other half of a border from its base, or from a default', () => {
    panel.show(entry('table-grid'), stylesheet, { part: 'borders' });
    change(width('Outer'), '2');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: path('table-grid', 'border', 'outer'),
      value: { width: 2, color: 'brand' },
    });
    pickColor('Inside horizontal', 'brand');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: path('table-grid', 'border', 'inside-horizontal'),
      value: { width: 0.5, color: 'brand' },
    });
  });

  it('takes a border that the style has off when a field is emptied or the width is 0', () => {
    const outer = path('table', 'border', 'outer');
    for (const take of [
      () => {
        change(width('Outer'), '');
      },
      () => {
        change(width('Outer'), '0');
      },
      () => {
        pickColor('Outer', undefined);
      },
    ]) {
      panel.show(entry('table'), stylesheet, { part: 'borders' });
      send.mockClear();
      take();
      expect(send).toHaveBeenCalledOnce();
      expect(send).toHaveBeenLastCalledWith({ type: 'unset', path: outer });
    }
  });

  it('takes a border off when both are emptied, and with the button', () => {
    panel.show(entry('table'), stylesheet, { part: 'borders' });
    width('Outer').value = '';
    pickColor('Outer', undefined);
    expect(send).toHaveBeenLastCalledWith({
      type: 'unset',
      path: path('table', 'border', 'outer'),
    });
    control('Outer', '.reset').click();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('sends changes of the cell style, the padding and the header row', () => {
    change(control('Cell style', 'select'), 'list-bulleted');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: path('table', 'cell-style'),
      value: 'list-bulleted',
    });
    change(control('Cell padding', 'input'), '6');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: path('table', 'cell-padding'),
      value: 6,
    });
    panel.show(entry('table'), stylesheet, { part: 'header-row' });
    change(control('Bold', 'select'), '');
    expect(send).toHaveBeenLastCalledWith({
      type: 'unset',
      path: path('table', 'header-row', 'bold'),
    });
    change(control('Repeat', 'select'), 'false');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: path('table', 'header-row', 'repeat'),
      value: false,
    });
  });
});

describe('the link to Uses in project (ADR 0107)', () => {
  it('opens the view of the uses, only for a style that something uses', () => {
    const openUses = vi.fn();
    root.replaceChildren();
    panel = createPanel({ root, send, openToken, openUses });
    panel.show(entry('heading-1'), stylesheet);
    const link = root.querySelector<HTMLButtonElement>('.uses-link');
    expect(link?.hidden).toBe(true);
    const none = { blocks: 0, documents: 0, inherited: 0 };
    panel.setUsage(
      {
        'paragraph-style': { 'heading-1': { blocks: 3, documents: 1, inherited: 0 }, body: none },
        'character-style': {},
        'table-style': {},
        'break-style': {},
        'note-style': {},
        'cell-style': {},
      },
      {},
    );
    expect(link?.hidden).toBe(false);
    link?.click();
    expect(openUses).toHaveBeenCalledOnce();
    panel.show(entry('body'), stylesheet);
    expect(link?.hidden).toBe(true);
  });
});

describe('a part of a table style (ADR 0107)', () => {
  const selectPart = vi.fn<(name: string, part: string) => void>();
  const selectStyle = vi.fn<(kind: string, name: string) => void>();
  const visible = (selector: string): string[] =>
    [...root.querySelectorAll<HTMLElement>(selector)]
      .filter((node) => !node.hidden)
      .map((node) => node.querySelector('.title, .term')?.textContent ?? '');
  const links = (): string[] =>
    [...root.querySelectorAll<HTMLElement>('.part-link')]
      .filter((node) => !node.hidden)
      .map((node) => node.textContent);
  const link = (part: string): HTMLButtonElement => {
    const found = root.querySelector<HTMLButtonElement>(`.part-link[data-part="${part}"]`);
    if (found === null) throw new Error(`No link to ${part}.`);
    return found;
  };

  beforeEach(() => {
    selectPart.mockClear();
    selectStyle.mockClear();
    root.replaceChildren();
    panel = createPanel({ root, send, openToken, selectPart, selectStyle });
  });

  it('shows the table part when no part is given, with the style as the breadcrumb', () => {
    panel.show(entry('table'), stylesheet);
    expect(root.querySelector('.breadcrumb')?.textContent).toBe('Table styles › table');
    expect(visible('.row[data-property]')).toEqual(['Cell style', 'Cell padding']);
    expect(root.querySelector('.sets')?.previousElementSibling?.textContent).toBe('table sets');
  });

  it('shows only what the part sets and inherits, under the part in the breadcrumb', () => {
    panel.show(entry('table-grid'), stylesheet, { part: 'borders' });
    expect(root.querySelector('.breadcrumb')?.textContent).toBe(
      'Table styles › table-grid › Borders',
    );
    expect(visible('.row[data-property]')).toEqual(['Inside vertical']);
    expect(visible('.inherited-row')).toEqual(['Outer', 'Inside horizontal']);
    expect(root.querySelector('.sets')?.previousElementSibling?.textContent).toBe('Borders sets');
    const offered = [...root.querySelectorAll<HTMLOptGroupElement>('.set-property optgroup')];
    expect(offered.map((group) => group.label)).toEqual(['Borders']);
    panel.show(entry('table-grid'), stylesheet, { part: 'header-row' });
    expect(visible('.row[data-property]')).toEqual([]);
    expect(visible('.inherited-row')).toEqual(['Repeat', 'Bold']);
    expect(
      [...root.querySelectorAll<HTMLOptGroupElement>('.set-property optgroup')].map((g) => g.label),
    ).toEqual(['Header row']);
  });

  it('links the other parts with what each gives, and the cell text', () => {
    panel.show(entry('table-grid'), stylesheet, { part: 'header-row' });
    expect(links()).toEqual([
      'Table: cell style body, cell padding 4 pt',
      'Group row: bold',
      'Banded rows: odd pale',
      'Footer row: bold',
      'Borders: outer 0.75 pt brand, inside horizontal 0.5 pt rule, inside vertical 0.5 pt brand',
      'Cell text: the style body',
    ]);
    link('borders').click();
    expect(selectPart).toHaveBeenLastCalledWith('table-grid', 'borders');
    link('cell-text').click();
    expect(selectStyle).toHaveBeenLastCalledWith('paragraph-style', 'body');
    panel.show(entry('table'), stylesheet);
    expect(links()[0]).toBe('Header row: repeat, bold');
  });

  it('selects the style, which is its table part, from the breadcrumb', () => {
    panel.show(entry('table-grid'), stylesheet, { part: 'banded-rows' });
    root.querySelectorAll<HTMLButtonElement>('.breadcrumb .crumb')[1]?.click();
    expect(selectStyle).toHaveBeenLastCalledWith('table-style', 'table-grid');
  });

  it('has no parts for a paragraph style', () => {
    panel.show(entry('body'), stylesheet);
    expect(root.querySelector('.part-links')?.closest('section')?.hidden).toBe(true);
  });
});

describe('what a style sets, inherits and leaves to nobody (ADR 0107)', () => {
  const shown = (selector: string): string[] =>
    [...root.querySelectorAll<HTMLElement>(selector)]
      .filter((node) => !node.hidden)
      .map((node) => node.querySelector('.title, .term')?.textContent ?? '');
  const toggle = (): HTMLButtonElement => {
    const found = root.querySelector<HTMLButtonElement>('.link-button');
    if (found === null) throw new Error('No toggle.');
    return found;
  };

  it('has the breadcrumb of the family and the style, and the name', () => {
    expect(root.querySelector('.breadcrumb')?.textContent).toBe('Paragraph styles › Title');
    expect(root.querySelector('.style-name')?.textContent).toBe('Name: heading-1');
    expect([...root.querySelectorAll('h2')].map((node) => node.textContent)).toEqual([
      'Title sets',
      'Inherited',
      'Marks in Title',
      'Other parts',
      'Uses in project',
    ]);
  });

  it('goes to the family with the breadcrumb', () => {
    const selectFamily = vi.fn();
    root.replaceChildren();
    panel = createPanel({ root, send, openToken, selectFamily });
    panel.show(entry('heading-1'), stylesheet);
    root.querySelector<HTMLButtonElement>('button.crumb')?.click();
    expect(selectFamily).toHaveBeenCalledWith('paragraph-style');
  });

  it('shows only what the style sets among its rows', () => {
    expect(shown('.sets > .row')).toEqual(['Size', 'Bold']);
  });

  it('shows what it inherits with the style it comes from, which can be selected', () => {
    const selectStyle = vi.fn();
    root.replaceChildren();
    panel = createPanel({ root, send, openToken, selectStyle });
    panel.show(entry('heading-1'), stylesheet);
    expect(shown('.inherited-row')).toEqual(['Font', 'Space after', 'Line spacing']);
    const row = [...root.querySelectorAll<HTMLElement>('.inherited-row')].find(
      (node) => !node.hidden && node.querySelector('.term')?.textContent === 'Space after',
    );
    expect(row?.querySelector('.value')?.textContent).toBe('6 pt');
    const from = row?.querySelector<HTMLButtonElement>('.from');
    expect(from?.textContent).toBe('from body');
    from?.click();
    expect(selectStyle).toHaveBeenCalledWith('paragraph-style', 'body');
  });

  it('keeps the properties nobody sets behind one link, and the rare ones under More', () => {
    expect(shown('.unset-row')).toEqual([]);
    const count = specsOf('paragraph-style', 'headings').length - 5;
    expect(toggle().textContent).toBe(`Show the ${String(count)} properties nobody sets`);
    toggle().click();
    // A heading's italic is under More (ADR 0155), which opens with its own link.
    const more = root.querySelector<HTMLButtonElement>('.inspector-section .more')
      ?.previousElementSibling as HTMLButtonElement | null;
    const first = shown('.unset-row');
    expect(first).not.toContain('Italic');
    expect(first).toContain('Color');
    expect(more?.textContent).toBe(`More (${String(count - first.length)})`);
    more?.click();
    expect(shown('.unset-row')).toHaveLength(count);
    expect(shown('.unset-row')).toContain('Italic');
    expect(toggle().textContent).toBe(`Hide the ${String(count)} properties nobody sets`);
    panel.show(entry('body'), stylesheet);
    expect(shown('.unset-row').length).toBeGreaterThan(0);
  });

  it('puts Page break before first on heading-1 alone, and lists all of a family once', () => {
    for (const family of ['paragraphs', 'headings', 'lists'] as const) {
      const keys = specsOf('paragraph-style', family).map((spec) => spec.path[0] ?? '');
      expect(
        keys.filter((key) => !underMore('paragraph-style', family, 'x', key)).length,
      ).toBeGreaterThan(0);
    }
    expect(underMore('paragraph-style', 'headings', 'heading-1', 'page-break-before')).toBe(false);
    expect(underMore('paragraph-style', 'headings', 'heading-2', 'page-break-before')).toBe(true);
    expect(underMore('character-style', 'characters', 'strong', 'size')).toBe(true);
    expect(underMore('table-style', 'tables', 'grid', 'cell-style')).toBe(false);
  });

  it('starts setting a property from Set a property, from Set here and from Set', () => {
    const select = root.querySelector<HTMLSelectElement>('select.set-property');
    if (select === null) throw new Error('No Set a property.');
    const groups = [...select.querySelectorAll('optgroup')].map((group) => group.label);
    expect(groups).toEqual(['Text', 'Spacing and alignment', 'Flow', 'Numbering', 'More']);
    expect([...select.options].map((o) => o.value)).not.toContain('size');
    change(select, 'italic');
    expect(shown('.sets > .row')).toEqual(['Size', 'Bold', 'Italic']);
    expect(document.activeElement).toBe(control('Italic', 'select'));
    expect(send).not.toHaveBeenCalled();

    const inherited = [...root.querySelectorAll<HTMLElement>('.inherited-row')].find(
      (node) => !node.hidden && node.querySelector('.term')?.textContent === 'Font',
    );
    inherited?.querySelector<HTMLButtonElement>('.set-here')?.click();
    expect(shown('.sets > .row')).toContain('Font');
    expect(shown('.inherited-row')).not.toContain('Font');
  });

  it('forgets a property that was being set when another style is selected', () => {
    const select = root.querySelector<HTMLSelectElement>('select.set-property');
    if (select === null) throw new Error('No Set a property.');
    change(select, 'italic');
    panel.show(entry('body'), stylesheet);
    panel.show(entry('heading-1'), stylesheet);
    expect(shown('.sets > .row')).toEqual(['Size', 'Bold']);
  });

  it('has the groups of a heading and of a list', () => {
    const groups = (family: Parameters<typeof specsOf>[1]): string[] => [
      ...new Set(specsOf('paragraph-style', family).map((spec) => spec.group)),
    ];
    expect(groups('headings')).toEqual(['Text', 'Spacing and alignment', 'Flow', 'Numbering']);
    expect(groups('lists')[1]).toBe('List indents');
    expect(
      specsOf('paragraph-style', 'lists')
        .filter((spec) => spec.group === 'List indents')
        .map((spec) => spec.title),
    ).toEqual(['Indent left', 'First line indent']);
  });

  it('sends a change of a list indent with the path of the style', () => {
    panel.show(entry('list-bulleted'), stylesheet);
    change(control('Indent left', 'input'), '48');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['paragraph-styles', 'list-bulleted', 'indent-left'],
      value: 48,
    });
  });
});

describe('a break style (ADR 0117)', () => {
  const builtInBreak: Entry = {
    family: 'breaks',
    kind: 'break-style',
    name: 'break',
    label: undefined,
    basedOn: undefined,
  };
  const path = (...keys: string[]): string[] => ['break-styles', 'break', ...keys];

  beforeEach(() => {
    panel.show(builtInBreak, stylesheet, { builtIn: true });
  });

  it('shows the built-in break, which draws * * *, under Break styles', () => {
    expect(root.hidden).toBe(false);
    expect(root.querySelector('.breadcrumb')?.textContent).toBe('Break styles › break');
    expect(control('Text', 'input').value).toBe('* * *');
    expect(rowOf('Text').hidden).toBe(false);
    expect(rowOf('Rule').hidden).toBe(true);
    expect(root.querySelectorAll('.mark-row')).toHaveLength(0);
  });

  it('offers the paragraph styles for the line it takes', () => {
    const options = [...control('Paragraph style', 'select').options].map((each) => each.value);
    expect(options).toEqual(expect.arrayContaining(['body', 'heading-1']));
  });

  it('takes the text off when a rule is set, as a break draws one or the other', () => {
    const width = rowOf('Rule').querySelector('input');
    if (width === null) throw new Error('No width.');
    change(width, '0.5');
    expect(send).toHaveBeenNthCalledWith(1, {
      type: 'set',
      path: path('rule'),
      value: expect.objectContaining({ width: 0.5 }) as unknown,
    });
    expect(send).toHaveBeenNthCalledWith(2, { type: 'unset', path: path('text') });
  });

  it('sets a text alone when there is no rule', () => {
    change(control('Text', 'input'), '* * *');
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenLastCalledWith({ type: 'set', path: path('text'), value: '* * *' });
  });
});

describe('a note style (B-435)', () => {
  it('shows what the kind takes from note, and sets a property of its own', () => {
    const warning: Entry = {
      family: 'notes',
      kind: 'note-style',
      name: 'warning',
      label: 'Warning',
      basedOn: 'note',
    };
    panel.show(warning, stylesheet, { builtIn: true });
    expect(root.querySelector('.breadcrumb')?.textContent).toBe('Note styles › Warning');
    expect(specsOf('note-style', 'notes').map((spec) => spec.title)).toEqual([
      'Border',
      'Background',
      'Padding',
      'Space after',
      'Label style',
      'Paragraph style',
    ]);
    expect(root.querySelector('.inherited')?.textContent).toContain('Padding');
    change(control('Padding', 'input'), '10');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['note-styles', 'warning', 'padding'],
      value: 10,
    });
    const styles = (label: string): string[] =>
      [...control(label, 'select').options].map((each) => each.value);
    expect(styles('Paragraph style')).toContain('heading-1');
    expect(styles('Label style')).not.toContain('heading-1');
  });
});

describe('a built-in style', () => {
  it('says that the file does not have it yet, and offers no Delete', () => {
    panel.show(entry('body'), stylesheet, { builtIn: true });
    expect(root.querySelector('.built-in')?.textContent).toContain('first change writes it');
    expect(root.querySelector('button.delete')).toBeNull();
  });
});

describe('the uses in the project', () => {
  const uses = (): string | null | undefined => root.querySelector('.uses')?.textContent;
  const none = { blocks: 0, documents: 0, inherited: 0 };

  it('says how often the style is used, once counted', () => {
    expect(uses()).toBe('Not counted yet.');
    panel.setUsage(
      {
        'paragraph-style': {
          'heading-1': { blocks: 3, documents: 2, inherited: 0 },
          body: { blocks: 1, documents: 1, inherited: 4 },
          'list-bulleted': none,
        },
        'character-style': {},
        'table-style': {},
        'break-style': {},
        'note-style': {},
        'cell-style': {},
      },
      {},
    );
    expect(uses()).toBe('3 blocks in 2 documents.');
    panel.show(entry('body'), stylesheet);
    expect(uses()).toBe('1 block in 1 document. 4 more through the styles based on it.');
    panel.show(entry('list-bulleted'), stylesheet);
    expect(uses()).toBe('Not used in the project.');
  });
});

describe('changes from the page', () => {
  const path = (...keys: string[]): string[] => ['paragraph-styles', 'heading-1', ...keys];

  it('sets a number', () => {
    change(control('Size', 'input'), '20');
    expect(send).toHaveBeenCalledWith({ type: 'set', path: path('size'), value: 20 });
  });

  it('takes the property off for an empty number, and for the button', () => {
    change(control('Size', 'input'), '');
    expect(send).toHaveBeenLastCalledWith({ type: 'unset', path: path('size') });
    control('Size', '.reset').click();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('sets a flag, and takes it off', () => {
    change(control('Italic', 'select'), 'true');
    expect(send).toHaveBeenLastCalledWith({ type: 'set', path: path('italic'), value: true });
    change(control('Italic', 'select'), 'false');
    expect(send).toHaveBeenLastCalledWith({ type: 'set', path: path('italic'), value: false });
    change(control('Italic', 'select'), '');
    expect(send).toHaveBeenLastCalledWith({ type: 'unset', path: path('italic') });
  });

  it('sets a choice', () => {
    change(control('Alignment', 'select'), 'center');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: path('alignment'),
      value: 'center',
    });
  });

  it('sets a color and a font by picking a token', () => {
    pickColor('Color', 'brand');
    expect(send).toHaveBeenLastCalledWith({ type: 'set', path: path('color'), value: 'brand' });
    change(control('Font', 'select'), 'body');
    expect(send).toHaveBeenLastCalledWith({ type: 'set', path: path('font'), value: 'body' });
  });

  it('adds a new color and uses it, in one change (ADR 0205)', () => {
    colorOptions('Color');
    const action = [...rowOf('Color').querySelectorAll<HTMLButtonElement>('.color-action')].find(
      (button) => button.textContent === 'New color…',
    );
    action?.click();
    const code = rowOf('Color').querySelector<HTMLInputElement>('.color-code');
    const name = rowOf('Color').querySelector<HTMLInputElement>('.color-name');
    const form = rowOf('Color').querySelector<HTMLFormElement>('form');
    if (code === null || name === null || form === null) throw new Error('No form.');
    code.value = '#abcdef';
    name.value = 'Soft Blue';
    form.requestSubmit();
    expect(send).toHaveBeenCalledOnce();
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: path('color'),
      value: 'soft-blue',
      color: { name: 'soft-blue', hex: '#ABCDEF' },
    });
  });

  it('shows a value that is not a token as Custom, with a warning, until a token is picked', () => {
    const custom = parseStylesheet(
      `keimeno-format: 1\ntokens:\n  colors:\n    brand: '#2E75B6'\nparagraph-styles:\n  body:\n    color: '#123456'\n`,
    ).stylesheet;
    panel.show(
      entriesOf(custom).find((candidate) => candidate.name === 'body'),
      custom,
    );
    expect(colorText('Color')).toBe('Custom');
    expect(rowOf('Color').querySelector<HTMLElement>('.warning')?.hidden).toBe(false);
    expect(rowOf('Color').querySelector('.note')?.textContent).toBe('');
    pickColor('Color', 'brand');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['paragraph-styles', 'body', 'color'],
      value: 'brand',
    });
  });

  it('has no warning for a token', () => {
    panel.show(entry('body'), stylesheet);
    expect(rowOf('Font').querySelector<HTMLElement>('.warning')?.hidden).toBe(true);
  });

  it('links a font or a color to its token in the Theme tab, also when it comes from a base', () => {
    const link = (title: string): HTMLButtonElement => {
      const found = rowOf(title).querySelector<HTMLButtonElement>('.token-link');
      if (found === null) throw new Error(`No link in ${title}.`);
      return found;
    };
    expect(link('Font').hidden).toBe(false);
    expect(link('Font').title).toBe('Show body in the Theme tab');
    link('Font').click();
    expect(openToken).toHaveBeenLastCalledWith('font', 'body');
    panel.show(entry('table-grid'), stylesheet, { part: 'banded-rows' });
    link('Odd').click();
    expect(openToken).toHaveBeenLastCalledWith('color', 'pale');
  });

  it('has no link when nothing is set or the value is not a token', () => {
    expect(rowOf('Color').querySelector<HTMLButtonElement>('.token-link')?.hidden).toBe(true);
    const custom = parseStylesheet(
      `keimeno-format: 1\ntokens:\n  colors:\n    brand: '#2E75B6'\nparagraph-styles:\n  body:\n    color: '#123456'\n`,
    ).stylesheet;
    panel.show(
      entriesOf(custom).find((candidate) => candidate.name === 'body'),
      custom,
    );
    expect(rowOf('Color').querySelector<HTMLButtonElement>('.token-link')?.hidden).toBe(true);
  });

  it('sets a line spacing with a rule and a number', () => {
    change(control('Line spacing', 'select'), 'at-least');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: path('line-spacing'),
      value: { 'at-least': expect.any(Number) as number },
    });
    change(control('Line spacing', 'input'), '14');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: path('line-spacing'),
      value: { 'at-least': 14 },
    });
  });

  it('sets the label and the base, and takes them off', () => {
    change(control('Label', 'input'), 'Chapter');
    expect(send).toHaveBeenLastCalledWith({ type: 'set', path: path('label'), value: 'Chapter' });
    change(control('Based on', 'select'), '');
    expect(send).toHaveBeenLastCalledWith({ type: 'unset', path: path('based-on') });
  });

  it('offers as a base the other styles but not the style itself', () => {
    const names = [...control('Based on', 'select').options].map((o) => o.value);
    expect(names).toEqual(['', 'body', 'list-bulleted']);
  });
});

describe('a cell of the marks grid (ADR 0107)', () => {
  it('names the mark in the breadcrumb and outlines its row', () => {
    Element.prototype.scrollIntoView = vi.fn();
    panel.show(entry('heading-1'), stylesheet, { mark: 'emphasis' });
    expect(root.querySelector('.breadcrumb')?.textContent).toBe(
      'Paragraph styles › Title › Emphasis',
    );
    const focused = [...root.querySelectorAll<HTMLElement>('.mark-row.focused')];
    expect(focused.map((row) => row.dataset['mark'])).toEqual(['emphasis']);
    panel.show(entry('heading-1'), stylesheet);
    expect(root.querySelector('.breadcrumb')?.textContent).toBe('Paragraph styles › Title');
    expect(root.querySelectorAll('.mark-row.focused')).toHaveLength(0);
  });

  it('opens the properties of the variant when asked, after Declare it with changes', () => {
    Element.prototype.scrollIntoView = vi.fn();
    panel.show(entry('heading-1'), stylesheet, { mark: 'emphasis', openMark: true });
    const details = root.querySelector<HTMLElement>('.mark-row[data-mark="emphasis"]')
      ?.nextElementSibling as HTMLDetailsElement | null;
    expect(details?.open).toBe(true);
  });

  it('selects the style from its level of the breadcrumb', () => {
    Element.prototype.scrollIntoView = vi.fn();
    const selectStyle = vi.fn();
    root.replaceChildren();
    panel = createPanel({ root, send, openToken, selectStyle });
    panel.show(entry('heading-1'), stylesheet, { mark: 'strong' });
    const crumbs = [...root.querySelectorAll<HTMLButtonElement>('.breadcrumb .crumb')];
    expect(crumbs.map((crumb) => crumb.textContent)).toEqual(['Paragraph styles', 'Title']);
    crumbs[1]?.click();
    expect(selectStyle).toHaveBeenCalledWith('paragraph-style', 'heading-1');
  });
});

describe('the marks', () => {
  const path = (...keys: string[]): string[] => [
    'paragraph-styles',
    'heading-1',
    'variants',
    ...keys,
  ];

  const markRow = (mark: string): HTMLElement => {
    const found = root.querySelector<HTMLElement>(`.mark-row[data-mark="${mark}"]`);
    if (found === null) throw new Error(`No mark ${mark}.`);
    return found;
  };
  const stateOf = (mark: string): string | null | undefined =>
    markRow(mark).querySelector('.mark-state')?.textContent;
  const actionsOf = (mark: string): string[] =>
    [...markRow(mark).querySelectorAll('.mark-actions button')].map((b) => b.textContent);
  const click = (mark: string, text: string): void => {
    const found = [
      ...markRow(mark).querySelectorAll<HTMLButtonElement>('.mark-actions button'),
    ].find((button) => button.textContent === text);
    if (found === undefined) throw new Error(`No ${text} for ${mark}.`);
    found.click();
  };

  it('says whether each mark is declared, left off, inherited or undeclared', () => {
    expect(stateOf('strong')).toBe('left off on purpose');
    expect(actionsOf('strong')).toEqual(['×']);
    expect(stateOf('emphasis')).toBe('declared here: italic');
    expect(actionsOf('emphasis')).toEqual(['Leave off', '×']);
    expect(stateOf('code')).toBe('undeclared');
    expect(markRow('code').classList.contains('undeclared')).toBe(true);
    expect(actionsOf('code')).toEqual(['Declare', 'Leave off']);
    panel.show(entry('list-bulleted'), stylesheet);
    expect(stateOf('strong')).toBe('as in body');
    expect(actionsOf('strong')).toEqual(['Change here', 'Leave off']);
  });

  it('says that a base leaves a mark off', () => {
    const sheet = parseStylesheet(`keimeno-format: 1
paragraph-styles:
  body:
    variants:
      code: false
  note:
    based-on: body
`).stylesheet;
    panel.show(
      {
        family: 'paragraphs',
        kind: 'paragraph-style',
        name: 'note',
        label: undefined,
        basedOn: 'body',
      },
      sheet,
    );
    expect(stateOf('code')).toBe('left off in body');
    expect(actionsOf('code')).toEqual(['Declare']);
  });

  it('shows a lead-in below the marks, off until it is turned on (ADR 0189)', () => {
    const marks = [...root.querySelectorAll<HTMLElement>('.mark-row')];
    expect(marks.at(-1)?.querySelector('.title')?.textContent).toBe('Lead-in');
    expect(stateOf('lead-in')).toBe('off');
    expect(markRow('lead-in').classList.contains('undeclared')).toBe(false);
    expect(actionsOf('lead-in')).toEqual(['Turn on']);
    click('lead-in', 'Turn on');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: path('lead-in'),
      value: { bold: true },
    });
  });

  it('turns a lead-in off here, or leaves off that of a base', () => {
    const sheet = parseStylesheet(`keimeno-format: 1
paragraph-styles:
  body: { variants: { lead-in: { bold: true } } }
  note: { based-on: body }
`).stylesheet;
    const show = (name: string, basedOn: string | undefined): void => {
      panel.show(
        { family: 'paragraphs', kind: 'paragraph-style', name, label: undefined, basedOn },
        sheet,
      );
    };
    show('body', undefined);
    expect(stateOf('lead-in')).toBe('bold');
    click('lead-in', 'Turn off');
    expect(send).toHaveBeenLastCalledWith({
      type: 'unset',
      path: ['paragraph-styles', 'body', 'variants', 'lead-in'],
    });
    show('note', 'body');
    expect(stateOf('lead-in')).toBe('as in body');
    expect(actionsOf('lead-in')).toEqual(['Change here', 'Turn off']);
    click('lead-in', 'Turn off');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['paragraph-styles', 'note', 'variants', 'lead-in'],
      value: false,
    });
  });

  it('declares a mark with its usual variant, leaves it off, takes it off and changes it here', () => {
    click('code', 'Declare');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: path('code'),
      value: DEFAULT_VARIANTS.code,
    });
    click('emphasis', 'Leave off');
    expect(send).toHaveBeenLastCalledWith({ type: 'set', path: path('emphasis'), value: false });
    click('strong', '×');
    expect(send).toHaveBeenLastCalledWith({ type: 'unset', path: path('strong') });
    panel.show(entry('list-bulleted'), stylesheet);
    click('strong', 'Change here');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['paragraph-styles', 'list-bulleted', 'variants', 'strong'],
      value: {},
    });
  });

  it('shows the properties of a declared variant and hides those of the others', () => {
    const variants = [...root.querySelectorAll<HTMLElement>('.variant')];
    // strong is off, emphasis is declared, code and link are not
    expect(variants.map((node) => node.hidden)).toEqual([true, false, true, true, true]);
  });

  it('sets a property of a variant', () => {
    const emphasis = root.querySelectorAll<HTMLElement>('.variant')[1];
    const size = emphasis?.querySelector<HTMLInputElement>('input[type="number"]');
    if (size === null || size === undefined) throw new Error('No size in the variant.');
    change(size, '9');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: path('emphasis', 'size'),
      value: 9,
    });
  });
});

describe('a refused change', () => {
  it('says why, and clears when the next change is made', () => {
    panel.refused('The stylesheet would have an error.');
    const status = root.querySelector('.status');
    expect(status?.textContent).toBe('The stylesheet would have an error.');
    change(control('Size', 'input'), '12');
    expect(status?.textContent).toBe('');
  });
});

describe('deleting a style', () => {
  const button = (): HTMLButtonElement | null => root.querySelector('button.delete');

  it('asks the host to delete a character style or a table style', () => {
    panel.show(entry('quote'), stylesheet);
    button()?.click();
    expect(send).toHaveBeenLastCalledWith({
      type: 'delete-style',
      kind: 'character-style',
      name: 'quote',
    });
    panel.show(entry('table-grid'), stylesheet);
    button()?.click();
    expect(send).toHaveBeenLastCalledWith({
      type: 'delete-style',
      kind: 'table-style',
      name: 'table-grid',
    });
  });

  it('has no button for a style that every stylesheet needs, and says why', () => {
    for (const name of ['body', 'heading-1', 'list-bulleted', 'table']) {
      panel.show(entry(name), stylesheet);
      expect(button()).toBeNull();
      expect(root.querySelector('.reserved')?.textContent).toContain('cannot be deleted');
    }
  });

  it('clears an old refusal when it asks again', () => {
    panel.show(entry('quote'), stylesheet);
    panel.refused('The character style "quote" was not deleted.');
    button()?.click();
    expect(root.querySelector('.status')?.textContent).toBe('');
  });
});

describe('a cell style (ADR 0181)', () => {
  it('has a background and a text style, and says which values have it', () => {
    const { stylesheet: cells } = parseStylesheet(
      `keimeno-format: 1\nparagraph-styles:\n  body: {}\ncell-styles:\n  alarm: { label: Alarm, background: '#F9DEDA' }\n`,
    );
    const alarm = {
      family: 'cells',
      kind: 'cell-style',
      name: 'alarm',
      label: 'Alarm',
      basedOn: undefined,
    } as const;
    expect(panel.show(alarm, cells)).toBe(true);
    expect(root.textContent).toContain('Background');
    expect(root.textContent).toContain('Text style');
    const none = {
      'paragraph-style': {},
      'character-style': {},
      'table-style': {},
      'break-style': {},
      'note-style': {},
      'cell-style': {},
    };
    panel.setUsage(none, {});
    expect(root.querySelector('.uses')?.textContent).toContain('No value of a choice has it yet.');
    panel.setUsage(none, { alarm: ['risk › status: high'] });
    expect(root.querySelector('.uses')?.textContent).toBe(
      'Values that have it: risk › status: high.',
    );
  });

  it('links the text style to the character style that has the text color (B-553)', () => {
    const { stylesheet: cells } = parseStylesheet(
      `keimeno-format: 1\nparagraph-styles:\n  body: {}\ncharacter-styles:\n  strong-text: { bold: true }\ncell-styles:\n  alarm: { text: strong-text }\n`,
    );
    const selectStyle = vi.fn();
    root.replaceChildren();
    panel = createPanel({ root, send, openToken, selectStyle });
    panel.show(
      { family: 'cells', kind: 'cell-style', name: 'alarm', label: undefined, basedOn: undefined },
      cells,
    );
    const link = rowOf('Text style').querySelector<HTMLButtonElement>('.token-link');
    expect(link?.title).toBe('Show the style strong-text');
    link?.click();
    expect(selectStyle).toHaveBeenCalledWith('character-style', 'strong-text');
  });
});
