import { describe, expect, it } from 'vitest';
import type { Block, Document, Text } from '@stanza/core';
import { parseStylesheet } from '@stanza/format';
import type { LoadedDocument } from './load.js';
import { styleUsage } from './style-usage.js';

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
  toc-1: { based-on: body }
  toc-2: { based-on: body }
  table-of-figures: { based-on: body }
  note: { based-on: body }
  warning-note: { based-on: note }
  table-text: { based-on: body }
character-styles:
  status: { bold: true }
  status-high: { based-on: status }
table-styles:
  table: {}
  table-grid: { based-on: table, cell-style: table-text }
break-styles:
  scene: { paragraph-style: note, text: '* * *' }
note-styles:
  warning: { based-on: note, label-style: status, paragraph-style: table-text }
`).stylesheet;

const text = (value: string, marks: Text['marks'] = []): Text => ({
  type: 'text',
  text: value,
  marks,
});
const paragraph = (value: string, extra: object = {}): Block => ({
  type: 'paragraph',
  content: [text(value)],
  ...extra,
});

const doc = (path: string, ...blocks: Block[]): LoadedDocument => ({
  path,
  document: { meta: { fields: {} }, blocks } satisfies Document,
  listed: true,
});

/** The uses of a style as `kind path` and `via`, for short assertions. */
const usesOf = (
  family: 'paragraphStyles' | 'characterStyles' | 'tableStyles' | 'breakStyles' | 'noteStyles',
  documents: readonly LoadedDocument[],
  name: string,
): string[] =>
  (styleUsage(documents, stylesheet)[family].get(name as never) ?? []).map(
    (use) => `${use.kind} ${use.file}:${use.path}${use.via === undefined ? '' : ` via ${use.via}`}`,
  );

describe('styleUsage', () => {
  it('lists every style of the stylesheet, with no uses for an unused one', () => {
    const usage = styleUsage([], stylesheet);
    expect([...usage.paragraphStyles.keys()]).toContain('note');
    expect(usage.paragraphStyles.get('note' as never)).toEqual([]);
    expect([...usage.characterStyles.keys()]).toEqual(['status', 'status-high']);
    expect([...usage.tableStyles.keys()]).toEqual(['table', 'table-grid']);
  });

  it('counts a note for its kind, and what its style names for its label and text (B-435)', () => {
    const note = (kind: 'warning' | 'tip'): Block => ({
      type: 'note',
      kind,
      blocks: [paragraph('P') as never, paragraph('Q', { style: 'warning-note' }) as never],
    });
    const documents = [doc('a.stanza.md', note('warning'), note('tip'))];
    const at = 'a.stanza.md:blocks[0]';
    expect(usesOf('noteStyles', documents, 'warning')).toEqual([`default ${at}`]);
    expect(usesOf('noteStyles', documents, 'tip')).toEqual(['default a.stanza.md:blocks[1]']);
    expect(usesOf('noteStyles', documents, 'note')).toHaveLength(2);
    expect(usesOf('characterStyles', documents, 'status')).toEqual([`default ${at}`]);
    expect(usesOf('paragraphStyles', documents, 'table-text')).toEqual([`default ${at}.blocks[0]`]);
    expect(usesOf('paragraphStyles', documents, 'warning-note')).toContain(
      `direct ${at}.blocks[1]`,
    );
  });

  it('counts a block without a style as a default use of the style of its kind', () => {
    const documents = [
      doc('a.stanza.md', { type: 'heading', level: 2, content: [text('H')] }, paragraph('P'), {
        type: 'code',
        text: 'x',
      }),
    ];
    expect(usesOf('paragraphStyles', documents, 'heading-2')).toEqual([
      'default a.stanza.md:blocks[0]',
    ]);
    expect(usesOf('paragraphStyles', documents, 'code')).toEqual(['default a.stanza.md:blocks[2]']);
    expect(usesOf('paragraphStyles', documents, 'body')).toEqual([
      'inherited a.stanza.md:blocks[0] via heading-2',
      'default a.stanza.md:blocks[1]',
      'inherited a.stanza.md:blocks[2] via code',
    ]);
  });

  it('counts a style that a block names as direct, and its bases as inherited', () => {
    const documents = [doc('a.stanza.md', paragraph('P', { style: 'warning-note' }))];
    expect(usesOf('paragraphStyles', documents, 'warning-note')).toEqual([
      'direct a.stanza.md:blocks[0]',
    ]);
    expect(usesOf('paragraphStyles', documents, 'note')).toEqual([
      'inherited a.stanza.md:blocks[0] via warning-note',
    ]);
    expect(usesOf('paragraphStyles', documents, 'body')).toEqual([
      'inherited a.stanza.md:blocks[0] via warning-note',
    ]);
  });

  it('gives the style of a list to its items, and counts the list once', () => {
    const list = {
      type: 'list',
      kind: 'bulleted',
      items: [
        { blocks: [paragraph('one'), paragraph('two')] },
        { blocks: [paragraph('three', { style: 'note' })] },
      ],
    } as Block;
    const documents = [doc('a.stanza.md', list)];
    expect(usesOf('paragraphStyles', documents, 'list-bulleted')).toEqual([
      'default a.stanza.md:blocks[0]',
    ]);
    expect(usesOf('paragraphStyles', documents, 'note')).toEqual([
      'direct a.stanza.md:blocks[0].items[1].blocks[0]',
    ]);
  });

  it('counts the character styles of marks, with their bases', () => {
    const marked: Block = {
      type: 'paragraph',
      content: [text('High', [{ type: 'style', name: 'status-high' as never }])],
    };
    const documents = [doc('a.stanza.md', marked)];
    expect(usesOf('characterStyles', documents, 'status-high')).toEqual([
      'direct a.stanza.md:blocks[0]',
    ]);
    expect(usesOf('characterStyles', documents, 'status')).toEqual([
      'inherited a.stanza.md:blocks[0] via status-high',
    ]);
  });

  it('counts the table style, and gives the cells the cell style of the table', () => {
    const cell = { blocks: [paragraph('c')] } as never;
    const table = (extra: object = {}): Block => ({
      type: 'table',
      header: [cell],
      rows: [[cell]],
      ...extra,
    });
    const documents = [doc('a.stanza.md', table(), table({ style: 'table-grid' }))];
    expect(usesOf('tableStyles', documents, 'table')).toEqual([
      'default a.stanza.md:blocks[0]',
      'inherited a.stanza.md:blocks[1] via table-grid',
    ]);
    expect(usesOf('tableStyles', documents, 'table-grid')).toEqual([
      'direct a.stanza.md:blocks[1]',
    ]);
    expect(usesOf('paragraphStyles', documents, 'table-text')).toEqual([
      'default a.stanza.md:blocks[1]',
    ]);
  });

  it('counts breaks, the built-in break too, and the paragraph style of their line (ADR 0117)', () => {
    const documents = [
      doc('a.stanza.md', paragraph('a'), { type: 'break' }, paragraph('b'), {
        type: 'break',
        style: 'scene',
      } as Block),
    ];
    expect(usesOf('breakStyles', documents, 'break')).toEqual(['default a.stanza.md:blocks[1]']);
    expect(usesOf('breakStyles', documents, 'scene')).toEqual(['direct a.stanza.md:blocks[3]']);
    expect(usesOf('paragraphStyles', documents, 'note')).toEqual(['default a.stanza.md:blocks[3]']);
  });

  it('counts a table of contents as a default use of the styles of its levels', () => {
    const toc: Block = { type: 'stanza', kind: 'toc', text: 'depth: 2' };
    const documents = [doc('a.stanza.md', toc)];
    expect(usesOf('paragraphStyles', documents, 'toc-1')).toEqual([
      'default a.stanza.md:blocks[0]',
    ]);
    expect(usesOf('paragraphStyles', documents, 'toc-2')).toEqual([
      'default a.stanza.md:blocks[0]',
    ]);
  });

  it('counts a list of figures as a use of its own style, not of the toc styles (ADR 0103)', () => {
    const list: Block = { type: 'stanza', kind: 'toc', text: 'of: figures' };
    const documents = [doc('a.stanza.md', list)];
    expect(usesOf('paragraphStyles', documents, 'toc-1')).toEqual([]);
    expect(usesOf('paragraphStyles', documents, 'table-of-figures')).toEqual([
      'default a.stanza.md:blocks[0]',
    ]);
  });

  it('reads the documents in the order given, and does not count a use twice', () => {
    const documents = [doc('b.stanza.md', paragraph('x')), doc('a.stanza.md', paragraph('y'))];
    expect(usesOf('paragraphStyles', documents, 'body')).toEqual([
      'default b.stanza.md:blocks[0]',
      'default a.stanza.md:blocks[0]',
    ]);
  });

  it('leaves out a style that the stylesheet does not have', () => {
    const documents = [doc('a.stanza.md', paragraph('P', { style: 'missing' }))];
    expect(usesOf('paragraphStyles', documents, 'missing')).toEqual([]);
  });
});
