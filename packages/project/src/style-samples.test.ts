import { describe, expect, it } from 'vitest';
import {
  plainCell,
  type Block,
  type ListItemBlock,
  type Document,
  type StyleName,
  type Text,
} from '@stanza/core';
import { parseStylesheet } from '@stanza/format';
import type { LoadedDocument } from './load.js';
import { SAMPLE_LENGTH, styleSamples, useText } from './style-samples.js';

const stylesheet = parseStylesheet(`stanza-format: 1
paragraph-styles:
  body: {}
  heading-1: { based-on: body }
  heading-2: { based-on: body }
  heading-3: { based-on: body }
  heading-4: { based-on: body }
  heading-5: { based-on: body }
  heading-6: { based-on: body }
  code: { based-on: body }
  list-bulleted: { based-on: body }
  list-numbered: { based-on: body }
  note: { based-on: body }
  table-text: { based-on: body }
character-styles:
  status: { bold: true }
table-styles:
  table: {}
  table-grid: { based-on: table, cell-style: table-text }
`).stylesheet;

const text = (value: string, marks: Text['marks'] = []): Text => ({
  type: 'text',
  text: value,
  marks,
});
const paragraph = (value: string, style?: string): Block => ({
  type: 'paragraph',
  content: [text(value)],
  ...(style !== undefined ? { style: style as never } : {}),
});
const doc = (path: string, ...blocks: Block[]): LoadedDocument => ({
  path,
  document: { meta: { fields: {} }, blocks } satisfies Document,
  listed: true,
});
const status = { type: 'style', name: 'status' as StyleName } as const;

describe('styleSamples', () => {
  it('takes the first block of each style, by default or by name', () => {
    const samples = styleSamples(
      [
        doc(
          'a.stanza.md',
          { type: 'heading', level: 1, content: [text('Harbour pump station')] },
          paragraph('The new intake replaces the two pipes.'),
          paragraph('Note: the reserve pump is tested every month.', 'note'),
          paragraph('A second body paragraph.'),
          { type: 'code', text: 'let pump = 1;\nlet more = 2;' },
        ),
      ],
      stylesheet,
    );
    expect(Object.fromEntries(samples.paragraphStyles)).toEqual({
      'heading-1': 'Harbour pump station',
      body: 'The new intake replaces the two pipes.',
      note: 'Note: the reserve pump is tested every month.',
      code: 'let pump = 1;',
    });
  });

  it('reads the document it was opened from first', () => {
    const samples = styleSamples(
      [doc('a.stanza.md', paragraph('From a.')), doc('b.stanza.md', paragraph('From b.'))],
      stylesheet,
      'b.stanza.md',
    );
    expect(samples.paragraphStyles.get('body' as never)).toBe('From b.');
  });

  it('gives a list its first item, and the cells of a table their cell style', () => {
    const samples = styleSamples(
      [
        doc(
          'a.stanza.md',
          {
            type: 'list',
            kind: 'bulleted',
            items: [{ blocks: [{ type: 'paragraph', content: [text('First point')] }] }],
          },
          {
            type: 'table',
            style: 'table-grid' as never,
            header: [plainCell([text('Pump')])],
            rows: [[plainCell([text('North')])]],
            caption: [text('Flow before and after')],
          },
        ),
      ],
      stylesheet,
    );
    expect(samples.paragraphStyles.get('list-bulleted' as never)).toBe('First point');
    expect(samples.paragraphStyles.get('table-text' as never)).toBe('Pump');
    expect(samples.paragraphStyles.get('caption' as never)).toBe('Flow before and after');
    expect(samples.paragraphStyles.has('body' as never)).toBe(false);
  });

  it('takes a run of a character style with some of the text around it', () => {
    const samples = styleSamples(
      [
        doc('a.stanza.md', {
          type: 'paragraph',
          content: [
            text('Pump B is '),
            text('IN ', [status]),
            text('SERVICE', [status, { type: 'strong' }]),
            text(' again.'),
          ],
        }),
      ],
      stylesheet,
    );
    expect(samples.characterStyles.get('status' as never)).toEqual({
      before: 'Pump B is ',
      run: 'IN SERVICE',
      after: ' again.',
    });
  });

  it('keeps a sample to one line, cut at a word', () => {
    const long = `${'word '.repeat(60)}end`;
    const sample = styleSamples(
      [doc('a.stanza.md', paragraph(long))],
      stylesheet,
    ).paragraphStyles.get('body' as never);
    expect(sample?.length).toBeLessThanOrEqual(SAMPLE_LENGTH + 1);
    expect(sample?.endsWith('word…')).toBe(true);
  });
});

describe('useText (ADR 0107)', () => {
  const blocks: Block[] = [
    { type: 'heading', level: 1, content: [text('Harbour pump station')] },
    {
      type: 'list',
      kind: 'bulleted',
      items: [
        { blocks: [paragraph('First   point'), paragraph('Second', 'note')] as ListItemBlock[] },
      ],
    },
    {
      type: 'table',
      header: [plainCell([text('Pump')])],
      rows: [[plainCell([text('North')])]],
      caption: [text('Flow before and after')],
    },
    { type: 'code', text: ['npm run check', 'npm test'].join('\n') },
  ];
  const document = { blocks };

  it('gives the text of a top-level block, a block in a list item, a table and code', () => {
    expect(useText(document, 'blocks[0]')).toBe('Harbour pump station');
    expect(useText(document, 'blocks[1]')).toBe('First point');
    expect(useText(document, 'blocks[1].items[0].blocks[1]')).toBe('Second');
    expect(useText(document, 'blocks[2]')).toBe('Flow before and after');
    expect(useText(document, 'blocks[3]')).toBe('npm run check');
  });

  it('gives nothing for a path that leads nowhere', () => {
    expect(useText(document, 'blocks[9]')).toBe('');
    expect(useText(document, 'blocks[0].items[0].blocks[0]')).toBe('');
  });
});
