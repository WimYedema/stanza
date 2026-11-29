// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandResult, EditorCommand, FigureState, StanzaEditor } from '@stanza/editor';
import type { FigurePurpose } from '../shared/protocol.js';
import { createFigurePrompt, type FigurePrompt } from './figure-prompt.js';

let root: HTMLElement;
let prompt: FigurePrompt;
let figure: FigureState | undefined;
let answer: CommandResult = { ok: true };
const run = vi.fn<(command: EditorCommand) => CommandResult>(() => answer);
const focus = vi.fn<() => void>();
const answered = vi.fn<(command: EditorCommand, result: CommandResult) => void>();
const pick = vi.fn<(purpose: FigurePurpose) => void>();

const editor = {
  getContext: () => ({ ...(figure !== undefined ? { figure } : {}) }),
  run,
  focus,
} as unknown as StanzaEditor;

beforeEach(() => {
  root = document.createElement('div');
  root.hidden = true;
  document.body.append(root);
  figure = undefined;
  answer = { ok: true };
  run.mockClear();
  focus.mockClear();
  answered.mockClear();
  pick.mockClear();
  prompt = createFigurePrompt(root, { editor: () => editor, answered, pick });
});
afterEach(() => {
  document.body.replaceChildren();
});

const alt = (): HTMLInputElement => root.querySelector('input[type="text"]') as HTMLInputElement;
const decorative = (): HTMLInputElement =>
  root.querySelector('input[type="checkbox"]') as HTMLInputElement;
const size = (): HTMLSelectElement => root.querySelector('select') as HTMLSelectElement;
const button = (text: string): HTMLButtonElement => {
  const found = [...root.querySelectorAll('button')].find((b) => b.textContent === text);
  if (found === undefined) throw new Error(`No button "${text}".`);
  return found;
};
const enter = (): void => {
  alt().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
};

describe('the figure prompt (ADR 0102)', () => {
  it('inserts a figure with the picked image, its alt text and size', () => {
    prompt.open('../assets/pump.png');
    expect(root.hidden).toBe(false);
    expect(button('Replace image…').hidden).toBe(true);
    alt().value = 'Three tanks';
    size().value = 'half';
    enter();
    const command = {
      type: 'insert-figure',
      src: '../assets/pump.png',
      alt: 'Three tanks',
      decorative: false,
      size: 'half',
    };
    expect(run).toHaveBeenCalledWith(command);
    expect(answered).toHaveBeenCalledWith(command, { ok: true });
    expect(root.hidden).toBe(true);
  });

  it('stays open with the reason when the editor refuses, as for missing alt text', () => {
    answer = { ok: false, reason: 'invalid-argument', message: 'Say what the image shows.' };
    prompt.open('../assets/pump.png');
    enter();
    expect(root.hidden).toBe(false);
    expect(root.querySelector('.hint')?.textContent).toBe('Say what the image shows.');
    expect(answered).not.toHaveBeenCalled();
  });

  it('shows the selected figure and applies what changed to it', () => {
    figure = { id: 'k7m2q9x4zb', src: 'p.png', alt: 'A pump', decorative: false, size: 'full' };
    prompt.open();
    expect(alt().value).toBe('A pump');
    expect(size().value).toBe('full');
    decorative().checked = true;
    decorative().dispatchEvent(new Event('change'));
    expect(alt().disabled).toBe(true);
    button('Apply').click();
    expect(run).toHaveBeenCalledWith({
      type: 'set-figure',
      alt: 'A pump',
      decorative: true,
      size: 'full',
    });
  });

  it('asks for another image for the selected figure', () => {
    figure = { id: 'k7m2q9x4zb', src: 'p.png', alt: 'A pump', decorative: false, size: 'half' };
    prompt.open();
    button('Replace image…').click();
    expect(pick).toHaveBeenCalledWith('replace');
    expect(root.hidden).toBe(true);
    expect(run).not.toHaveBeenCalled();
  });

  it('does not open without a new image or a selected figure, and Cancel changes nothing', () => {
    prompt.open();
    expect(root.hidden).toBe(true);
    prompt.open('p.png');
    button('Cancel').click();
    expect(root.hidden).toBe(true);
    expect(run).not.toHaveBeenCalled();
    expect(focus).toHaveBeenCalled();
  });
});
