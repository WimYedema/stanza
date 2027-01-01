import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseStylesheet } from './stylesheet.js';

const base = readFileSync(
  new URL('../../../fixtures/example-project/styles/default.yaml', import.meta.url),
  'utf8',
);

const withValues = (values: string) => parseStylesheet(`${base}\nvalues:\n${values}`);
const problems = (values: string) => withValues(values).diagnostics.map((d) => [d.code, d.path]);

describe('the values of the stylesheet (ADR 0111)', () => {
  it('are left to the defaults when the stylesheet says nothing', () => {
    expect(parseStylesheet(base).stylesheet.values).toBeUndefined();
  });

  it('reads the marks of numbers, the pattern of dates and the words for yes, no and no value', () => {
    const parsed = withValues(
      "  number: { decimal: ',', group: '.' }\n  date: 'D-M-YYYY'\n  yes-no: [ja, nee]\n  none: Geen\n",
    );
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.stylesheet.values).toEqual({
      number: { decimal: ',', group: '.' },
      date: 'D-M-YYYY',
      yesNo: ['ja', 'nee'],
      none: 'Geen',
      unit: 'header',
    });
  });

  it('gives what is left out its default', () => {
    const parsed = withValues("  number: { group: ' ' }\n");
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.stylesheet.values).toEqual({
      number: { decimal: '.', group: ' ' },
      date: 'YYYY-MM-DD',
      yesNo: ['yes', 'no'],
      none: 'None',
      unit: 'header',
    });
    expect(withValues("  number: { decimal: ',', group: }\n").stylesheet.values?.number).toEqual({
      decimal: ',',
      group: '',
    });
  });

  it('reports marks that could be read as part of a number, or as each other', () => {
    expect(problems("  number: { decimal: '', group: '1' }\n")).toEqual([
      ['invalid-value', 'values.number.decimal'],
      ['invalid-value', 'values.number.group'],
    ]);
    expect(problems("  number: { decimal: ',', group: ',' }\n")).toEqual([
      ['invalid-value', 'values.number'],
    ]);
    expect(problems("  number: { point: ',' }\n")).toEqual([
      ['unknown-property', 'values.number.point'],
    ]);
  });

  it('reads where the unit of a column goes, and reports any other place (ADR 0188)', () => {
    expect(withValues('  unit: value\n').stylesheet.values?.unit).toBe('value');
    expect(problems('  unit: footer\n')).toEqual([['invalid-value', 'values.unit']]);
    expect(withValues('  unit: footer\n').stylesheet.values?.unit).toBe('header');
  });

  it('reports an empty word for no value, with the default in its place (ADR 0184)', () => {
    expect(problems("  none: ' '\n")).toEqual([['invalid-value', 'values.none']]);
    expect(withValues("  none: ''\n").stylesheet.values?.none).toBe('None');
  });

  it('reports a date pattern that is not one, with the default in its place', () => {
    expect(problems("  date: 'YY-MM-DD'\n")).toEqual([['invalid-value', 'values.date']]);
    expect(problems("  date: 'MM-YYYY'\n")).toEqual([['invalid-value', 'values.date']]);
    expect(problems("  date: 'D M D YYYY'\n")).toEqual([['invalid-value', 'values.date']]);
    expect(withValues("  date: 'YY-MM-DD'\n").stylesheet.values?.date).toBe('YYYY-MM-DD');
  });

  it('reports yes and no that are not two different words', () => {
    expect(problems('  yes-no: [ja]\n')).toEqual([['invalid-type', 'values.yes-no']]);
    expect(problems('  yes-no: ja\n')).toEqual([['invalid-type', 'values.yes-no']]);
    expect(problems('  yes-no: [ja, ja]\n')).toEqual([['invalid-value', 'values.yes-no']]);
    expect(problems('  colour: red\n')).toEqual([['unknown-property', 'values.colour']]);
  });
});
