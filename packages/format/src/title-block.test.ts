import { describe, expect, it } from 'vitest';
import { parseStylesheet } from './stylesheet.js';
import { TITLE_BLOCK_STYLES, placeTitle } from './title-block.js';

/** Where the title of a layout shows (ADR 0207), with the title block of a new project (ADR 0144). */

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

const pageOf = (text: string, name: string) =>
  parseStylesheet(text).stylesheet.pageTemplates.get(name as never);
const placed = (source: string, name: string, cover: boolean, titleBlock: boolean): string => {
  const edited = placeTitle(source, name, { cover, titleBlock });
  if (!edited.ok) throw new Error(edited.message);
  // The edit adds no problem; the stylesheet's own (it lacks the reserved styles) stay.
  expect(parseStylesheet(edited.text).diagnostics).toEqual(parseStylesheet(SHEET).diagnostics);
  return edited.text;
};

describe('placeTitle', () => {
  it('writes the title block, and the styles it uses that the stylesheet does not have', () => {
    const text = placed(SHEET, 'page', false, true);
    const { stylesheet } = parseStylesheet(text);
    expect(
      pageOf(text, 'page')?.titleBlock?.map((entry) =>
        'style' in entry ? entry.style : undefined,
      ),
    ).toEqual(['title', 'title-meta']);
    // The style the stylesheet has stays as it is; the other is added.
    expect(stylesheet.paragraphStyles.get('title' as never)?.text.sizePt).toBe(30);
    expect(stylesheet.paragraphStyles.has('title-meta' as never)).toBe(true);
    expect(TITLE_BLOCK_STYLES.map(([name]) => name)).toEqual(['title', 'title-meta']);
  });

  it('moves the title to a cover from the classic preset, and away again', () => {
    const block = placed(SHEET, 'page', false, true);
    const cover = placed(block, 'page', true, false);
    expect(pageOf(cover, 'page')?.cover).toBeDefined();
    expect(pageOf(cover, 'page')?.titleBlock).toBeUndefined();
    const nowhere = placed(cover, 'page', false, false);
    expect(pageOf(nowhere, 'page')?.cover).toBeUndefined();
  });

  it('keeps the cover there is when the title block is added', () => {
    const both = placed(SHEET, 'covered', true, true);
    expect(pageOf(both, 'covered')?.cover).toEqual(pageOf(SHEET, 'covered')?.cover);
    expect(pageOf(both, 'covered')?.titleBlock).toHaveLength(2);
    expect(placed(both, 'covered', true, true)).toBe(both);
  });

  it('refuses a template that does not exist', () => {
    expect(placeTitle(SHEET, 'nowhere', { cover: true, titleBlock: false })).toMatchObject({
      ok: false,
    });
  });
});
