import { readFileSync } from 'node:fs';
import { getSchema } from '@tiptap/core';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { describe, expect, it } from 'vitest';
import { migrateLegacyDocument, parseDocument } from '@stanza/format';
import { toEditorContent } from './convert.js';
import {
  highlightThreads,
  highlightedThreads,
  placeThread,
  quoteOfPassage,
  reattachPlace,
  ReviewHighlights,
  threadAtSelection,
  type Placement,
  type ThreadPlace,
} from './review-threads.js';
import { schemaExtensions } from './schema.js';

const schema = getSchema(schemaExtensions());

/** The document that the review fixtures of item 203 were made from (ADR 0084). */
const SOURCE = migrateLegacyDocument(
  readFileSync(
    new URL(
      '../../import-docx/fixtures/review-round-trip/0002-host-and-dependencies.stanza.md',
      import.meta.url,
    ),
    'utf8',
  ),
).text;
const docOf = (source: string) =>
  schema.nodeFromJSON(toEditorContent(parseDocument(source).document));
const doc = docOf(SOURCE);

const textOf = (placement: Placement): string =>
  placement.kind === 'range' ? doc.textBetween(placement.from, placement.to, ' ') : placement.kind;

/** The threads that `review pull` wrote for `web-replies-resolved-reaction.docx`. */
const thread = (place: Omit<ThreadPlace, 'key'>): ThreadPlace => ({ key: 'k', ...place });

describe('placeThread (ADR 0086)', () => {
  it('finds the quote on a heading', () => {
    expect(
      textOf(
        placeThread(
          doc,
          thread({
            anchor: '6jps6cyntz',
            quote: { start: 'ADR 0002: Host environment and dependency policy' },
          }),
        ),
      ),
    ).toBe('ADR 0002: Host environment and dependency policy');
  });

  it('finds a word in a list item under its heading, by the position among repeats', () => {
    // "host" occurs more than once under Host; the position says which.
    const placed = placeThread(
      doc,
      thread({
        anchor: 'vkpazyqv7x',
        position: { kind: 'under', paragraph: 4 },
        quote: { start: 'host' },
      }),
    );
    expect(textOf(placed)).toBe('host');
    if (placed.kind !== 'range') throw new Error('not placed');
    const block = doc.resolve(placed.from).parent.textContent;
    expect(block.startsWith('A browser host later')).toBe(true);
  });

  it('finds a cell of a table by row and column', () => {
    const placed = placeThread(
      doc,
      thread({
        anchor: 'x6gmjy7p23',
        position: { kind: 'cell', row: 2, column: 2 },
        quote: { start: 'Domain' },
      }),
    );
    expect(textOf(placed)).toBe('Domain');
  });

  it('finds a word in the paragraph after a table, not the same word in a cell', () => {
    const placed = placeThread(
      doc,
      thread({
        anchor: 'x6gmjy7p23',
        position: { kind: 'after', paragraph: 1 },
        quote: { start: 'Node' },
      }),
    );
    if (placed.kind !== 'range') throw new Error('not placed');
    expect(
      doc.resolve(placed.from).parent.textContent.startsWith('core, format, and export-docx'),
    ).toBe(true);
  });

  it('finds a long quote by its two ends, across paragraphs and headings', () => {
    const placed = placeThread(
      doc,
      thread({
        anchor: 'b2qjj8ze19',
        quote: {
          start: 'Context The product is local-first.',
          end: 'Decision Host Build in this order:',
        },
      }),
    );
    const text = textOf(placed);
    expect(text.startsWith('Context The product is local-first.')).toBe(true);
    expect(text.endsWith('Build in this order:')).toBe(true);
  });

  it('finds a quote that starts in the text without an ID just before its anchor', () => {
    // As in ADR 0084 itself: the comment starts in the status line, which has no bookmark, so it
    // is anchored on the next heading.
    const lead = docOf(
      [
        '---',
        'keimeno-format: 1',
        'title: "Lead"',
        '---',
        '',
        '<!-- keimeno: #aaaaaaaaaa -->',
        '# Title',
        '',
        'Status: Accepted. Builds on ADR 0009.',
        '',
        '<!-- keimeno: #bbbbbbbbbb -->',
        '## Context',
        '',
        'Reviewers comment on a generated DOCX.',
        '',
        'Status: Accepted again, in the section.',
        '',
      ].join('\n'),
    );
    const at = (quote: ThreadPlace['quote']): string => {
      const placed = placeThread(
        lead,
        thread({ anchor: 'bbbbbbbbbb', ...(quote ? { quote } : {}) }),
      );
      return placed.kind === 'range' ? lead.textBetween(placed.from, placed.to, ' ') : placed.kind;
    };
    expect(at({ start: 'Status: Accepted. Builds on', end: 'comment on a generated DOCX' })).toBe(
      'Status: Accepted. Builds on ADR 0009. Context Reviewers comment on a generated DOCX',
    );
    // The section of the anchor comes first; the text before it only when the quote is not there.
    expect(at({ start: 'Status: Accepted' })).toBe('Status: Accepted');
    const inSection = placeThread(
      lead,
      thread({ anchor: 'bbbbbbbbbb', quote: { start: 'Status: Accepted' } }),
    );
    if (inSection.kind !== 'range') throw new Error('not placed');
    expect(lead.resolve(inSection.from).parent.textContent).toContain('again');
    // Not past the block with an ID before it.
    expect(at({ start: 'Title' })).toBe('block');
  });

  it('stays at its block when the text changed, and is orphaned without its block', () => {
    expect(
      placeThread(doc, thread({ anchor: 'vkpazyqv7x', quote: { start: 'words nobody wrote' } })),
    ).toMatchObject({ kind: 'block', changed: true });
    expect(placeThread(doc, thread({ anchor: 'vkpazyqv7x' }))).toMatchObject({
      kind: 'block',
      changed: false,
    });
    expect(placeThread(doc, thread({ anchor: 'zzzzzzzzzz', quote: { start: 'host' } }))).toEqual({
      kind: 'orphan',
    });
    expect(placeThread(doc, thread({ quote: { start: 'host' } }))).toEqual({ kind: 'orphan' });
  });
});

