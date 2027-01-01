import { describe, expect, it } from 'vitest';
import type { ProjectSettings, RecordType } from '@stanza/core';
import { parseStylesheet } from '@stanza/format';
import { listHeadings, nestHeadings } from './headings.js';

const FRONT = '---\nkeimeno-format: 1\ntitle: "T"\n---\n\n';
const RESERVED = [
  'heading-3',
  'heading-4',
  'heading-5',
  'heading-6',
  'code',
  'list-bulleted',
  'list-numbered',
]
  .map((name) => `  ${name}: {}\n`)
  .join('');
const stylesheet = parseStylesheet(
  `keimeno-format: 1\nparagraph-styles:\n  body: {}\n  heading-1:\n    numbered: true\n  heading-2:\n    based-on: heading-1\n${RESERVED}table-styles:\n  table: {}\n`,
).stylesheet;

const SETTINGS: ProjectSettings = {
  stylesheet: 'styles/default.yaml',
  defaults: {},
  fields: undefined,
};
const NEED: RecordType = {
  name: 'need',
  label: 'Need',
  fields: [{ name: 'title', label: 'Title', type: { kind: 'text' }, required: true }],
};

describe('listHeadings', () => {
  it('gives the headings of records no number, as the document does (B-469)', () => {
    const text = `${FRONT.replace('format: 1', 'format: 3')}<!-- keimeno: #rr00000000 records="need" -->\n# Needs\n\n## First\n\n# Rest\n\n## Part\n`;
    const numbers = (settings: ProjectSettings) =>
      listHeadings(text, { stylesheet, settings }).map((heading) => heading.number);
    expect(numbers({ ...SETTINGS, recordTypes: [NEED] })).toEqual(['1', undefined, '2', '2.1']);
    expect(numbers(SETTINGS)).toEqual(['1', '1.1', '2', '2.1']);
  });

  const text = `${FRONT}# One\n\nText with **strong** words.\n\n## Two\n\n- an item\n\n# *Three* done\n`;

  it('gives the number of the block, the level, the number and the plain title of each heading', () => {
    expect(listHeadings(text, { stylesheet, settings: undefined })).toEqual([
      { block: 0, level: 1, number: '1', title: 'One' },
      { block: 2, level: 2, number: '1.1', title: 'Two' },
      { block: 4, level: 1, number: '2', title: 'Three done' },
    ]);
  });

  it('has no numbers without a stylesheet', () => {
    expect(listHeadings(text, undefined).map((heading) => heading.number)).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it('has no headings for a document without any', () => {
    expect(listHeadings(`${FRONT}Only text.\n`, { stylesheet, settings: undefined })).toEqual([]);
  });
});

describe('nestHeadings', () => {
  const item = (block: number, level: number, title: string) => ({
    block,
    level,
    number: undefined,
    title,
  });

  it('puts each heading under the nearest one before it with a lower level', () => {
    const nested = nestHeadings([
      item(0, 1, 'A'),
      item(2, 2, 'A.1'),
      item(4, 3, 'A.1.1'),
      item(6, 2, 'A.2'),
      item(8, 1, 'B'),
    ]);
    expect(nested.map((node) => node.title)).toEqual(['A', 'B']);
    expect(nested[0]?.children.map((node) => node.title)).toEqual(['A.1', 'A.2']);
    expect(nested[0]?.children[0]?.children.map((node) => node.title)).toEqual(['A.1.1']);
    expect(nested[1]?.children).toEqual([]);
  });

  it('nests under a level that skipped one, and starts at a deeper level', () => {
    const nested = nestHeadings([
      item(0, 2, 'Deep start'),
      item(1, 4, 'Skipped'),
      item(2, 2, 'Again'),
    ]);
    expect(nested.map((node) => node.title)).toEqual(['Deep start', 'Again']);
    expect(nested[0]?.children.map((node) => node.title)).toEqual(['Skipped']);
  });

  it('keeps the block, level and number of each heading', () => {
    const [node] = nestHeadings([{ block: 4, level: 1, number: '2', title: 'T' }]);
    expect(node).toEqual({ block: 4, level: 1, number: '2', title: 'T', children: [] });
  });

  it('gives nothing for no headings', () => {
    expect(nestHeadings([])).toEqual([]);
  });
});
