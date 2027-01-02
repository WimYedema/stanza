import { applyCoverPreset } from './cover-presets.js';
import { setBlock, type StylesheetEdit } from './edit-stylesheet.js';
import { parseStylesheet } from './stylesheet.js';

/**
 * The title block of a new project (ADR 0144), the title and, under it, the authors, in the
 * paragraph styles `title` and `title-meta`; and where the title of a layout shows, which the style
 * editor asks (ADR 0207). The default stylesheet has the title block on its templates.
 */

const lines = (...text: readonly string[]): string => text.join('\n');

/** The value of `title-block`, as YAML lines. */
export const TITLE_BLOCK = lines(
  '- style: title',
  "  text: '[Untitled](keimeno:title)'",
  '- style: title-meta',
  "  text: '[](keimeno:authors)'",
);

/**
 * The paragraph styles the title block uses, as YAML lines, for a stylesheet that has none: based on
 * `body`, with no color, so that they use only what every stylesheet has.
 */
export const TITLE_BLOCK_STYLES: readonly (readonly [string, string])[] = [
  [
    'title',
    lines(
      'based-on: body',
      'size: 24',
      'bold: true',
      'space-after: 4',
      'line-spacing: { multiple: 1 }',
      'keep-with-next: true',
    ),
  ],
  ['title-meta', lines('based-on: body', 'space-after: 18')],
];

/** Where the title of a layout shows (ADR 0207): on a cover page, above the text, both or neither. */
export interface TitlePlaces {
  readonly cover: boolean;
  readonly titleBlock: boolean;
}

/** The cover a layout starts with when it is given one (ADR 0207). */
export const FIRST_COVER = 'classic';

/**
 * The stylesheet with the title of a page template in the places that are asked for (ADR 0207). A
 * cover that is there stays and a new one is the classic preset; a title block that is there stays
 * and a new one is that of a new project, with the styles it uses that the stylesheet lacks. What
 * is not asked for is removed. One edit: refused as a whole when any part of it would make an error.
 */
export function placeTitle(source: string, template: string, places: TitlePlaces): StylesheetEdit {
  const sheet = parseStylesheet(source).stylesheet;
  const page = [...sheet.pageTemplates].find(([name]) => name === template)?.[1];
  if (page === undefined) {
    return {
      ok: false,
      code: 'invalid-value',
      message: `There is no page template "${template}".`,
    };
  }
  const known = new Set<string>(sheet.paragraphStyles.keys());
  const at = ['page-templates', template];
  const steps: ((current: string) => StylesheetEdit)[] = [];
  if (!places.cover && page.cover !== undefined) {
    steps.push((current) => setBlock(current, [...at, 'cover'], undefined));
  }
  if (!places.titleBlock && page.titleBlock !== undefined) {
    steps.push((current) => setBlock(current, [...at, 'title-block'], undefined));
  }
  if (places.cover && page.cover === undefined) {
    steps.push((current) => applyCoverPreset(current, template, FIRST_COVER));
  }
  if (places.titleBlock && page.titleBlock === undefined) {
    steps.push(
      ...TITLE_BLOCK_STYLES.filter(([name]) => !known.has(name)).map(
        ([name, body]) =>
          (current: string) =>
            setBlock(current, ['paragraph-styles', name], body),
      ),
      (current) => setBlock(current, [...at, 'title-block'], TITLE_BLOCK),
    );
  }
  let text = source;
  for (const step of steps) {
    const edited = step(text);
    if (!edited.ok) return edited;
    text = edited.text;
  }
  return { ok: true, text };
}
