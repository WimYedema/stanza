import { describe, expect, it } from 'vitest';
import type { StyleName } from '@stanza/core';
import { parseStylesheet } from './stylesheet.js';

/** A stylesheet that the checks of ADR 0130 pass, with one style replaced or added. */
function sheet(styles: Record<string, string> = {}, rest = ''): string {
  const paragraph: Record<string, string> = {
    body: '{ space-after: 6, variants: { strong: { bold: true }, emphasis: { italic: true } } }',
    'heading-1': '{ size: 16, bold: true, space-before: 12, keep-with-next: true }',
    'heading-2': '{ based-on: heading-1, size: 15 }',
    'heading-3': '{ based-on: heading-1, size: 14 }',
    'heading-4': '{ based-on: heading-1, size: 13 }',
    'heading-5': '{ based-on: heading-1, size: 12 }',
    'heading-6': '{ based-on: heading-1, size: 11 }',
    code: '{ font: mono }',
    'list-bulleted': '{ indent-left: 18 }',
    'list-numbered': '{ based-on: list-bulleted }',
    ...styles,
  };
  const lines = Object.entries(paragraph).map(([name, value]) => `  ${name}: ${value}`);
  return `keimeno-format: 1
tokens:
  fonts:
    mono: ['Consolas']
    serif: ['Georgia']
paragraph-styles:
${lines.join('\n')}
table-styles:
  table: { header-row: { bold: true } }
${rest}`;
}

/** The code and path of each diagnostic of the checks. */
const found = (text: string): string[] =>
  parseStylesheet(text, { looks: true }).diagnostics.map((d) => `${d.code} ${d.path ?? ''}`);

describe('the checks of how a stylesheet looks (ADR 0130)', () => {
  it('finds nothing in a stylesheet that tells its styles apart', () => {
    expect(found(sheet())).toEqual([]);
  });

  it('runs only when asked, as a build does not', () => {
    expect(parseStylesheet(sheet({ body: '{}' })).diagnostics).toEqual([]);
  });

  it('warns of body paragraphs that run together, and not of a cell or header style', () => {
    expect(found(sheet({ body: '{}' }))).toEqual([
      'paragraphs-not-separated paragraph-styles.body.space-after',
    ]);
    expect(found(sheet({ body: '{ first-line-indent: 12 }' }))).toEqual([]);
    expect(
      found(
        sheet(
          { cell: '{ based-on: body, space-after: 0 }', small: '{ space-after: 0 }' },
          'page-templates:\n  page:\n    size: A4\n    margins: { top: 72, right: 72, bottom: 72, left: 72 }\n    header: { style: small, left: x }\n',
        ).replace('table: { header-row', 'table: { cell-style: cell, header-row'),
      ),
      // The template is here for its header; it has no title matter (ADR 0144).
    ).toEqual(['no-title-matter page-templates.page']);
  });

  it('warns of a heading like body text, two levels alike, and headings that are not kept', () => {
    expect(
      found(
        sheet({
          'heading-5': '{ based-on: heading-1, size: 12.5 }',
          'heading-6': '{ space-before: 6, space-after: 8, keep-with-next: true }',
        }),
      ),
    ).toEqual([
      'heading-like-body paragraph-styles.heading-6.size',
      'heading-space-reversed paragraph-styles.heading-6.space-after',
      'headings-alike paragraph-styles.heading-5.size',
    ]);
    expect(found(sheet({ 'heading-1': '{ size: 16, bold: true }' }))).toContain(
      'heading-not-kept paragraph-styles.heading-3.keep-with-next',
    );
  });

  it('lets the number tell two numbered levels apart (ADR 0131)', () => {
    const numbered = {
      'heading-1':
        '{ size: 16, bold: true, space-before: 12, keep-with-next: true, numbered: true }',
      'heading-5': '{ based-on: heading-4 }',
      'heading-6': '{ based-on: heading-5 }',
    };
    expect(found(sheet(numbered))).toEqual([]);
    expect(
      found(sheet({ ...numbered, 'heading-6': '{ based-on: heading-5, numbered: false }' })),
    ).toEqual(['headings-alike paragraph-styles.heading-6.size']);
  });

  it('warns of a page break before any style but a level-1 heading', () => {
    expect(
      found(
        sheet({
          'heading-1':
            '{ size: 16, bold: true, space-before: 12, keep-with-next: true, page-break-before: true }',
          appendix: '{ based-on: heading-1 }',
          'heading-2': '{ size: 15, bold: true, keep-with-next: true, page-break-before: true }',
        }),
      ),
    ).toEqual(['page-break-before-style paragraph-styles.heading-2.page-break-before']);
  });

  it('warns of a variant that does not show, a list without indent and code that is not monospace', () => {
    expect(
      found(
        sheet({
          lead: '{ based-on: body, bold: true }',
          'list-bulleted': '{}',
          code: '{ font: serif }',
        }),
      ),
    ).toEqual([
      'code-not-monospace paragraph-styles.code.font',
      'list-levels-alike paragraph-styles.list-bulleted.indent-left',
      'list-levels-alike paragraph-styles.list-numbered.indent-left',
      'variant-invisible paragraph-styles.lead.variants.strong',
    ]);
  });

  it('warns of a font that does not come with Word, by the first of each token (B-339)', () => {
    const message = (families: string): string | undefined =>
      parseStylesheet(sheet().replace("['Georgia']", families), { looks: true }).diagnostics.find(
        (d) => d.code === 'font-not-with-word' && d.path === 'tokens.fonts.serif',
      )?.message;
    expect(message("['georgia', 'Made Up Sans']")).toBeUndefined();
    expect(message("['Made Up Sans', 'Other Sans', 'Cambria']")).toBe(
      '"Made Up Sans" does not come with Word, so a reader who does not have it sees another font, and pages may break elsewhere. Word does not use the other fonts of the list. Put a font that comes with Word first, such as Cambria.',
    );
    expect(message("['Made Up Sans']")).toMatch(/elsewhere\. Put a font .* Calibri or Cambria\.$/);
    expect(message("['Made Up Mono']")).toMatch(/such as Consolas\.$/);
  });

  it('warns of a header row like the rows, and not of a table on a cover', () => {
    const plain = sheet().replace('table: { header-row: { bold: true } }', 'table: {}');
    expect(found(plain)).toEqual(['header-row-like-rows table-styles.table.header-row']);
    expect(
      found(
        `${plain}  cover-table: {}\npage-templates:\n  page:\n    size: A4\n    margins: { top: 72, right: 72, bottom: 72, left: 72 }\n    cover:\n      - table:\n          style: cover-table\n          rows: []\n`,
      ),
    ).toEqual(['header-row-like-rows table-styles.table.header-row']);
  });
});

