import { describe, expect, it } from 'vitest';
import { addContentsStyles } from './contents-styles.js';
import { parseStylesheet } from './stylesheet.js';

const sheet = (styles: string): string =>
  `stanza-stylesheet: 1\nparagraph-styles:\n  body: { size: 10 }\n${styles}\ntable-styles: {}\n`;

const added = (source: string, depth: number): string => {
  const result = addContentsStyles(source, depth);
  if (!result.ok) throw new Error(result.message);
  const before = parseStylesheet(source).diagnostics;
  expect(parseStylesheet(result.text).diagnostics).toEqual(before);
  return result.text;
};

describe('addContentsStyles (B-525)', () => {
  it('goes on with the step of the indents that are there, and keeps the rest of the text', () => {
    const source = sheet(
      [
        '  toc-1: { based-on: body }',
        '  toc-2: { based-on: toc-1, indent-left: 12 } # one step',
        '  toc-3: { based-on: toc-1, indent-left: 24 }',
      ].join('\n'),
    );
    const text = added(source, 5);
    expect(text).toContain('indent-left: 12 } # one step');
    const styles = parseStylesheet(text).stylesheet.paragraphStyles;
    const of = (name: string) => [...styles].find(([key]) => key === name)?.[1];
    expect(of('toc-4')).toMatchObject({ basedOn: 'toc-3', paragraph: { indentLeftPt: 36 } });
    expect(of('toc-5')).toMatchObject({ basedOn: 'toc-4', paragraph: { indentLeftPt: 48 } });
  });

  it('starts from the body style in a stylesheet without any', () => {
    const styles = parseStylesheet(added(sheet(''), 2)).stylesheet.paragraphStyles;
    const of = (name: string) => [...styles].find(([key]) => key === name)?.[1];
    expect(of('toc-1')).toMatchObject({ basedOn: 'body' });
    expect(of('toc-2')).toMatchObject({ basedOn: 'toc-1', paragraph: { indentLeftPt: 18 } });
  });

  it('leaves a stylesheet that has them as it was', () => {
    const source = sheet('  toc-1: { based-on: body }');
    expect(addContentsStyles(source, 1)).toEqual({ ok: true, text: source });
  });
});
