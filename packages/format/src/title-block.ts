import { hasTitleMatter } from '@stanza/core';
import { setBlock, type StylesheetEdit } from './edit-stylesheet.js';
import { parseStylesheet } from './stylesheet.js';

/**
 * The title block of a new project, and Add title block (ADR 0144): the title and, under it, the
 * authors, in the paragraph styles `title` and `title-meta`. The default stylesheet has it on its
 * templates, and the style editor writes it into a template that has no title matter, adding the
 * styles it uses that the stylesheet does not have, as a cover preset does (ADR 0100).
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

/**
 * The stylesheet with the title block written into a page template that has neither a title block
 * nor a cover, and the styles it uses that the stylesheet lacks added first. One edit: refused as a
 * whole when any part of it would make an error.
 */
export function addTitleBlock(source: string, template: string): StylesheetEdit {
  const sheet = parseStylesheet(source).stylesheet;
  const page = [...sheet.pageTemplates].find(([name]) => name === template)?.[1];
  if (page === undefined) {
    return {
      ok: false,
      code: 'invalid-value',
      message: `There is no page template "${template}".`,
    };
  }
  if (hasTitleMatter(page)) {
    return {
      ok: false,
      code: 'invalid-value',
      message: `The page template "${template}" already has title matter.`,
    };
  }
  const known = new Set<string>(sheet.paragraphStyles.keys());
  const steps: ((current: string) => StylesheetEdit)[] = [
    ...TITLE_BLOCK_STYLES.filter(([name]) => !known.has(name)).map(
      ([name, body]) =>
        (current: string) =>
          setBlock(current, ['paragraph-styles', name], body),
    ),
    (current: string) =>
      setBlock(current, ['page-templates', template, 'title-block'], TITLE_BLOCK),
  ];
  let text = source;
  for (const step of steps) {
    const edited = step(text);
    if (!edited.ok) return edited;
    text = edited.text;
  }
  return { ok: true, text };
}
