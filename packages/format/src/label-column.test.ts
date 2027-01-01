import { describe, expect, it } from 'vitest';
import { labelColumn, labelShare, validateStylesheet, type StyleName } from '@stanza/core';
import { parseStylesheet } from './stylesheet.js';

/** The width of the label column (ADR 0182), from the file to a part of the table. */

const read = (width: string) =>
  parseStylesheet(`keimeno-format: 1
paragraph-styles:
  body: { size: 10 }
table-styles:
  table: { cell-padding: 5${width === '' ? '' : `, label-width: ${width}`} }
  other: { based-on: table }
`);
const column = (width: string, ...labels: string[]) =>
  labelColumn(read(width).stylesheet, 'other' as StyleName, labels);
const TABLE = 400;

describe('label-width', () => {
  it('fits the longest label when nothing is set, and with auto', () => {
    // 20 characters of 5.5 pt and the padding on both sides.
    expect(column('', 'Name', 'Twenty characters ok')).toEqual({ kind: 'fitted', pt: 120 });
    expect(column('auto', 'Name', 'Twenty characters ok')).toEqual({ kind: 'fitted', pt: 120 });
    expect(labelShare(column('', 'Twenty characters ok'), TABLE)).toBe(0.3);
  });

  it('stays between 15% and 40% of the table', () => {
    expect(labelShare(column('', 'ID'), TABLE)).toBe(0.15);
    expect(labelShare(column('', 'x'.repeat(60)), TABLE)).toBe(0.4);
  });

  it('is a percentage or points, whatever the labels', () => {
    expect(labelShare(column("'25%'", 'x'.repeat(60)), TABLE)).toBe(0.25);
    expect(labelShare(column('25%', 'ID'), TABLE)).toBe(0.25);
    expect(labelShare(column('100', 'ID'), TABLE)).toBe(0.25);
    expect(labelShare(column('1000', 'ID'), TABLE)).toBe(0.9);
  });

  it('is refused when it is something else', () => {
    expect(read('wide').diagnostics.map((d) => d.path)).toContain('table-styles.table.label-width');
    for (const wrong of ['0', '100%', '-4']) {
      expect(
        [...read(wrong).diagnostics, ...validateStylesheet(read(wrong).stylesheet)].some(
          (d) => d.path === 'table-styles.table.label-width',
        ),
      ).toBe(true);
    }
  });
});
