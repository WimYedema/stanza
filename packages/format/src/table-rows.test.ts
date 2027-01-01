import { describe, expect, it } from 'vitest';
import { tableRowKinds, validateDocument } from '@stanza/core';
import { parseDocument } from './parse.js';
import { serializeDocument } from './serialize.js';
import { parseStylesheet } from './stylesheet.js';

/** Group rows and a footer row in a table written by hand (ADR 0184). */

const FRONT = '---\nkeimeno-format: 1\n---\n\n';
const read = (text: string) => {
  const parsed = parseDocument(FRONT + text);
  const [table] = parsed.document.blocks;
  if (table?.type !== 'table') throw new Error('No table.');
  return { table, parsed };
};

const BODY = `| Item | Cost |
| --- | --- |
| Design |  |
| Drawings | 10 |
|  |  |
| Building |  |
| Walls | 20 |
| Total |  |
`;
const BUDGET = `<!-- keimeno: #k7m2q9x4zb group-rows footer-row -->\n${BODY}`;

describe('group rows and a footer row (ADR 0184)', () => {
  it('are read from the annotation and written back', () => {
    const { table, parsed } = read(BUDGET);
    expect(parsed.diagnostics).toEqual([]);
    expect(table).toMatchObject({ groupRows: true, footerRow: true });
    expect(serializeDocument(parsed.document)).toBe(FRONT + BUDGET);
  });

  it('are the rows with text only in their first cell, and the last row', () => {
    expect(tableRowKinds(read(BUDGET).table)).toEqual([
      'group',
      'body',
      'body',
      'group',
      'body',
      'footer',
    ]);
    const plain = read(`<!-- keimeno: #k7m2q9x4zb -->\n${BODY}`).table;
    expect(new Set(tableRowKinds(plain))).toEqual(new Set(['body']));
    const one = read('<!-- keimeno: group-rows -->\n| A |\n| --- |\n| b |\n').table;
    expect(tableRowKinds(one)).toEqual(['body']);
  });

  it('are reported on a block that is no table', () => {
    const { diagnostics } = parseDocument(`${FRONT}<!-- keimeno: footer-row -->\nText.\n`);
    expect(diagnostics.map((d) => d.code)).toEqual(['marked-rows-not-table']);
  });

  it('are not for a table of data, whose rows are records', () => {
    const { table, parsed } = read(BUDGET.replace(' group-rows', ' type="cost" group-rows'));
    expect(new Set(tableRowKinds(table))).toEqual(new Set(['body']));
    const { stylesheet } = parseStylesheet('keimeno-format: 1\n');
    expect(validateDocument(parsed.document, stylesheet).map((d) => d.code)).toContain(
      'marked-rows-of-data',
    );
  });

  it('have their look in the table style', () => {
    const { stylesheet } = parseStylesheet(
      'keimeno-format: 1\ntable-styles:\n  table:\n    footer-row: { italic: true, background: "#EEEEEE" }\n    group-row: { odd: x }\n',
    );
    expect([...stylesheet.tableStyles.values()][0]).toMatchObject({
      footerRow: { text: { italic: true }, background: { kind: 'hex', hex: '#EEEEEE' } },
    });
  });
});
