import { describe, expect, it } from 'vitest';
import { blockStartLines, parseDocument } from './parse.js';
import { serializeDocument } from './serialize.js';
import { readViewBlock, writeViewBlock } from './view-block.js';

describe('the body of a keimeno-view block (ADR 0111)', () => {
  it('is read from YAML, in flow or block style', () => {
    const read = readViewBlock(
      'data: risks\nfields: [title, likelihood]\nfilter: { status: open }\nsort:\n  - -likelihood\n  - title\n',
    );
    expect(read.diagnostics).toEqual([]);
    expect(read.view).toEqual({
      data: 'risks',
      layout: 'grid',
      fields: ['title', 'likelihood'],
      filter: [{ field: 'status', values: ['open'] }],
      sort: [
        { field: 'likelihood', descending: true },
        { field: 'title', descending: false },
      ],
    });
  });

  it('keeps a key written as digits as it is written', () => {
    expect(readViewBlock('data: adrs\nlayout: key-value\nkey: 0108\n').view?.key).toBe('0108');
    expect(readViewBlock("data: adrs\nlayout: key-value\nkey: '0108'\n").view?.key).toBe('0108');
  });

  it('reports a body that is not YAML, or empty, as invalid-view', () => {
    const broken = readViewBlock('data: [risks\n');
    expect(broken.view).toBeUndefined();
    expect(broken.diagnostics.map((d) => d.code)).toEqual(['invalid-view']);
    expect(readViewBlock('').diagnostics.map((d) => d.code)).toEqual(['invalid-view']);
  });
});

describe('the caption of a view (ADRs 0102, 0111)', () => {
  const VIEW = '<!-- keimeno: #v4k8p2m7qa .table-grid -->\n```keimeno-view\ndata: risks\n```';
  const CAPTION = '<!-- keimeno: .caption -->\nThe open risks';
  const text = (...blocks: string[]) =>
    `---\nkeimeno-format: 1\ntitle: "A"\n---\n\n${blocks.join('\n\n')}\n`;

  it('is the paragraph of the style caption after it, and is written back there', () => {
    const source = text(VIEW, CAPTION);
    const parsed = parseDocument(source);
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.document.blocks).toEqual([
      {
        type: 'stanza',
        id: 'v4k8p2m7qa',
        style: 'table-grid',
        kind: 'view',
        text: 'data: risks',
        caption: [{ type: 'text', text: 'The open risks', marks: [] }],
      },
    ]);
    expect(serializeDocument(parsed.document)).toBe(source);
    expect(blockStartLines(source)).toEqual([6]);
  });

  it('is not taken by another stanza block', () => {
    const parsed = parseDocument(text('```keimeno-toc\n```', CAPTION));
    expect(parsed.document.blocks.map((block) => block.type)).toEqual(['stanza', 'paragraph']);
  });
});

describe('the written rows of a view (ADR 0120)', () => {
  const VIEW = '<!-- keimeno: #v4k8p2m7qa .table-grid -->\n```keimeno-view\ndata: risks\n```';
  const WRITTEN =
    '<!-- keimeno: written -->\n| Title | Owner |\n| --- | --- |\n| Flood | [Ann](people.k.md#p000000001) |';
  const CAPTION = '<!-- keimeno: .caption -->\nThe open risks';
  const text = (...blocks: string[]) =>
    `---\nkeimeno-format: 1\ntitle: "A"\n---\n\n${blocks.join('\n\n')}\n`;

  it('are the table marked written right after the view, before its caption', () => {
    const source = text(VIEW, WRITTEN, CAPTION, 'After.');
    const parsed = parseDocument(source);
    expect(parsed.diagnostics).toEqual([]);
    const [view, after] = parsed.document.blocks;
    expect(parsed.document.blocks).toHaveLength(2);
    expect(view?.type === 'stanza' ? view.written?.rows.length : undefined).toBe(1);
    expect(view?.type === 'stanza' ? view.caption : undefined).toBeDefined();
    expect(after?.type).toBe('paragraph');
    expect(serializeDocument(parsed.document)).toBe(source);
    // The written rows and the caption belong to the view's block.
    expect(blockStartLines(source)).toEqual([6, 19]);
  });

  it('are an error anywhere else, and the table stays a table', () => {
    const parsed = parseDocument(text('Before.', WRITTEN));
    expect(parsed.diagnostics.map((d) => d.code)).toEqual(['written-table-alone']);
    expect(parsed.document.blocks.map((block) => block.type)).toEqual(['paragraph', 'table']);
    const twice = parseDocument(text(VIEW, WRITTEN, WRITTEN));
    expect(twice.diagnostics.map((d) => d.code)).toEqual(['written-table-alone']);
  });
});

describe('writing the body of a keimeno-view block (ADR 0111)', () => {
  it('writes a view in a fixed order, which reads back as the same view', () => {
    const view = {
      data: 'risks',
      layout: 'key-value' as const,
      fields: ['title', 'cost'],
      filter: [
        { field: 'status', values: ['open'] },
        { field: 'likelihood', values: ['low', 'high'] },
      ],
      sort: [
        { field: 'likelihood', descending: true },
        { field: 'title', descending: false },
      ],
      key: '0108',
    };
    const text = writeViewBlock(view);
    expect(text).toBe(
      [
        'data: risks',
        'layout: key-value',
        'fields: [title, cost]',
        'filter: { status: open, likelihood: [low, high] }',
        'sort: [-likelihood, title]',
        "key: '0108'",
      ].join('\n'),
    );
    expect(readViewBlock(text)).toEqual({ view, diagnostics: [] });
  });

  it('quotes a value YAML would read as something else, and leaves out a grid and an empty filter', () => {
    const view = {
      data: 'items',
      layout: 'grid' as const,
      filter: [{ field: 'answer', values: ['yes', 'No', '12', 'two words', "it's"] }],
      sort: [],
    };
    const text = writeViewBlock(view);
    expect(text).toBe("data: items\nfilter: { answer: ['yes', 'No', '12', two words, 'it''s'] }");
    expect(readViewBlock(text)).toEqual({ view, diagnostics: [] });
    expect(writeViewBlock({ data: 'items', layout: 'grid', filter: [], sort: [] })).toBe(
      'data: items',
    );
  });

  it('writes a yes-no filter as true or false', () => {
    const view = {
      data: 'risks',
      layout: 'grid' as const,
      filter: [{ field: 'insured', values: [true] }],
      sort: [],
    };
    expect(writeViewBlock(view)).toBe('data: risks\nfilter: { insured: true }');
    expect(readViewBlock(writeViewBlock(view)).view).toEqual(view);
  });

  it('writes a group by its field alone for rows, and keeps written: false (ADR 0184)', () => {
    const view = {
      data: 'risks',
      layout: 'grid' as const,
      filter: [],
      group: { field: 'status', descending: true, as: 'rows' as const },
      sort: [{ field: 'title', descending: false }],
      written: false as const,
    };
    expect(writeViewBlock(view)).toBe('data: risks\ngroup: -status\nsort: [title]\nwritten: false');
    expect(readViewBlock(writeViewBlock(view)).view).toEqual(view);
    const cells = { ...view, group: { ...view.group, as: 'cells' as const } };
    expect(writeViewBlock(cells)).toContain('group: { by: -status, as: cells }');
    expect(readViewBlock(writeViewBlock(cells)).view).toEqual(cells);
  });
});
