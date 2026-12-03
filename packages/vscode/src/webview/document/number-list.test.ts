// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NumberSuggestions } from '@stanza/editor';
import { createNumberList, type NumberList } from './number-list.js';

let root: HTMLElement;
let list: NumberList;
const accept = vi.fn<(index: number) => void>();

const OFFERED: NumberSuggestions = {
  kind: 'figure',
  typed: 'Figure 2',
  candidates: [
    { id: 'aaaaaaaaaa', kind: 'figure', number: 'Figure 1', caption: 'The pump house.' },
    { id: 'bbbbbbbbbb', kind: 'figure', number: 'Figure 2', caption: '' },
  ],
  highlighted: 1,
  at: { left: 40, top: 100, bottom: 116 },
};

beforeEach(() => {
  document.body.replaceChildren();
  root = document.createElement('div');
  root.hidden = true;
  document.body.append(root);
  accept.mockClear();
  list = createNumberList(root, accept);
});

const items = (): HTMLElement[] => [...root.querySelectorAll('li')];

describe('the list of numbered figures and tables (item 220)', () => {
  it('shows the candidates under the typed word, with the highlighted one selected', () => {
    list.show(OFFERED);
    expect(root.hidden).toBe(false);
    expect(items().map((item) => item.textContent)).toEqual([
      'Figure 1: The pump house.',
      'Figure 2',
    ]);
    expect(items().map((item) => item.getAttribute('aria-selected'))).toEqual(['false', 'true']);
    expect(root.style.left).toBe('40px');
    expect(root.style.top).toBe('120px');
    expect(root.querySelector('.hint')?.textContent).toContain('Enter or Tab');
  });

  it('says how to choose when nothing is highlighted, and hides when nothing is offered', () => {
    list.show({ ...OFFERED, highlighted: undefined });
    expect(root.querySelector('.hint')?.textContent).toContain('Type its number');
    list.show(undefined);
    expect(root.hidden).toBe(true);
  });

  it('takes a click without taking the focus from the editor', () => {
    list.show(OFFERED);
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    items()[0]?.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
    items()[0]?.click();
    expect(accept).toHaveBeenCalledWith(0);
  });
});
