import { describe, expect, it } from 'vitest';
import { parseStylesheet } from './stylesheet.js';
import { TITLE_BLOCK_STYLES, addTitleBlock } from './title-block.js';

/** Add title block (ADR 0144): the title block of a new project, written into a template. */

const SHEET = `keimeno-format: 1
paragraph-styles:
  body: { space-after: 6 }
  title: { based-on: body, size: 30 }
page-templates:
  page:
    size: A4
  covered:
    cover:
      - text: '[](keimeno:title)'
`;

describe('addTitleBlock', () => {
  it('writes the title block, and the styles it uses that the stylesheet does not have', () => {
    const edited = addTitleBlock(SHEET, 'page');
    if (!edited.ok) throw new Error(edited.message);
    const { stylesheet, diagnostics } = parseStylesheet(edited.text);
    // The edit adds no problem; the stylesheet's own (it lacks the reserved styles) stay.
    expect(diagnostics).toEqual(parseStylesheet(SHEET).diagnostics);
    const page = stylesheet.pageTemplates.get('page' as never);
    expect(page?.titleBlock?.map((entry) => ('style' in entry ? entry.style : undefined))).toEqual([
      'title',
      'title-meta',
    ]);
    // The style the stylesheet has stays as it is; the other is added.
    expect(stylesheet.paragraphStyles.get('title' as never)?.text.sizePt).toBe(30);
    expect(stylesheet.paragraphStyles.has('title-meta' as never)).toBe(true);
    expect(TITLE_BLOCK_STYLES.map(([name]) => name)).toEqual(['title', 'title-meta']);
  });

  it('refuses a template that has title matter, or that does not exist', () => {
    expect(addTitleBlock(SHEET, 'covered')).toMatchObject({ ok: false });
    expect(addTitleBlock(SHEET, 'nowhere')).toMatchObject({ ok: false });
  });
});
