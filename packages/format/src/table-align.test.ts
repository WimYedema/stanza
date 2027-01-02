import { describe, expect, it } from 'vitest';
import { parseDocument } from './parse.js';
import { serializeDocument } from './serialize.js';

/** The column alignment of tables (ADR 0154). */

const FRONT = '---\nkeimeno-format: 1\n---\n\n';
const tableOf = (text: string) => {
  const parsed = parseDocument(FRONT + text);
  const table = parsed.document.blocks.find((block) => block.type === 'table');
  return { table: table?.type === 'table' ? table : undefined, parsed };
};
const codes = (text: string): string[] => tableOf(text).parsed.diagnostics.map((d) => d.code);

describe('column alignment (ADR 0154)', () => {
  it('reads align from the annotation, - for the paragraph style', () => {
    const { table } = tableOf(
      '<!-- keimeno: #k7m2q9x4zb align="- right center" -->\n| A | B | C |\n| --- | --- | --- |\n| 1 | 2 | 3 |\n',
    );
    expect(table?.align).toEqual(['default', 'right', 'center']);
  });

  it('reads the markers of a pipe table, and writes them as align with plain markers', () => {
    const text = '| A | B | C |\n| :-- | --: | :-: |\n| 1 | 2 | 3 |\n';
    expect(codes(text)).toEqual([]);
    const { table, parsed } = tableOf(text);
    expect(table?.align).toEqual(['left', 'right', 'center']);
    const written = serializeDocument(parsed.document);
    expect(written).toContain('<!-- keimeno: align="left right center" -->');
    expect(written).toContain('| --- | --- | --- |');
    expect(tableOf(written.slice(FRONT.length)).table?.align).toEqual(['left', 'right', 'center']);
  });

  it('puts the annotation before the markers', () => {
    const { table } = tableOf(
      '<!-- keimeno: align="right -" -->\n| A | B |\n| :-: | :-: |\n| 1 | 2 |\n',
    );
    expect(table?.align).toEqual(['right', 'default']);
  });

  it('writes no align when every column is the default', () => {
    const { parsed } = tableOf(
      '<!-- keimeno: align="- -" -->\n| A | B |\n| --- | --- |\n| 1 | 2 |\n',
    );
    expect(serializeDocument(parsed.document)).not.toContain('align');
  });

  it('reports a word that is no alignment, a count that is wrong, and align on another block', () => {
    expect(codes('<!-- keimeno: align="up" -->\n| A |\n| --- |\n| 1 |\n')).toEqual([
      'annotation-invalid-align',
    ]);
    expect(codes('<!-- keimeno: align="right" -->\n| A | B |\n| --- | --- |\n| 1 | 2 |\n')).toEqual(
      ['align-mismatch'],
    );
    expect(codes('<!-- keimeno: align="right" -->\nText.\n')).toEqual(['align-not-table']);
  });
});
