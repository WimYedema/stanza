// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseStylesheet } from '@stanza/format';
import type { Entry } from './families.js';
import type { StylesWebviewMessage } from '../../shared/styles-protocol.js';
import { createTokensView, type TokensView } from './tokens-view.js';

const SOURCE = `keimeno-format: 1
tokens:
  colors:
    ink: '#1F2328'
    harbour: '#2F4F6F'
  fonts:
    serif: ['Source Serif 4', 'Georgia']
paragraph-styles:
  body: { color: ink, font: serif }
  note: { based-on: body, color: ink }
table-styles:
  table:
    banded-rows: { odd: harbour }
`;
const stylesheet = parseStylesheet(SOURCE).stylesheet;

let root: HTMLElement;
let view: TokensView;
const select = vi.fn<(entry: Entry | undefined) => void>();
const send = vi.fn<(message: StylesWebviewMessage) => void>();

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  root = document.createElement('div');
  document.body.append(root);
  select.mockClear();
  send.mockClear();
  view = createTokensView(root, select, send);
  view.show(stylesheet);
});
afterEach(() => {
  document.body.replaceChildren();
});

const token = (key: string): HTMLButtonElement => {
  const found = root.querySelector<HTMLButtonElement>(`[data-key="${key}"]`);
  if (found === null) throw new Error(`No ${key}.`);
  return found;
};

describe('the tokens of the Theme view (ADR 0107)', () => {
  it('lists the colours and the fonts, each with its value', () => {
    expect([...root.querySelectorAll('h2')].map((h) => h.textContent)).toEqual([
      'Colors · 2',
      'Fonts · 1',
    ]);
    expect(token('color:harbour').textContent).toBe('harbour#2F4F6F1 style');
    expect(token('color:harbour').querySelector<HTMLElement>('.swatch')?.style.background).toBe(
      'rgb(47, 79, 111)',
    );
    expect(token('font:serif').querySelector('.value')?.textContent).toBe(
      'Source Serif 4, Georgia',
    );
  });

  it('selects a token for the inspector, by a click or from a link to it', () => {
    token('color:ink').click();
    expect(select).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'color', name: 'ink' }),
    );
    expect(token('color:ink').getAttribute('aria-pressed')).toBe('true');
    view.select('font', 'serif');
    expect(view.selected()?.name).toBe('serif');
  });

  it('filters by Find, and drops a selection that is gone', () => {
    view.setFind('HAR');
    expect(root.querySelectorAll('.token')).toHaveLength(1);
    view.setFind('');
    token('color:ink').click();
    view.show(parseStylesheet(SOURCE.replace("    ink: '#1F2328'\n", '')).stylesheet);
    expect(select).toHaveBeenLastCalledWith(undefined);
  });
});

describe('how much each token is used, and new tokens (ADR 0107)', () => {
  const form = (): HTMLFormElement => {
    const found = root.querySelector('form');
    if (found === null) throw new Error('No form.');
    return found;
  };
  const field = (title: string): HTMLInputElement => {
    const found = form().querySelector<HTMLInputElement>(`input[aria-label="${title}"]`);
    if (found === null) throw new Error(`No field ${title}.`);
    return found;
  };
  const open = (kind: 'color' | 'font'): void => {
    root.querySelector<HTMLButtonElement>(`[data-new-token="${kind}"]`)?.click();
  };
  const fill = (name: string, title: 'Hex code' | 'Families', value: string): void => {
    field('Name').value = name;
    field(title).value = value;
    form().requestSubmit();
  };
  const status = (): string => form().querySelector('.status')?.textContent ?? '';

  it('says how many styles use each token', () => {
    expect(token('color:ink').querySelector('.used')?.textContent).toBe('2 styles');
    expect(token('font:serif').querySelector('.used')?.textContent).toBe('1 style');
    view.show(
      parseStylesheet(SOURCE.replace('    banded-rows: { odd: harbour }\n', '')).stylesheet,
    );
    expect(token('color:harbour').querySelector('.used')?.textContent).toBe('Not used');
  });

  it('has a button for a new token at the end of each kind, which opens a form there', () => {
    const groups = [...root.querySelectorAll<HTMLElement>('.token-group')];
    expect(
      groups.map((group) => group.querySelector('.token-list')?.lastElementChild?.textContent),
    ).toEqual(['+ New color', '+ New font']);
    open('font');
    expect(form().closest<HTMLElement>('.token-group')?.dataset['kind']).toBe('font');
    expect(field('Families').placeholder).toBe('Calibri, Arial');
    form().querySelector<HTMLButtonElement>('button[type="button"]')?.click();
    expect(root.querySelector('form')).toBeNull();
  });

  it('adds a colour in capitals and a font as a list, with names typed as people write them', () => {
    open('color');
    fill('Warning background', 'Hex code', '#abcdef');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['tokens', 'colors', 'warning-background'],
      value: '#ABCDEF',
    });
    open('font');
    fill('Code', 'Families', 'Consolas, Courier New');
    expect(send).toHaveBeenLastCalledWith({
      type: 'set',
      path: ['tokens', 'fonts', 'code'],
      value: ['Consolas', 'Courier New'],
    });
  });

  it('gives a name that is taken a number', () => {
    open('color');
    fill('Ink', 'Hex code', '#000000');
    expect(send).toHaveBeenLastCalledWith(
      expect.objectContaining({ path: ['tokens', 'colors', 'ink-2'] }),
    );
  });

  it('asks for a missing name or value', () => {
    open('color');
    fill(' ', 'Hex code', '#000000');
    expect(status()).toBe('Give the color a name, such as Warning background.');
    fill('Accent', 'Hex code', 'blue');
    expect(status()).toContain('Write a color as # and six digits');
    open('font');
    fill('', 'Families', 'Arial');
    expect(status()).toBe('Give the font a name, such as Body text.');
    fill('Code', 'Families', ' , ');
    expect(status()).toBe('A font needs at least one family.');
    expect(send).not.toHaveBeenCalled();
  });

  it('closes the form and selects the token once it is in the stylesheet', () => {
    open('color');
    fill('accent', 'Hex code', '#abcdef');
    view.show(
      parseStylesheet(
        SOURCE.replace("    ink: '#1F2328'\n", "    ink: '#1F2328'\n    accent: '#ABCDEF'\n"),
      ).stylesheet,
    );
    expect(root.querySelector('form')).toBeNull();
    expect(view.selected()?.name).toBe('accent');
    expect(select).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'accent' }));
  });

  it('says in the form why a new token was refused', () => {
    open('color');
    view.refused('The change would make the stylesheet invalid.');
    expect(status()).toBe('The change would make the stylesheet invalid.');
  });

  it('selects no token from the breadcrumb', () => {
    token('color:ink').click();
    view.clearSelection('font');
    expect(view.selected()).toBeUndefined();
    expect(select).toHaveBeenLastCalledWith(undefined);
  });
});
