import {
  RESERVED_PARAGRAPH_STYLES,
  checkStylesheetLooks,
  styleReferences,
  type StyleName,
} from '@stanza/core';
import { describe, expect, it } from 'vitest';
import { parseStylesheet } from './stylesheet.js';

/** `record-fields` of a stylesheet (ADR 0180): properties of records drawn as lines. */

const sheet = (fields: string, line = '{ indent-left: 90, first-line-indent: -90 }') =>
  parseStylesheet(
    `keimeno-format: 1\nparagraph-styles:\n${RESERVED_PARAGRAPH_STYLES.map(
      (name) => `  ${name}: {}\n`,
    ).join(
      '',
    )}  line: ${line}\ncharacter-styles:\n  loud: { bold: true }\ntable-styles:\n  table: {}\n${fields}`,
  );
const problems = (fields: string) =>
  sheet(fields).diagnostics.map(({ code, path }) => [code, path]);

describe('record-fields', () => {
  it('names a paragraph style, and a character style when the label has one', () => {
    expect(sheet('record-fields: { style: line, label: loud }\n')).toMatchObject({
      stylesheet: { recordFields: { style: 'line', label: 'loud' } },
      diagnostics: [],
    });
    expect(sheet('record-fields: { style: line }\n').stylesheet.recordFields).toEqual({
      style: 'line',
    });
    expect(sheet('').stylesheet.recordFields).toBeUndefined();
  });

  it('needs styles that are there', () => {
    expect(problems('record-fields: { style: lines, label: louder }\n')).toEqual([
      ['unknown-record-fields-style', 'record-fields.style'],
      ['unknown-record-fields-label', 'record-fields.label'],
    ]);
    expect(problems('record-fields: { label: loud }\n')).toEqual([
      ['missing-property', 'record-fields.style'],
    ]);
  });

  it('keeps its styles from being deleted', () => {
    const { stylesheet } = sheet('record-fields: { style: line, label: loud }\n');
    expect(styleReferences(stylesheet, 'paragraph', 'line' as StyleName)).toEqual([
      'The properties of records are drawn in it.',
    ]);
    expect(styleReferences(stylesheet, 'character', 'loud' as StyleName)).toHaveLength(1);
  });

  it('warns of a style without a hanging indent, and not that its lines are close', () => {
    const codes = (line?: string) =>
      checkStylesheetLooks(sheet('record-fields: { style: line }\n', line).stylesheet)
        .filter(({ path }) => path?.startsWith('paragraph-styles.line') === true)
        .map(({ code }) => code);
    expect(codes()).toEqual([]);
    expect(codes('{ indent-left: 90 }')).toEqual(['record-fields-not-aligned']);
  });
});
