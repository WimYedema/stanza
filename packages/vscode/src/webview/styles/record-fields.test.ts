// @vitest-environment jsdom
import { parseStylesheet, setProperty } from '@stanza/format';
import { describe, expect, it, vi } from 'vitest';
import type { StylesWebviewMessage } from '../../shared/styles-protocol.js';
import { linesOf, recordFieldsCard } from './record-fields.js';

/** The choice of how the properties of records are drawn (ADR 0180). */

const RESERVED = ['body', 1, 2, 3, 4, 5, 6, 'list-bulleted', 'list-numbered', 'code'].map((name) =>
  typeof name === 'number' ? `heading-${String(name)}` : name,
);
const SOURCE = `keimeno-format: 1
paragraph-styles:
${RESERVED.map((name) => `  ${name}: {}\n`).join('')}table-styles:
  table: {}
`;
const sheetOf = (text: string) => parseStylesheet(text).stylesheet;

/** The text after the messages, as the host writes them one by one. */
const after = (text: string, messages: readonly StylesWebviewMessage[]): string =>
  messages.reduce((now, message) => {
    if (message.type !== 'set') throw new Error('Not a set.');
    const edited = setProperty(now, message.path, message.value);
    if (!edited.ok) throw new Error(edited.message);
    return edited.text;
  }, text);

function card(text: string) {
  const send = vi.fn<(message: StylesWebviewMessage) => void>();
  const openStyle = vi.fn();
  const root = document.createElement('div');
  root.append(...recordFieldsCard(sheetOf(text), send, openStyle));
  const select = (label: string) =>
    root.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`);
  const choose = (label: string, value: string): void => {
    const found = select(label);
    if (found === null) throw new Error(`No ${label}.`);
    found.value = value;
    found.dispatchEvent(new Event('change'));
  };
  return { send, openStyle, root, select, choose };
}

describe('the properties of a record in the Styles view', () => {
  it('are a table until Lines is chosen, which writes the styles it needs', () => {
    const { choose, select, send } = card(SOURCE);
    expect(select('Draw properties as')?.value).toBe('table');
    expect(select('Line style')).toBeNull();
    choose('Draw properties as', 'lines');
    const messages = send.mock.calls.map(([message]) => message);
    expect(messages).toHaveLength(3);
    const lines = after(SOURCE, messages);
    expect(parseStylesheet(lines, { looks: false }).diagnostics).toEqual([]);
    expect(sheetOf(lines).recordFields).toEqual({ style: 'record-field', label: 'field-label' });
    // Another time the styles are there, with what the author made of them.
    expect(linesOf(sheetOf(lines))).toHaveLength(1);
  });

  it('offer the styles with a hanging indent, and none for the label', () => {
    const lines = after(SOURCE, linesOf(sheetOf(SOURCE)));
    const { choose, openStyle, root, select, send } = card(lines);
    expect(select('Draw properties as')?.value).toBe('lines');
    expect([...(select('Line style')?.options ?? [])].map((each) => each.value)).toEqual([
      'record-field',
    ]);
    choose('Label style', '');
    expect(send).toHaveBeenLastCalledWith({ type: 'unset', path: ['record-fields', 'label'] });
    choose('Draw properties as', 'table');
    expect(send).toHaveBeenLastCalledWith({ type: 'unset', path: ['record-fields'] });
    root.querySelector('button')?.click();
    expect(openStyle).toHaveBeenCalledWith('paragraph-style', 'record-field');
  });
});
