// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StanzaEditor } from '@stanza/editor';
import { createTermPrompt, type TermPrompt } from './term-prompt.js';

let root: HTMLElement;
let prompt: TermPrompt;
const focus = vi.fn<() => void>();
const define = vi.fn<(definition: string) => void>();
const editor = {
  focus,
  selectionBox: () => ({ top: 100, bottom: 120, left: 40 }),
} as unknown as StanzaEditor;

beforeEach(() => {
  root = document.createElement('div');
  root.hidden = true;
  document.body.append(root);
  focus.mockClear();
  define.mockClear();
  prompt = createTermPrompt(root, { editor: () => editor });
});
afterEach(() => {
  document.body.replaceChildren();
});

const input = (): HTMLInputElement => {
  const found = root.querySelector('input');
  if (found === null) throw new Error('No field.');
  return found;
};
const type = (value: string, key = 'Enter'): void => {
  input().value = value;
  input().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
};

describe('the prompt of Define term (ADR 0163)', () => {
  it('asks for a definition under the term and gives it, staying in the document', () => {
    prompt.open('weir', define);
    expect(root.hidden).toBe(false);
    expect(root.textContent).toContain('Define weir');
    expect(root.style.top).toBe('126px');
    expect(document.activeElement).toBe(input());
    type('  A low   dam. ');
    expect(define).toHaveBeenCalledExactlyOnceWith('A low dam.');
    expect(root.hidden).toBe(true);
    expect(focus).toHaveBeenCalled();
  });

  it('takes an empty definition, and Escape gives the term up', () => {
    prompt.open('weir', define);
    type('');
    expect(define).toHaveBeenCalledExactlyOnceWith('');
    define.mockClear();
    prompt.open('pump', define);
    type('A machine.', 'Escape');
    expect(define).not.toHaveBeenCalled();
    expect(root.hidden).toBe(true);
  });
});
