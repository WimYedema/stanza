// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseStylesheet } from '@stanza/format';
import type { StyleKind, StylesWebviewMessage } from '../../shared/styles-protocol.js';
import { createAddForm, type AddForm } from './add.js';

const SOURCE = `keimeno-format: 1
paragraph-styles:
  body: {}
  note: { based-on: body }
character-styles:
  status: { bold: true }
table-styles:
  table: {}
`;
const stylesheet = parseStylesheet(SOURCE).stylesheet;

let form: AddForm;
const send = vi.fn<(message: StylesWebviewMessage) => void>();
const added = vi.fn<(kind: StyleKind, name: string) => void>();

beforeEach(() => {
  send.mockClear();
  added.mockClear();
  form = createAddForm({ send, added });
  document.body.append(form.element);
  form.open('paragraph-style', stylesheet, 'body');
});
afterEach(() => {
  document.body.replaceChildren();
});

const name = (): HTMLInputElement => {
  const found = form.element.querySelector('input');
  if (found === null) throw new Error('No name.');
  return found;
};
const base = (): HTMLSelectElement => {
  const found = form.element.querySelector('select');
  if (found === null) throw new Error('No base.');
  return found;
};
const add = (): void => {
  form.element.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
};
const status = (): string => form.element.querySelector('.status')?.textContent ?? '';

describe('the form for a new style', () => {
  it('is closed until a group opens it, and closes with Cancel or Escape', () => {
    const other = createAddForm({ send, added });
    expect(other.element.hidden).toBe(true);
    expect(form.element.hidden).toBe(false);
    expect(form.openFor()).toBe('paragraph-style');
    form.element.querySelector<HTMLButtonElement>('button[type="button"]')?.click();
    expect(form.element.hidden).toBe(true);
    expect(form.openFor()).toBeUndefined();
    form.open('table-style', stylesheet, 'table');
    name().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(form.element.hidden).toBe(true);
  });

  it('offers the styles of the kind as a base, with the one the group chose first', () => {
    expect([...base().options].map((option) => option.value)).toEqual(['', 'body', 'note']);
    expect(base().value).toBe('body');
    form.open('table-style', stylesheet, 'table');
    expect([...base().options].map((option) => option.value)).toEqual(['', 'table']);
    expect(base().value).toBe('table');
    form.open('character-style', stylesheet, undefined);
    expect(base().value).toBe('');
  });

  it('keeps the base that was chosen when the stylesheet changes', () => {
    base().value = 'note';
    form.update(stylesheet);
    expect(base().value).toBe('note');
  });

  it('asks for a style, and says which one to select', () => {
    name().value = ' tip ';
    base().value = 'note';
    add();
    expect(send).toHaveBeenLastCalledWith({
      type: 'add-style',
      kind: 'paragraph-style',
      name: 'tip',
      basedOn: 'note',
    });
    expect(added).toHaveBeenLastCalledWith('paragraph-style', 'tip');
  });

  it('asks for a style that is based on none', () => {
    form.open('character-style', stylesheet, undefined);
    name().value = 'marker';
    add();
    expect(send).toHaveBeenLastCalledWith({
      type: 'add-style',
      kind: 'character-style',
      name: 'marker',
    });
  });

  it('refuses a name that is not kebab-case, and one that is taken, without asking the host', () => {
    name().value = 'Not Kebab';
    add();
    expect(status()).toContain('small letters, digits and hyphens');
    name().value = 'note';
    add();
    expect(status()).toBe('There is a paragraph style note already.');
    expect(send).not.toHaveBeenCalled();
  });

  it('closes when the style is in the stylesheet', () => {
    name().value = 'tip';
    add();
    form.update(
      parseStylesheet(SOURCE.replace('character-styles', '  tip: {}\ncharacter-styles')).stylesheet,
    );
    expect(form.element.hidden).toBe(true);
  });

  it('shows why a style was refused, only when it was asked for', () => {
    form.refused('Some other change was refused.');
    expect(status()).toBe('');
    name().value = 'tip';
    add();
    form.refused('The change would make the stylesheet invalid.');
    expect(status()).toBe('The change would make the stylesheet invalid.');
  });
});
