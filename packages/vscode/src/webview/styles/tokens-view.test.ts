// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseStylesheet } from '@stanza/format';
import type { Entry } from './families.js';
import { createTokensView, type TokensView } from './tokens-view.js';

const SOURCE = `stanza-format: 1
tokens:
  colors:
    ink: '#1F2328'
    harbour: '#2F4F6F'
  fonts:
    serif: ['Source Serif 4', 'Georgia']
paragraph-styles:
  body: {}
`;
const stylesheet = parseStylesheet(SOURCE).stylesheet;

let root: HTMLElement;
let view: TokensView;
const select = vi.fn<(entry: Entry | undefined) => void>();

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  root = document.createElement('div');
  document.body.append(root);
  select.mockClear();
  view = createTokensView(root, select);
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
      'Colours · 2',
      'Fonts · 1',
    ]);
    expect(token('color:harbour').textContent).toBe('harbour#2F4F6F');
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
