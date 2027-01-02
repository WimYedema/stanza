import { describe, expect, it } from 'vitest';
import { adoptMarkdown } from './adopt.js';
import { serializeDocument } from './serialize.js';

/** The adopted text without its front matter, and the places of its footnotes. */
function adopted(source: string, titleShown = false) {
  const result = adoptMarkdown(source, { titleShown });
  if (!result.ok) throw new Error(result.message);
  const text = serializeDocument(result.document);
  const { diagnostics } = result.report;
  return {
    text: text.slice(text.indexOf('---', 3) + 4).trim(),
    title: result.document.meta.title,
    diagnostics,
    places: diagnostics.find((d) => d.code === 'footnote')?.places,
  };
}

describe('the footnotes of an adopted Markdown file (B-539)', () => {
  it('are text in brackets at their place, with a warning that has the lines', () => {
    const { text, diagnostics } = adopted(
      'One[^1] and\ntwo[^note].\n\n[^1]: The *first* note.\n[^note]: Second\n',
    );
    expect(text).toBe('One[Footnote: The *first* note.] and two[Footnote: Second].');
    expect(diagnostics).toMatchObject([
      { code: 'footnote', severity: 'warning', count: 2, places: ['line 1', 'line 2'] },
    ]);
  });

  it('leave a link definition after them as it is elsewhere, also one they use', () => {
    const { text, diagnostics } = adopted(
      'See [docs][d] and[^1] more.\n\n[^1]: Also in [the docs][d].\n[d]: https://a.b\n',
    );
    expect(text).toBe(
      'See [docs](https://a.b) and[Footnote: Also in [the docs](https://a.b).] more.',
    );
    expect(diagnostics.find((d) => d.code === 'reference-links')?.places).toEqual(['d']);
  });

  it('can have lines that run on, more paragraphs, lists and code', () => {
    const { text } = adopted(
      'A[^1].\n\n[^1]: One\ntwo.\n\n    Three.\n\n    - four\n    - five\n\n    ```\n    six\n    ```\n\nAfter.\n',
    );
    expect(text).toBe('A[Footnote: One two. Three. four five six].\n\nAfter.');
  });

  it('end where another block starts', () => {
    expect(adopted('A[^1].\n\n[^1]: Note\n# Next\n').text).toBe('A[Footnote: Note].\n\n# Next');
  });

  it('are found in headings, lists, tables, block quotes and links', () => {
    const { text, places } = adopted(
      [
        'Text',
        '',
        '## H[^1]',
        '',
        '- item[^1]',
        '',
        '  [^1]: N [x](https://c.d)',
        '',
        '| a | b |',
        '| - | - |',
        '| c | d[^1] |',
        '',
        '> q[^1]',
        '',
        '[l[^1]](https://a.b)',
      ].join('\n'),
    );
    expect(text.match(/\[Footnote: N/g)).toHaveLength(5);
    expect(text).toContain('[l\\[Footnote: N x\\]](https://a.b)');
    expect(places).toEqual(['line 3', 'line 5', 'line 11', 'line 13', 'line 15']);
  });

  it('that no text refers to stay where they are written, so that none is lost', () => {
    const { text, places } = adopted(
      '---\na: b\n---\n\nA\n\n[^x]: Alone\n\nB[^1]\n\n[^1]: N\n[^1]: M\n',
    );
    expect(text).toBe('A\n\n[Footnote: Alone]\n\nB[Footnote: N]\n\n[Footnote: M]');
    expect(places).toEqual(['line 7', 'line 9', 'line 12']);
  });

  it('can name each other, but not hold themselves', () => {
    expect(adopted('A[^1]\n\n[^1]: one[^2]\n[^2]: two[^1]\n').text).toBe(
      'A[Footnote: one[Footnote: two[^1]]]',
    );
    expect(adopted('[^1]: one[^2]\n[^2]: two[^1]\n').text).toBe(
      '[Footnote: one[Footnote: two[^1]]]',
    );
  });

  it('are left as text without a note, in code, and when escaped', () => {
    const { text, places } = adopted('A[^no] `[^1]` \\[^1]\n\n    [^1]: code\n');
    expect(text).toContain('A[^no] `[^1]` [^1]');
    expect(places).toBeUndefined();
  });

  it('are no part of the title, and keep the heading in the text', () => {
    const { text, title } = adopted('# Plan[^1]\n\n[^1]: Draft\n', true);
    expect(title).toBe('Plan');
    expect(text).toBe('# Plan[Footnote: Draft]');
  });
});
