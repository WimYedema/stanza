import { describe, expect, it } from 'vitest';
import { checkRecordSet, type RecordType } from '@stanza/core';
import { parseDocument } from './parse.js';
import { tableRecords } from './records.js';
import { serializeDocument } from './serialize.js';

/** Space to fill in by hand, in a table (ADR 0172). */

const FRONT = '---\nkeimeno-format: 1\n---\n\n';
const tableOf = (text: string) => {
  const parsed = parseDocument(FRONT + text);
  const table = parsed.document.blocks.find((block) => block.type === 'table');
  return { table: table?.type === 'table' ? table : undefined, parsed };
};
const codes = (text: string): string[] => tableOf(text).parsed.diagnostics.map((d) => d.code);

const SIGN_OFF =
  '<!-- keimeno: #k7m2q9x4zb fill="- - by-hand by-hand" -->\n| Name | Role | Signature | Date |\n| --- | --- | --- | --- |\n| Ada | Author |  |  |\n';

describe('fill in the annotation (ADR 0172)', () => {
  it('reads by-hand and -, and writes them back', () => {
    const { table, parsed } = tableOf(SIGN_OFF);
    expect(table?.fill).toEqual(['none', 'none', 'by-hand', 'by-hand']);
    expect(codes(SIGN_OFF)).toEqual([]);
    const written = serializeDocument(parsed.document);
    expect(written).toContain('<!-- keimeno: #k7m2q9x4zb fill="- - by-hand by-hand" -->');
    expect(tableOf(written.slice(FRONT.length)).table?.fill).toEqual(table?.fill);
  });

  it('works in a keimeno-table too', () => {
    const { table } = tableOf(
      '<!-- keimeno: fill="- by-hand" -->\n```keimeno-table\n- - Name\n  - Signature\n- - Ada\n  - \n```\n',
    );
    expect(table?.fill).toEqual(['none', 'by-hand']);
  });

  it('writes no fill when no column is to fill in', () => {
    const { parsed } = tableOf(
      '<!-- keimeno: fill="- -" -->\n| A | B |\n| --- | --- |\n| 1 | 2 |\n',
    );
    expect(serializeDocument(parsed.document)).not.toContain('fill');
  });

  it('reports a word that is not by-hand or -, a count that is wrong, and fill on another block', () => {
    expect(codes('<!-- keimeno: fill="yes" -->\n| A |\n| --- |\n| 1 |\n')).toEqual([
      'annotation-invalid-fill',
    ]);
    expect(
      codes('<!-- keimeno: fill="by-hand" -->\n| A | B |\n| --- | --- |\n| 1 | 2 |\n'),
    ).toEqual(['fill-mismatch']);
    expect(codes('<!-- keimeno: fill="by-hand" -->\nText.\n')).toEqual(['fill-not-table']);
  });
});

describe('a typed table with space to fill in (ADR 0172)', () => {
  const PERSON: RecordType = {
    name: 'signer',
    label: 'Signer',
    fields: [
      { name: 'name', label: 'Name', type: { kind: 'text' }, required: true },
      { name: 'date', label: 'Date', type: { kind: 'date', month: false }, required: true },
    ],
  };
  const check = (fill: string) => {
    const { table } = tableOf(
      `<!-- keimeno: #k7m2q9x4zb type="signer"${fill} -->\n| Name | Date |\n| --- | --- |\n| Ada |  |\n`,
    );
    if (table === undefined) throw new Error('no table');
    return checkRecordSet({
      name: 'signers',
      type: PERSON,
      records: tableRecords(table, PERSON),
      writesKeys: false,
    }).diagnostics.map((d) => d.code);
  };

  it('passes the required check of an empty cell to fill in by hand, and only that one', () => {
    expect(check('')).toEqual(['missing-field']);
    expect(check(' fill="- by-hand"')).toEqual([]);
  });

  it('needs no field for a column to fill in, while it is empty', () => {
    const { table } = tableOf(
      '<!-- keimeno: #k7m2q9x4zb type="signer" fill="- - by-hand" -->\n| Name | Date | Signature |\n| --- | --- | --- |\n| Ada | 2026-12-23 |  |\n',
    );
    if (table === undefined) throw new Error('no table');
    const result = checkRecordSet({
      name: 's',
      type: PERSON,
      records: tableRecords(table, PERSON),
      writesKeys: false,
    });
    expect(result.diagnostics).toEqual([]);
  });
});
