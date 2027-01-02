import { describe, expect, it } from 'vitest';
import { inlineText, type Block, type Inline } from '@stanza/core';
import { adoptMarkdown } from './adopt.js';
import { parseDocument } from './parse.js';
import { serializeDocument } from './serialize.js';

function adopted(source: string) {
  const result = adoptMarkdown(source);
  if (!result.ok) throw new Error(result.message);
  return result;
}

const codes = (source: string): string[] => adopted(source).report.diagnostics.map((d) => d.code);

const textOf = (block: Block | undefined): string =>
  block !== undefined && 'content' in block
    ? block.content.map((inline: Inline) => inlineText(inline)).join('')
    : '';

describe('adoptMarkdown', () => {
  it('reads a Markdown file without front matter, with nothing to report', () => {
    const { document, report } = adopted(
      '# Notes\n\nA *first* paragraph.\n\n- one\n- two\n\n| a | b |\n| - | - |\n| 1 | 2 |\n',
    );
    expect(document.blocks.map((b) => b.type)).toEqual(['heading', 'paragraph', 'list', 'table']);
    expect(document.meta).toEqual({ title: 'Notes', fields: {} });
    expect(report.diagnostics.map((d) => d.code)).toEqual(['title-from-heading']);
  });

  describe('the title (ADR 0219)', () => {
    /** The title, the levels and texts of the headings, and the codes of the report. */
    const titled = (source: string, titleShown: boolean) => {
      const result = adoptMarkdown(source, { titleShown });
      if (!result.ok) throw new Error(result.message);
      const { document, report } = result;
      return [
        document.meta.title,
        document.blocks.flatMap((block) =>
          block.type === 'heading' ? [`${String(block.level)} ${textOf(block)}`] : [],
        ),
        report.diagnostics.map((d) => d.code),
      ];
    };
    const PLAN = '# Project *plan*\n\nText\n\n## Goal\n\n### Why\n';

    it('is the first heading, which stays where the page does not show the title', () => {
      expect(titled(PLAN, false)).toEqual([
        'Project plan',
        ['1 Project plan', '2 Goal', '3 Why'],
        ['title-from-heading'],
      ]);
    });

    it('leaves the text where the page shows it, and the headings under it go up', () => {
      expect(titled(PLAN, true)).toEqual([
        'Project plan',
        ['1 Goal', '2 Why'],
        ['title-from-heading', 'title-heading-left-out', 'headings-moved-up'],
      ]);
    });

    it('does not move the headings when there are more at level 1', () => {
      expect(titled('# Plan\n\n## Goal\n\n# Costs\n', true)).toEqual([
        'Plan',
        ['2 Goal', '1 Costs'],
        ['title-from-heading', 'title-heading-left-out'],
      ]);
    });

    it('comes from the front matter first, and another heading then stays', () => {
      const front = (title: string): string => `---\ntitle: ${title}\n---\n\n${PLAN}`;
      expect(titled(front('Project plan'), true)).toEqual([
        'Project plan',
        ['1 Goal', '2 Why'],
        ['title-heading-left-out', 'headings-moved-up'],
      ]);
      expect(titled(front('Other'), true)).toEqual([
        'Other',
        ['1 Project plan', '2 Goal', '3 Why'],
        [],
      ]);
    });

    it('is not a heading after text, at a lower level or without text', () => {
      for (const source of ['Text\n\n# Plan\n', '## Plan\n', '#\n\nText\n']) {
        expect(titled(source, true)[0]).toBeUndefined();
      }
    });
  });

  it('writes a document that the dialect reads back without a finding', () => {
    const { document } = adopted(
      '# Notes\n\nText with `code` and [a link](https://example.com).\n',
    );
    const text = serializeDocument({ ...document, meta: { title: 'Notes', fields: {} } });
    const again = parseDocument(text);
    expect(again.diagnostics).toEqual([]);
    expect(again.document.blocks).toEqual(document.blocks);
  });

  describe('front matter', () => {
    it('keeps a title that is text, and names the other keys that are left out', () => {
      const { document, report } = adopted(
        '---\ntitle: "Release notes"\nlayout: post\ntags: [a, b]\n---\n\n# Hi\n',
      );
      expect(document.meta).toEqual({ title: 'Release notes', fields: {} });
      expect(report.diagnostics).toEqual([
        {
          severity: 'info',
          code: 'front-matter-keys',
          message: 'Front matter keys were left out.',
          count: 2,
          places: ['layout', 'tags'],
        },
      ]);
    });

    it('counts lines of the source, front matter included', () => {
      const { report } = adopted('---\ntitle: T\n---\n\n# Hi\n\n<div>x</div>\n');
      expect(report.diagnostics[0]).toMatchObject({
        code: 'html-unsupported',
        places: ['line 7'],
      });
    });

    it('leaves out front matter that is not YAML, and says so', () => {
      const { document, report } = adopted('---\na: [\n---\n\nText\n');
      expect(document.meta).toEqual({ fields: {} });
      expect(report.diagnostics.map((d) => [d.severity, d.code])).toEqual([
        ['warning', 'front-matter-unreadable'],
      ]);
      expect(textOf(document.blocks[0])).toBe('Text');
    });

    it('refuses a file that is a Stanza document already', () => {
      for (const key of ['keimeno-format', 'stanza-format']) {
        const result = adoptMarkdown(`---\n${key}: 1\ntitle: T\n---\n\nText\n`);
        expect(result).toMatchObject({ ok: false, reason: 'already-stanza' });
      }
    });
  });

  describe('the report', () => {
    it('names content that is gone as a warning, and content kept in another form as info', () => {
      const { report } = adopted(
        [
          '> quoted',
          '',
          '---',
          '',
          '<div>raw</div>',
          '',
          'line one  ',
          'line two',
          '',
          'An ![alt text](a.png "t")',
          '',
          '[x](https://example.com "title")',
          '',
          '3. third',
          '',
          '| a | b |',
          '| :- | -: |',
          '| 1 | 2 |',
          '',
        ].join('\n'),
      );
      const severities = Object.fromEntries(report.diagnostics.map((d) => [d.code, d.severity]));
      expect(severities).toEqual({
        'html-unsupported': 'warning',
        'blockquote-unsupported': 'info',
        'hard-break-unsupported': 'info',
        'image-unsupported': 'info',
        'link-title-unsupported': 'info',
        'list-start-unsupported': 'info',
      });
    });

    it('lists warnings first, then the rest in a fixed order', () => {
      expect(codes('> q\n\n---\n\n<p>x</p>\n')).toEqual([
        'html-unsupported',
        'blockquote-unsupported',
      ]);
    });

    it('groups a finding by code, with a count and the lines of the first cases', () => {
      const lines = `Intro\n\n${Array.from({ length: 12 }, () => '<div>x</div>\n').join('\n')}`;
      const [entry] = adopted(lines).report.diagnostics;
      expect(entry?.count).toBe(12);
      expect(entry?.places).toHaveLength(10);
      expect(entry?.places[0]).toBe('line 3');
    });

    it('keeps the content of a block quote and the alt text of an image', () => {
      const { document } = adopted('> inside\n\nAn ![alt text](a.png)\n');
      expect(document.blocks.map(textOf)).toEqual(['inside', 'An alt text']);
    });
  });

  it('turns reference links into ordinary links, and reports the definitions', () => {
    const { document, report } = adopted(
      'See [the guide][g] and [docs].\n\n[g]: https://example.com/guide\n[docs]: https://example.com/docs\n',
    );
    expect(document.blocks).toHaveLength(1);
    const [paragraph] = document.blocks;
    if (paragraph?.type !== 'paragraph') throw new Error('Expected a paragraph.');
    const links = paragraph.content.flatMap((inline) =>
      inline.marks.filter((m) => m.type === 'link'),
    );
    expect(links).toEqual([
      { type: 'link', href: 'https://example.com/guide' },
      { type: 'link', href: 'https://example.com/docs' },
    ]);
    expect(report.diagnostics).toEqual([
      {
        severity: 'info',
        code: 'reference-links',
        message: 'Reference links were turned into ordinary links.',
        count: 2,
        places: ['g', 'docs'],
      },
    ]);
  });

  it('keeps the author comments when the title heading goes', () => {
    const source = '<!-- a -->\n\n# T\n\n<!-- b -->\n\n## Part\n\n<!-- c -->\n\nText\n';
    const result = adoptMarkdown(source, { titleShown: true });
    if (!result.ok) throw new Error(result.message);
    expect(result.document.comments).toEqual(['a', 'b']);
    expect(result.document.blocks.map((block) => block.comments)).toEqual([undefined, ['c']]);
    expect(result.document.blocks[0]).toMatchObject({ type: 'heading', level: 1 });
  });

  it('does not change how the dialect reader treats reference links', () => {
    const parsed = parseDocument(
      '---\nkeimeno-format: 1\n---\n\nSee [docs].\n\n[docs]: https://example.com\n',
    );
    expect(textOf(parsed.document.blocks[0])).toBe('See [docs].');
  });
});
