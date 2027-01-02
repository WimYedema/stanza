// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StyleName } from '@stanza/core';
import { parseStylesheet } from '@stanza/format';
import type { NewColor } from '../../shared/styles-protocol.js';
import { createColorPicker, type ColorPicker } from './color-picker.js';

const SOURCE = `keimeno-format: 1
tokens:
  colors:
    ink: '#1F2328'
    harbour: '#2F4F6F'
    sand: '#F4E9D8'
paragraph-styles:
  body: { color: ink }
  lead: { label: Lead paragraph, color: sand }
table-styles:
  table:
    banded-rows: { odd: sand }
`;

let stylesheet = parseStylesheet(SOURCE).stylesheet;
let picker: ColorPicker;
const pick = vi.fn<(name: string | null, added?: NewColor) => void>();
const change = vi.fn<(color: NewColor) => void>();

beforeEach(() => {
  pick.mockClear();
  change.mockClear();
  stylesheet = parseStylesheet(SOURCE).stylesheet;
  picker = createColorPicker({
    title: 'Color',
    stylesheet: () => stylesheet,
    where: () => ({
      place: { kind: 'paragraph-style', style: 'lead' as StyleName },
      property: 'color',
      suggestion: 'Lead paragraph color',
    }),
    pick,
    change,
  });
  document.body.replaceChildren(picker.node);
  picker.show('sand', '(default)');
});
afterEach(() => {
  document.body.replaceChildren();
});

const all = (selector: string): HTMLElement[] => [
  ...picker.node.querySelectorAll<HTMLElement>(selector),
];
const one = (selector: string): HTMLElement => {
  const [found] = all(selector);
  if (found === undefined) throw new Error(`No ${selector}.`);
  return found;
};
const input = (selector: string): HTMLInputElement => one(selector) as HTMLInputElement;
const click = (text: string): void => {
  const found = all('button').find((button) => button.textContent === text);
  if (found === undefined) throw new Error(`No button ${text}.`);
  found.click();
};
const press = (key: string): void => {
  document.activeElement?.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );
};
const focused = (): string => document.activeElement?.textContent ?? '';

describe('the list of colors of a property (ADR 0205)', () => {
  it('shows the color with a swatch, and the colors of the same kind of style first', () => {
    expect(one('.color-button').getAttribute('aria-label')).toBe('Color: sand');
    expect(one('.color-button .swatch').style.background).toBe('rgb(244, 233, 216)');
    one('.color-button').click();
    expect(all('.color-heading').map((heading) => heading.textContent)).toEqual([
      'Used in paragraph styles',
      'Other colors',
    ]);
    expect(all('.color-option').map((option) => option.textContent)).toEqual([
      '(default)',
      'ink',
      'sand',
      'harbour',
    ]);
    expect(focused()).toBe('sand');
  });

  it('shows the color it inherits, and one that is not in the theme', () => {
    picker.show(undefined, '(from base: ink)', 'ink');
    expect(one('.color-text').textContent).toBe('(from base: ink)');
    expect(one('.color-button .swatch').style.background).toBe('rgb(31, 35, 40)');
    picker.show('#123456', '(default)');
    expect(one('.color-text').textContent).toBe('Custom');
    expect(one('.color-button .swatch').style.background).toBe('rgb(18, 52, 86)');
  });

  it('is used with the keys, and Escape gives the focus back', () => {
    one('.color-button').focus();
    press('ArrowDown');
    expect(focused()).toBe('sand');
    press('ArrowDown');
    expect(focused()).toBe('harbour');
    press('Home');
    expect(focused()).toBe('(default)');
    press('ArrowUp');
    expect(focused()).toBe('Change this color…');
    press('i');
    expect(focused()).toBe('ink');
    press('Escape');
    expect(all('.color-list')).toHaveLength(0);
    expect(document.activeElement).toBe(one('.color-button'));
    expect(pick).not.toHaveBeenCalled();
  });

  it('picks a color, or none', () => {
    one('.color-button').click();
    click('harbour');
    expect(pick).toHaveBeenLastCalledWith('harbour');
    one('.color-button').click();
    click('(default)');
    expect(pick).toHaveBeenLastCalledWith(null);
  });

  it('closes by a click outside it', () => {
    one('.color-button').click();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(all('.color-list')).toHaveLength(0);
  });

  it('makes a new color with the suggested name, and says so once it is there', () => {
    one('.color-button').click();
    click('New color…');
    expect(input('.color-name').value).toBe('Lead paragraph color');
    expect(one('.color-saved').textContent).toContain('lead-paragraph-color');
    input('.color-code').value = '#abcdef';
    click('Add and use');
    const added = { name: 'lead-paragraph-color', hex: '#ABCDEF' };
    expect(pick).toHaveBeenLastCalledWith('lead-paragraph-color', added);
    stylesheet = parseStylesheet(
      SOURCE.replace('color: sand', 'color: lead-paragraph-color').replace(
        "    ink: '#1F2328'\n",
        "    ink: '#1F2328'\n    lead-paragraph-color: '#ABCDEF'\n",
      ),
    ).stylesheet;
    picker.show('lead-paragraph-color', '(default)');
    expect(one('.color-said').textContent).toBe(
      'lead-paragraph-color is in the theme, and used here.',
    );
  });

  it('says what else a change reaches, and changes the color everywhere or only here', () => {
    const openChange = (): void => {
      one('.color-button').click();
      click('Change this color…');
      input('.color-code').value = '#FFEECC';
    };
    openChange();
    expect(one('.color-reach').textContent).toMatch(/table.* uses this color too\.$/);
    click('Change it everywhere');
    expect(change).toHaveBeenLastCalledWith({ name: 'sand', hex: '#FFEECC' });
    openChange();
    click('Only here, as a new color');
    expect(pick).toHaveBeenLastCalledWith('lead-paragraph-color', {
      name: 'lead-paragraph-color',
      hex: '#FFEECC',
    });
  });

  it('offers one button for a color that nothing else uses', () => {
    picker.show('harbour', '(default)');
    one('.color-button').click();
    click('Change this color…');
    expect(one('.color-reach').textContent).toBe('Nothing else uses this color.');
    expect(all('.color-buttons button').map((button) => button.textContent)).toEqual([
      'Change it',
      'Cancel',
    ]);
  });
});