describe('ReviewHighlights', () => {
  it('keeps a highlight on its text while the text before it changes', () => {
    let state = EditorState.create({
      schema,
      doc: docOf('---\nkeimeno-format: 1\n---\n\nAlpha beta gamma.\n'),
      plugins: ReviewHighlights.config.addProseMirrorPlugins?.call({} as never) ?? [],
    });
    const from = 1 + 'Alpha '.length;
    state = state.apply(highlightThreads(state, [{ key: 'a', from, to: from + 4 }]));
    state = state.apply(state.tr.insertText('Very ', 1));
    const [range] = highlightedThreads(state);
    expect(range === undefined ? '' : state.doc.textBetween(range.from, range.to)).toBe('beta');
  });
});

/** The range of the nth occurrence of a text within one text node of the document. */
function rangeOf(text: string, nth = 0): { from: number; to: number } {
  const found: { from: number; to: number }[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText) return true;
    const value = node.text ?? '';
    for (let at = value.indexOf(text); at >= 0; at = value.indexOf(text, at + 1)) {
      found.push({ from: pos + at, to: pos + at + text.length });
    }
    return false;
  });
  const range = found[nth];
  if (range === undefined) throw new Error(`No occurrence ${String(nth)} of "${text}".`);
  return range;
}

describe('reattachPlace (item 254)', () => {
  const placedAgain = (from: number, to: number): string => {
    const place = reattachPlace(doc, from, to);
    if ('refused' in place) return place.refused;
    const ellipsis = place.quote.indexOf('…');
    return textOf(
      placeThread(doc, {
        key: 'k',
        anchor: place.anchor,
        ...(place.position !== undefined ? { position: place.position } : {}),
        quote:
          ellipsis < 0
            ? { start: place.quote }
            : { start: place.quote.slice(0, ellipsis), end: place.quote.slice(ellipsis + 1) },
      }),
    );
  };

  it('places a passage on its heading, with no position when the quote is found once', () => {
    const { from, to } = rangeOf('ADR 0002: Host environment');
    const place = reattachPlace(doc, from, to);
    expect(place).toMatchObject({
      anchor: '6jps6cyntz',
      kind: 'heading',
      quote: 'ADR 0002: Host environment',
    });
    expect('position' in place).toBe(false);
  });

  it('gives the position of a word that occurs more than once, and finds each one again', () => {
    for (let nth = 0; nth < 4; nth++) {
      const range = rangeOf('host', nth);
      const place = reattachPlace(doc, range.from, range.to);
      if ('refused' in place) throw new Error(place.refused);
      const placed = placeThread(doc, {
        key: 'k',
        anchor: place.anchor,
        ...(place.position !== undefined ? { position: place.position } : {}),
        quote: { start: place.quote },
      });
      expect(placed).toEqual({ kind: 'range', from: range.from, to: range.to });
    }
    const { from, to } = rangeOf('host', 3);
    expect(placedAgain(from, to)).toBe('host');
  });

  it('places a cell of a table by its row and column', () => {
    const { from, to } = rangeOf('Domain');
    const place = reattachPlace(doc, from, to);
    expect(place).toMatchObject({ anchor: 'x6gmjy7p23', kind: 'table', quote: 'Domain' });
    expect(placedAgain(from, to)).toBe('Domain');
  });

  it('keeps both ends of a long passage', () => {
    const start = rangeOf('ADR 0002: Host environment').from;
    const end = Math.min(doc.content.size - 1, start + 600);
    const place = reattachPlace(doc, start, end);
    if ('refused' in place) throw new Error(place.refused);
    expect(place.quote).toContain('…');
    expect(place.quote.length).toBe(201);
  });

  it('refuses an empty selection', () => {
    const { from } = rangeOf('Domain');
    expect(reattachPlace(doc, from, from)).toEqual({
      refused: 'Select the passage that the thread is about.',
    });
  });

  it('quotes a passage as review pull does', () => {
    expect(quoteOfPassage('  a\n  b ')).toBe('a b');
    expect(quoteOfPassage('x'.repeat(250))).toBe(`${'x'.repeat(100)}…${'x'.repeat(100)}`);
  });
});

describe('threadAtSelection (ADR 0105)', () => {
  it('is the shortest highlighted thread that holds the selection', () => {
    let state = EditorState.create({
      doc,
      plugins: ReviewHighlights.config.addProseMirrorPlugins?.call({} as never) ?? [],
    });
    const outer = rangeOf('ADR 0002: Host environment');
    const inner = rangeOf('Host environment');
    state = state.apply(
      highlightThreads(state, [
        { key: 'outer', ...outer },
        { key: 'inner', ...inner },
      ]),
    );
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, inner.from + 1)));
    expect(threadAtSelection(state)).toBe('inner');
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, outer.from + 1)));
    expect(threadAtSelection(state)).toBe('outer');
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, outer.to + 5)));
    expect(threadAtSelection(state)).toBeUndefined();
  });
});
