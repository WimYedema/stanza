import { describe, expect, it } from 'vitest';
import { parseStylesheet } from '@stanza/format';
import { matches, paragraphGroup, samplesOf } from './style-groups.js';

const SOURCE = `keimeno-format: 1
paragraph-styles:
  body: {}
  heading-1: { based-on: body }
  heading-2: { based-on: heading-1 }
  code: { based-on: body }
  list-bulleted: { based-on: body }
  list-numbered: { based-on: body }
  toc-1: { based-on: body }
  note: { based-on: body, label: 'Note' }
  warning-note: { based-on: note }
  unnumbered-heading: { based-on: heading-1 }
  checklist: { based-on: list-bulleted }
  figure-note: { based-on: caption }
  loop-a: { based-on: loop-b }
  loop-b: { based-on: loop-a }
  heading-3: {}
  heading-4: {}
  heading-5: {}
  heading-6: {}
character-styles:
  status: { bold: true }
table-styles:
  table: {}
  table-banded: { based-on: table }
`;
const stylesheet = parseStylesheet(SOURCE).stylesheet;
const group = (name: string) => paragraphGroup(stylesheet.paragraphStyles, name as never);

describe('the group of a paragraph style (ADR 0107)', () => {
  it('puts the reserved styles in their group', () => {
    expect(group('body')).toBe('text');
    expect(group('code')).toBe('text');
    expect(group('heading-2')).toBe('headings');
    expect(group('list-numbered')).toBe('lists');
    expect(group('toc-1')).toBe('contents');
    expect(group('caption')).toBe('figures');
    expect(group('table-of-figures')).toBe('contents');
  });

  it('puts another style in the group of the first reserved style in its chain of bases', () => {
    expect(group('note')).toBe('text');
    expect(group('warning-note')).toBe('text');
    expect(group('unnumbered-heading')).toBe('headings');
    expect(group('checklist')).toBe('lists');
  });

  it('puts a style whose chain goes round in Text', () => {
    expect(group('loop-a')).toBe('text');
  });
});

describe('the samples of a stylesheet', () => {
  const samples = samplesOf(stylesheet);

  it('has every style once, with the built-in ones that the file leaves out marked', () => {
    const names = samples.map((sample) => `${sample.kind}:${sample.name}`);
    expect(new Set(names).size).toBe(names.length);
    expect(samples.filter((sample) => sample.builtIn).map((sample) => sample.name)).toEqual([
      'figure',
      'caption',
      'table-of-figures',
      'record-heading',
      'break',
      'note',
      'tip',
      'important',
      'warning',
      'caution',
    ]);
    expect(samples.find((sample) => sample.name === 'figure-note')?.group).toBe('figures');
    expect(samples.find((sample) => sample.name === 'table-banded')).toMatchObject({
      kind: 'table-style',
      group: 'tables',
      basedOn: 'table',
    });
    expect(samples.find((sample) => sample.name === 'status')?.group).toBe('characters');
  });

  it('matches Find by name or label, in any case', () => {
    const note = samples.find((sample) => sample.name === 'note');
    if (note === undefined) throw new Error('No note.');
    expect(matches(note, 'NOTE')).toBe(true);
    expect(matches(note, '  ')).toBe(true);
    expect(matches(note, 'heading')).toBe(false);
    expect(matches({ ...note, name: 'tip' }, 'note')).toBe(true);
  });
});
