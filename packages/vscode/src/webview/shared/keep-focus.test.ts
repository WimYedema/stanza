// @vitest-environment jsdom
import { beforeAll, beforeEach, afterEach, expect, it, vi } from 'vitest';
import { keepFocus } from './keep-focus.js';

const field = (id: string): HTMLElement => {
  const found = document.getElementById(id);
  if (found === null) throw new Error(`No ${id}.`);
  return found;
};

beforeAll(() => {
  keepFocus(window);
});
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<input id="one"><input id="two">';
});
afterEach(() => {
  vi.useRealTimers();
});

/** The window comes to the front, after the browser took the focus off what had it. */
function comeBack(): void {
  (document.activeElement as HTMLElement | null)?.blur();
  window.dispatchEvent(new Event('focus'));
  vi.runAllTimers();
}

it('gives the focus back to what had it when the window comes to the front (B-541)', () => {
  field('one').focus();
  comeBack();
  expect(document.activeElement).toBe(field('one'));
});

it('leaves the focus where the author put it', () => {
  field('one').focus();
  window.dispatchEvent(new Event('focus'));
  field('two').focus();
  vi.runAllTimers();
  expect(document.activeElement).toBe(field('two'));
});

it('gives nothing back after a press beside the fields, or when the field is gone', () => {
  field('one').focus();
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  comeBack();
  expect(document.activeElement).toBe(document.body);
  field('one').focus();
  field('one').remove();
  comeBack();
  expect(document.activeElement).toBe(document.body);
});
