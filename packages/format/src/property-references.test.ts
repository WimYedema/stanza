import { describe, expect, it } from 'vitest';
import {
  blockTitles,
  drawProperties,
  propertyTexts,
  validateDocument,
  type PlainDataSet,
  type PropertyName,
} from '@stanza/core';
import { parseDocument, parseStylesheet, serializeDocument } from './index.js';
import { readFileSync } from 'node:fs';

/** References that show a property (ADR 0178). */

const { stylesheet } = parseStylesheet(
  readFileSync(
    new URL('../../../fixtures/example-project/styles/default.yaml', import.meta.url),
    'utf8',
  ),
);

const SOURCE = `---
keimeno-format: 3
title: "Note"
version: "2"
---

<!-- keimeno: #hh00000001 -->
# REQ-1: Sign in

Version ![version](keimeno:field:version) of **![title](keimeno:title)**, see ![title](keimeno:title:hh00000001).

- ![owner](keimeno:field:owner:hh00000001), ![level](keimeno:field:level:tt00000001/R%201)

<!-- keimeno: #tt00000001 -->
| Id | Level |
| --- | --- |
| ![title](keimeno:title) | high |
`;

const text = (name: string) => ({
  name,
  label: name.charAt(0).toUpperCase() + name.slice(1),
  type: { kind: 'text' as const },
  required: false,
});
const SETS: readonly PlainDataSet[] = [
  {
    name: 'needs',
    catalogued: true,
    hasErrors: false,
    type: {
      name: 'need',
      label: 'Need',
      fields: [text('title'), text('owner'), { ...text('body'), type: { kind: 'rich-text' } }],
    },
    records: [
      {
        key: 'REQ-1',
        values: { title: 'Sign in', owner: 'Ann' },
        source: { path: 'a.k.md', nodeId: 'hh00000001' },
      },
    ],
  },
  {
    name: 'risks',
    catalogued: true,
    hasErrors: false,
    type: {
      name: 'risk',
      label: 'Risk',
      fields: [
        text('level'),
        { ...text('due'), type: { kind: 'date', month: false } },
        text('note'),
      ],
    },
    records: [
      {
        key: 'R 1',
        values: { level: 'high', due: '2026-12-24' },
        source: { path: 'a.k.md', nodeId: 'tt00000001', row: 'R 1' },
      },
    ],
  },
];

function read(source = SOURCE) {
  const parsed = parseDocument(source);
  expect(parsed.diagnostics).toEqual([]);
  return parsed.document;
}
const reader = (metaFields: readonly string[] = []) => {
  const document = read();
  return propertyTexts({
    meta: document.meta,
    metaFields,
    titles: blockTitles(document),
    sets: SETS,
  });
};
const codes = (source: string): string[] =>
  validateDocument(read(source), stylesheet).map((each) => each.code);

describe('a reference that shows a property', () => {
  it('is read and written as it was, in document format 3', () => {
    const document = read();
    expect(serializeDocument(document)).toBe(SOURCE);
    expect(document.blocks[1]).toMatchObject({
      content: [
        { type: 'text' },
        { type: 'property', property: 'field:version', label: 'version' },
        { type: 'text' },
        { type: 'property', property: 'title', marks: [{ type: 'strong' }] },
        { type: 'text' },
        { type: 'property', property: 'title', target: 'hh00000001' },
        { type: 'text' },
      ],
    });
  });

  it('keeps its words, with a warning, when it names nothing Stanza knows', () => {
    const parsed = parseDocument(
      SOURCE.replace('keimeno:title:hh00000001', 'keimeno:page:hh00000001'),
    );
    expect(parsed.diagnostics.map((each) => each.code)).toEqual(['computed-value-unsupported']);
  });

  it('is wrong with a target that is not there, and in a heading', () => {
    expect(codes(SOURCE)).toEqual([]);
    expect(codes(SOURCE.replace('keimeno:title:hh00000001', 'keimeno:title:nn00000001'))).toEqual([
      'property-reference-unknown',
    ]);
    expect(codes(SOURCE.replace('# REQ-1: Sign in', '# REQ-1: ![title](keimeno:title)'))).toEqual([
      'property-reference-place',
    ]);
  });
});

describe('propertyTexts', () => {
  const shows = (property: PropertyName, target?: string, metaFields?: readonly string[]) =>
    reader(metaFields)({ property, ...(target !== undefined ? { target } : {}) });

  it('gives a value of the document, a title without its ID, and a field in its format', () => {
    expect(shows('title')).toEqual({ kind: 'text', text: 'Note' });
    expect(shows('field:version')).toEqual({ kind: 'text', text: '2' });
    expect(shows('title', 'hh00000001')).toEqual({ kind: 'text', text: 'Sign in' });
    expect(shows('field:owner', 'hh00000001')).toEqual({ kind: 'text', text: 'Ann' });
    expect(shows('field:level', 'tt00000001/R%201')).toEqual({ kind: 'text', text: 'high' });
    expect(shows('field:due', 'tt00000001/R 1')).toMatchObject({ kind: 'text' });
  });

  it('tells a value that is missing from a property that is not there', () => {
    expect(shows('authors')).toMatchObject({ kind: 'empty' });
    expect(shows('field:reviewer', undefined, ['reviewer'])).toMatchObject({ kind: 'empty' });
    expect(shows('field:reviewer')).toMatchObject({ kind: 'unknown' });
    expect(shows('field:note', 'tt00000001/R 1')).toMatchObject({ kind: 'empty' });
    expect(shows('field:nothing', 'tt00000001/R 1')).toMatchObject({ kind: 'unknown' });
    expect(shows('title', 'tt00000001/R 1')).toMatchObject({ kind: 'unknown' });
    expect(shows('field:body', 'hh00000001')).toMatchObject({ kind: 'unknown' });
  });
});

describe('drawProperties', () => {
  it('gives the text, linked to what it points at, everywhere text can be', () => {
    const drawn = drawProperties(read(), reader());
    expect(serializeDocument(drawn)).toContain(
      'Version 2 of **Note**, see [Sign in](#hh00000001).\n\n- [Ann](#hh00000001), [high](#tt00000001/R%201)\n',
    );
    expect(serializeDocument(drawn)).toContain('| Note | high |');
  });
});
