import { describe, expect, it } from 'vitest';
import { resolveCellStyle, validateStylesheet, type StyleName } from '@stanza/core';
import { parseStylesheet } from './stylesheet.js';

/** The cell styles of a stylesheet (ADR 0181), read from the file and checked. */

const sheet = (cells: string): string => `keimeno-format: 1
tokens:
  colors: { alarm: '#F9DEDA' }
paragraph-styles:
  body: {}
character-styles:
  loud: { bold: true }
table-styles:
  table: {}
cell-styles:
${cells}`;

const cellProblems = (cells: string): string[] =>
  validateStylesheet(parseStylesheet(sheet(cells)).stylesheet)
    .filter((d) => d.path?.startsWith('cell-styles') === true)
    .map((d) => `${d.code} ${d.path ?? ''}`);

describe('cell styles', () => {
  it('have a background and a character style, their own or of their base', () => {
    const read = parseStylesheet(
      sheet(
        '  alarm: { label: Alarm, background: alarm, text: loud }\n  mild: { based-on: alarm }\n',
      ),
    );
    expect(read.diagnostics.filter((d) => d.path?.startsWith('cell-styles') === true)).toEqual([]);
    expect(resolveCellStyle(read.stylesheet, 'mild' as StyleName)).toEqual({
      background: { kind: 'token', name: 'alarm' },
      textStyle: 'loud',
    });
  });

  it('have nothing else', () => {
    const { diagnostics } = parseStylesheet(sheet('  alarm: { padding: 4 }\n'));
    expect(diagnostics.some((d) => d.path === 'cell-styles.alarm.padding')).toBe(true);
  });

  it('are checked: the color, the character style and the base exist', () => {
    expect(cellProblems('  alarm: { background: alarm, text: loud }\n')).toEqual([]);
    expect(cellProblems('  alarm: { background: nowhere }\n')).toEqual([
      'unknown-token cell-styles.alarm.background',
    ]);
    expect(cellProblems('  alarm: { text: body }\n')).toEqual([
      'unknown-cell-text-style cell-styles.alarm.text',
    ]);
    expect(cellProblems('  alarm: { based-on: gone }\n')).toHaveLength(1);
  });
});
