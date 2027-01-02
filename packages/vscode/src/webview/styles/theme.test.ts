// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseStylesheet } from '@stanza/format';
import type { StylesWebviewMessage } from '../../shared/styles-protocol.js';
import { entriesOf, type Entry } from './families.js';
import { createThemePanel, placeText, type ThemePanel } from './theme.js';

const stylesheet = parseStylesheet(`keimeno-format: 1
tokens:
  colors:
    brand: '#2E75B6'
    spare: '#000000'
  fonts:
    body: ['Calibri', 'Arial']
paragraph-styles:
  body:
    font: body
    color: brand
    variants:
      strong: { color: brand }
table-styles:
  table:
    border:
      outer: { width: 1, color: brand }
      inside-horizontal: { width: 0.5, color: brand }
`).stylesheet;

const entry = (name: string, kind: 'color' | 'font'): Entry => {
  const found = entriesOf(stylesheet).find(
    (candidate) => candidate.name === name && candidate.kind === kind,
  );
  if (found === undefined) throw new Error(`No token ${name}.`);
  return found;
};

let root: HTMLElement;
let panel: ThemePanel;
const send = vi.fn<(message: StylesWebviewMessage) => void>();

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  send.mockClear();
  panel = createThemePanel({ root, send });
});
afterEach(() => {
  document.body.replaceChildren();
});

const input = (index: number): HTMLInputElement => {
  const found = root.querySelectorAll('input')[index];
  if (found === undefined) throw new Error(`No input ${String(index)}.`);
  return found;
};
const type = (field: HTMLInputElement, value: string): void => {
  field.value = value;
  field.dispatchEvent(new Event('change'));
};
const status = (): string => root.querySelector('.status')?.textContent ?? '';
/** The inputs: the swatch, the color and the families. */
const SWATCH = 0;
const COLOR = 1;
const FAMILIES = 2;

describe('the theme panel', () => {
  it('is hidden outside the Theme tab', () => {
    expect(panel.show(entry('brand', 'color'), 'paragraphs', stylesheet)).toBe(false);
    expect(root.hidden).toBe(true);
  });

  it('shows the value of a color token and sets a new one in capitals', () => {
    expect(panel.show(entry('brand', 'color'), 'theme', stylesheet)).toBe(true);
    expect(input(COLOR).value).toBe('#2E75B6');
    expect(input(SWATCH).hidden).toBe(false);
    type(input(COLOR), '#1a2b3c');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['tokens', 'colors', 'brand'],
      value: '#1A2B3C',
    });
  });

  it('sets the color from the swatch', () => {
    panel.show(entry('brand', 'color'), 'theme', stylesheet);
    type(input(SWATCH), '#00ff00');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['tokens', 'colors', 'brand'],
      value: '#00FF00',
    });
  });

  it('refuses a color that is not #RRGGBB and shows the value again', () => {
    panel.show(entry('brand', 'color'), 'theme', stylesheet);
    type(input(COLOR), 'red');
    expect(send).not.toHaveBeenCalled();
    expect(status()).toBe('A color is written as #RRGGBB.');
    expect(input(COLOR).value).toBe('#2E75B6');
  });

  it('shows the families of a font token and sets them as a list', () => {
    panel.show(entry('body', 'font'), 'theme', stylesheet);
    expect(input(FAMILIES).value).toBe('Calibri, Arial');
    type(input(FAMILIES), 'Georgia,  Times New Roman');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['tokens', 'fonts', 'body'],
      value: ['Georgia', 'Times New Roman'],
    });
  });

  it('refuses a font without a family', () => {
    panel.show(entry('body', 'font'), 'theme', stylesheet);
    type(input(FAMILIES), ' , ');
    expect(send).not.toHaveBeenCalled();
    expect(status()).toBe('A font needs at least one family.');
  });

  it('is hidden when no token is selected', () => {
    expect(panel.show(undefined, 'theme', stylesheet)).toBe(false);
    expect(root.hidden).toBe(true);
  });

  it('has the breadcrumb of the theme, the kind and the token, the first two links', () => {
    const selectKind = vi.fn();
    root.replaceChildren();
    panel = createThemePanel({ root, send, selectKind });
    panel.show(entry('brand', 'color'), 'theme', stylesheet);
    expect(root.querySelector('.breadcrumb')?.textContent).toBe('Theme › Colours › brand');
    const crumbs = root.querySelectorAll<HTMLButtonElement>('.breadcrumb .crumb');
    crumbs[1]?.click();
    expect(selectKind).toHaveBeenLastCalledWith('color');
    crumbs[0]?.click();
    expect(selectKind).toHaveBeenLastCalledWith(undefined);
  });

  it('lists every place that uses the token, each a link, and what a change reaches', () => {
    const openPlace = vi.fn();
    root.replaceChildren();
    panel = createThemePanel({ root, send, openPlace });
    panel.show(entry('brand', 'color'), 'theme', stylesheet);
    const items = [...root.querySelectorAll('.used-by li')].map((item) => item.textContent);
    expect(items).toEqual([
      'body: color',
      'body › Strong: color',
      'table › Borders: outer, inside horizontal',
    ]);
    root.querySelectorAll<HTMLButtonElement>('.place-link')[2]?.click();
    expect(openPlace).toHaveBeenLastCalledWith({
      kind: 'table-style',
      style: 'table',
      part: 'borders',
    });
    expect(root.querySelector('.reach')?.textContent).toBe(
      'A change of its value reaches all 3 places, in every document of the project.',
    );
    panel.show(entry('spare', 'color'), 'theme', stylesheet);
    expect(root.querySelectorAll('.used-by li')).toHaveLength(0);
    expect(root.querySelector('.reach')?.textContent).toBe('No style or page layout uses it yet.');
  });

  it('shows the reason a change was refused', () => {
    panel.show(entry('brand', 'color'), 'theme', stylesheet);
    panel.refused('The change would make the stylesheet invalid.');
    expect(status()).toBe('The change would make the stylesheet invalid.');
  });
});

describe('a place that uses a token, in a few words', () => {
  it('names the style, its mark or part, and the area of a page layout', () => {
    const name = 'cover-page' as never;
    expect(placeText({ kind: 'page-layout', template: name, area: 'cover' })).toBe(
      'Page layout cover-page › Cover',
    );
    expect(placeText({ kind: 'table-style', style: name, part: 'banded-rows' })).toBe(
      'cover-page › Banded rows',
    );
    expect(placeText({ kind: 'diagrams' })).toBe('Diagrams');
  });
});