describe('suppress on a style (ADR 0130)', () => {
  it('suppresses a check of the style with a reason, and not of the styles based on it', () => {
    const text = sheet({
      'heading-5': `\n    based-on: heading-1\n    size: 12.5\n    suppress:\n      headings-alike: 'Run-in.'`,
      'heading-6': '{ based-on: heading-5, size: 12.2 }',
    });
    expect(found(text)).toEqual(['headings-alike paragraph-styles.heading-6.size']);
    expect(
      parseStylesheet(text).stylesheet.paragraphStyles.get('heading-5' as StyleName)?.suppress,
    ).toEqual(new Map([['headings-alike', 'Run-in.']]));
  });

  it('warns of a suppression without a reason, one that suppresses nothing, and one of no check', () => {
    expect(
      found(
        sheet({
          body: `\n    space-after: 6\n    suppress:\n      paragraphs-not-separated:\n      heading-not-kept: 'Not a heading.'\n      invalid-yaml: 'x'`,
        }),
      ),
    ).toEqual([
      'suppression-without-reason paragraph-styles.body.suppress.paragraphs-not-separated',
      'unused-suppression paragraph-styles.body.suppress.heading-not-kept',
      'unused-suppression paragraph-styles.body.suppress.invalid-yaml',
    ]);
  });

  it('reports a reason that is not text', () => {
    expect(
      parseStylesheet(sheet({ body: '{ space-after: 6, suppress: { headings-alike: 3 } }' }))
        .diagnostics[0],
    ).toMatchObject({
      code: 'invalid-type',
      path: 'paragraph-styles.body.suppress.headings-alike',
    });
  });
});

describe('a page template without title matter (ADR 0144)', () => {
  const page = (body: string): string => `page-templates:\n  page:\n${body}`;
  const titleBlock = "    title-block:\n      - text: '[](keimeno:title)'\n";
  const cover = "    cover:\n      - text: '[](keimeno:title)'\n";

  it('warns of a template with neither a title block nor a cover, at the template', () => {
    expect(found(sheet({}, page('    size: A4\n')))).toEqual([
      'no-title-matter page-templates.page',
    ]);
  });

  it('finds nothing in a template with a title block or a cover', () => {
    expect(found(sheet({}, page(titleBlock)))).toEqual([]);
    expect(found(sheet({}, page(cover)))).toEqual([]);
  });

  it('lets a template suppress it with a reason, and warns of a suppression it does not need', () => {
    const form = "    suppress:\n      no-title-matter: 'A form: its title is in its first row.'\n";
    expect(found(sheet({}, page(`    size: A4\n${form}`)))).toEqual([]);
    expect(found(sheet({}, page(`${titleBlock}${form}`)))).toEqual([
      'unused-suppression page-templates.page.suppress.no-title-matter',
    ]);
    expect(found(sheet({}, page('    suppress:\n      no-title-matter:\n')))).toEqual([
      'no-title-matter page-templates.page',
      'suppression-without-reason page-templates.page.suppress.no-title-matter',
    ]);
  });
});
