import { describe, expect, it } from 'vitest';
import type { RecordType } from '@stanza/core';
import { parseDocument, serializeDocument } from '@stanza/format';
import { withoutOwnKeys } from './record-drawing.js';

/** Stanza's own key is not built into the DOCX (ADR 0145). */

const NOTE: RecordType = {
  name: 'note',
  label: 'Note',
  fields: [{ name: 'name', label: 'Name', type: { kind: 'text' }, required: false }],
};
const RISK: RecordType = { ...NOTE, name: 'risk', key: 'name' };

const read = (body: string) => {
  const parsed = parseDocument(`---\nkeimeno-format: 1\n---\n\n${body}`);
  expect(parsed.diagnostics).toEqual([]);
  return parsed.document;
};

describe('withoutOwnKeys', () => {
  it("takes out the column of Stanza's own key, also in a list, with its width", () => {
    const document = read(
      [
        '<!-- keimeno: #tb00000001 type="note" widths="3 1" -->',
        '| Name | key |',
        '| --- | --- |',
        '| Fire | k7m2q9x4zb |',
        '',
        '- Item',
        '',
        '  <!-- keimeno: #tb00000002 type="note" -->',
        '  | key | Name |',
        '  | --- | --- |',
        '  | k7m2q9x4zc | Flood |',
        '',
      ].join('\n'),
    );
    const text = serializeDocument(withoutOwnKeys(document, [NOTE]));
    expect(text).toContain('| Name |\n| --- |\n| Fire |');
    expect(text).toContain('  | Name |\n  | --- |\n  | Flood |');
    expect(text).not.toContain('k7m2q9x4z');
    expect(text).not.toContain('widths="3 1"');
  });

  it('leaves a key field, a type the project lacks, and a plain table', () => {
    const body = [
      '<!-- keimeno: #tb00000001 type="risk" -->',
      '| Name | key |',
      '| --- | --- |',
      '| Fire | x |',
      '',
      '<!-- keimeno: #tb00000002 type="other" -->',
      '| Name | key |',
      '| --- | --- |',
      '| Fire | x |',
      '',
      '<!-- keimeno: #tb00000003 -->',
      '| Name | key |',
      '| --- | --- |',
      '| Fire | x |',
      '',
    ].join('\n');
    const document = read(body);
    expect(withoutOwnKeys(document, [NOTE, RISK])).toEqual(document);
  });
});
