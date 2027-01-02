import { describe, expect, it } from 'vitest';
import { formatAnnotation, parseAnnotation } from './annotation.js';

const ID = 'k7m2q9x4zb';

describe('parseAnnotation', () => {
  it('reads id, style, and widths', () => {
    const parsed = parseAnnotation(`<!-- keimeno: #${ID} .table-grid widths="30 70" -->`, 1);
    expect(parsed?.annotation).toEqual({ id: ID, style: 'table-grid', widths: [30, 70] });
    expect(parsed?.diagnostics).toEqual([]);
  });

  it('ignores indentation and token order', () => {
    const parsed = parseAnnotation(`   <!-- keimeno: .cover-title #${ID} -->`, 1);
    expect(parsed?.annotation).toEqual({ id: ID, style: 'cover-title' });
  });

  it('returns undefined for lines that are not annotations', () => {
    expect(parseAnnotation(`<!-- #${ID} -->`, 1)).toBeUndefined();
    expect(parseAnnotation(`#${ID}`, 1)).toBeUndefined();
    expect(parseAnnotation('text', 1)).toBeUndefined();
  });

  it.each([
    ['invalid id', '<!-- keimeno: #NOT-AN-ID -->', 'error', 'annotation-invalid-id'],
    ['invalid style', '<!-- keimeno: .Bad_Style -->', 'error', 'annotation-invalid-style'],
    ['invalid widths', '<!-- keimeno: widths="a b" -->', 'error', 'annotation-invalid-widths'],
    ['invalid type', '<!-- keimeno: type="Risk Type" -->', 'error', 'annotation-invalid-type'],
    ['invalid set', '<!-- keimeno: set="Risk Set" -->', 'error', 'annotation-invalid-set'],
    ['unknown key', '<!-- keimeno: color="red" -->', 'warning', 'annotation-unknown-key'],
    ['stray token', '<!-- keimeno: nonsense -->', 'warning', 'annotation-unexpected-token'],
    ['duplicate id', `<!-- keimeno: #${ID} #n3d8w5r1ya -->`, 'warning', 'annotation-duplicate'],
  ])('reports %s', (_label, line, severity, code) => {
    const parsed = parseAnnotation(line, 7);
    expect(parsed?.diagnostics).toEqual([expect.objectContaining({ severity, code, line: 7 })]);
  });
});

describe('formatAnnotation', () => {
  it('writes id, style, and widths in that order', () => {
    const annotation = parseAnnotation(`<!-- keimeno: widths="30 70" .table-grid #${ID} -->`, 1);
    expect(formatAnnotation(annotation?.annotation ?? {})).toBe(
      `<!-- keimeno: #${ID} .table-grid widths="30 70" -->`,
    );
  });

  it('reads and writes the record type of a table after the style (ADR 0108)', () => {
    const annotation = parseAnnotation(`<!-- keimeno: widths="1 2" type="risk" #${ID} -->`, 1);
    expect(annotation?.annotation).toEqual({ id: ID, recordType: 'risk', widths: [1, 2] });
    expect(formatAnnotation(annotation?.annotation ?? {})).toBe(
      `<!-- keimeno: #${ID} type="risk" widths="1 2" -->`,
    );
  });

  it('reads and writes the set of a table after its record type (ADR 0151)', () => {
    const annotation = parseAnnotation(`<!-- keimeno: set="actions" type="action" #${ID} -->`, 1);
    expect(annotation?.annotation).toEqual({ id: ID, recordType: 'action', set: 'actions' });
    expect(formatAnnotation(annotation?.annotation ?? {})).toBe(
      `<!-- keimeno: #${ID} type="action" set="actions" -->`,
    );
  });

  it('reads and writes the record type of a form after the record type (ADR 0113)', () => {
    const annotation = parseAnnotation(`<!-- keimeno: form="supplier" #${ID} -->`, 1);
    expect(annotation?.annotation).toEqual({ id: ID, form: 'supplier' });
    expect(formatAnnotation(annotation?.annotation ?? {})).toBe(
      `<!-- keimeno: #${ID} form="supplier" -->`,
    );
    expect(parseAnnotation('<!-- keimeno: form="Supplier" -->', 1)?.diagnostics).toEqual([
      expect.objectContaining({ code: 'annotation-invalid-type' }),
    ]);
  });

  it('returns undefined when there is nothing to record', () => {
    expect(formatAnnotation({})).toBeUndefined();
  });
});
