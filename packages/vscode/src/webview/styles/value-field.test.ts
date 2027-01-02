// @vitest-environment jsdom
import { SLOT_TOKENS, type SlotPart } from '@stanza/core';
import { slotParts, slotSource } from '@stanza/format';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NewProperty, ProjectProperties } from '../../shared/styles-protocol.js';
import { caretIn, putCaret, redrawKeepingFocus } from '../shared/dom.js';
import { createValueField, type PageValues } from './value-field.js';

const PAGE = 'Page [1](keimeno:page) of [1](keimeno:pages)';
const PROPERTIES: ProjectProperties = {
  listed: true,
  fields: [{ name: 'client', label: 'Our client' }],
};

function open(source: string, properties: ProjectProperties | undefined = PROPERTIES) {
  const changes: string[] = [];
  const declare = vi.fn();
  const adding = vi.fn((_: NewProperty, change: () => void) => {
    change();
  });
  const values: PageValues = { properties: () => properties, declare, adding };
  const field = createValueField({
    title: 'Text',
    parts: slotParts(source),
    tokens: SLOT_TOKENS,
    values,
    change: (parts: readonly SlotPart[]) => changes.push(slotSource(parts)),
  });
  document.body.replaceChildren(field.node);
  const text = field.node.querySelector<HTMLElement>('.value-text');
  if (text === null) throw new Error('No text.');
  const key = (init: KeyboardEventInit, on: Element = text): void => {
    on.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
  };
  const press = (label: string): void => {
    const found = [...field.node.querySelectorAll('button')].find((b) => b.textContent === label);
    if (found === undefined) throw new Error(`No button ${label}.`);
    found.click();
  };
  const formInput = (): HTMLInputElement => {
    const input = field.node.querySelector('input');
    if (input === null) throw new Error('No form.');
    return input;
  };
  const at = (place: number): void => {
    text.focus();
    putCaret(text, place);
  };
  return { field, text, changes, declare, adding, key, press, formInput, at };
}

afterEach(() => {
  document.body.replaceChildren();
});

/** An event of the clipboard, which jsdom does not have. */
function clipboard(type: string, data: Record<string, string>): Event {
  return Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
    clipboardData: {
      getData: (kind: string) => data[kind] ?? '',
      setData: (kind: string, value: string) => {
        data[kind] = value;
      },
    },
  });
}

describe('a text of a page with values (ADR 0206)', () => {
  it('shows values as labels that a screen reader names, and not the links', () => {
    const { text } = open(PAGE);
    expect(text.textContent).toBe('Page Page number of Number of pages');
    const label = text.querySelector('.value');
    expect(label?.getAttribute('aria-label')).toBe('Page number, filled in');
    expect(label?.getAttribute('contenteditable')).toBe('false');
  });

  it('writes nothing for a text that is opened and not changed', () => {
    const { text, changes, key } = open('[Untitled](keimeno:title) [x](keimeno:unknown)');
    expect(text.textContent).toBe('Title [x](keimeno:unknown)');
    text.focus();
    key({ key: 'Enter' });
    text.blur();
    expect(changes).toEqual([]);
  });

  it('inserts a value at the cursor, by the keyboard, with the cursor after it', () => {
    const { text, changes, key, press, at } = open('by ');
    at(3);
    press('Insert');
    expect(document.activeElement?.textContent).toBe('Title');
    key({ key: 'o' }, document.activeElement ?? text);
    expect(document.activeElement?.textContent).toBe('Our client');
    (document.activeElement as HTMLElement).click();
    expect(changes).toEqual(['by [](keimeno:field:client)']);
    expect(text.textContent).toBe('by Our client');
    expect(document.activeElement).toBe(text);
    expect(caretIn(text)).toEqual([4, 4]);
  });

  it('makes a pasted link a label, and copies a label as its link', () => {
    const { text, changes, key, at } = open('by ');
    at(3);
    text.dispatchEvent(clipboard('paste', { 'text/plain': '[](keimeno:authors),\nme' }));
    expect(text.textContent).toBe('by Authors, me');
    key({ key: 'Enter' });
    expect(changes).toEqual(['by [](keimeno:authors), me']);
    const range = document.createRange();
    range.selectNodeContents(text);
    document.getSelection()?.removeAllRanges();
    document.getSelection()?.addRange(range);
    const data: Record<string, string> = {};
    text.dispatchEvent(clipboard('cut', data));
    expect(data['text/plain']).toBe('by [](keimeno:authors), me');
    expect(text.textContent).toBe('');
  });

  it('sets what shows when a value is empty, and takes a value out', () => {
    const { changes, key, press, formInput, at } = open('[Untitled](keimeno:title) x');
    at(1);
    key({ key: 'ArrowDown', altKey: true });
    expect(formInput().value).toBe('Untitled');
    formInput().value = '[No] title';
    press('Done');
    expect(changes).toEqual(['[No title](keimeno:title) x']);
    key({ key: 'ArrowDown', altKey: true });
    press('Take out');
    expect(changes.at(-1)).toBe(' x');
  });

  it('marks a property that the project does not declare, and declares it', () => {
    const { text, field, declare, press } = open('[](keimeno:field:cost-center)');
    expect(text.querySelector('.value')?.classList.contains('undeclared')).toBe(true);
    expect(field.node.textContent).toContain('The project does not declare Cost center.');
    press('Declare it');
    expect(declare).toHaveBeenCalledWith({ name: 'cost-center', label: 'Cost center' });
    // Without a list of properties, a project reports none.
    const free = open('[](keimeno:field:cost-center)', { listed: false, fields: [] });
    expect(free.field.node.textContent).not.toContain('does not declare');
  });

  it('makes a new property, and refuses a name that is taken or that the program uses', () => {
    const { field, changes, adding, press, formInput } = open('');
    press('Insert');
    press('New property…');
    for (const [name, reason] of [
      ['', 'Give the property a name'],
      ['Client', 'is there already'],
      ['Title', 'is there already'],
      ['Reviews', 'uses the name reviews itself'],
    ] as const) {
      formInput().value = name;
      press('Add and insert');
      expect(field.node.querySelector('.status')?.textContent).toContain(reason);
    }
    formInput().value = '2nd reader';
    press('Add and insert');
    expect(adding.mock.lastCall?.[0]).toEqual({ name: 'property-2nd-reader', label: '2nd reader' });
    expect(changes).toEqual(['[](keimeno:field:property-2nd-reader)']);
  });

  it('keeps the cursor when the panel is drawn again', () => {
    const { at } = open(PAGE);
    at(6);
    redrawKeepingFocus(document.body, () => {
      open(PAGE);
    });
    const text = document.querySelector<HTMLElement>('.value-text');
    expect(document.activeElement).toBe(text);
    expect(text === null ? undefined : caretIn(text)).toEqual([6, 6]);
  });
});
