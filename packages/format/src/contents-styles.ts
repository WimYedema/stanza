import {
  BODY_STYLE,
  levelsWithoutTocStyle,
  resolveParagraphStyle,
  tocStyleName,
  type Stylesheet,
} from '@stanza/core';
import { setProperty, type StylesheetEdit, type YamlValue } from './edit-stylesheet.js';
import { parseStylesheet } from './stylesheet.js';

/** How much further a level is indented than the one above it, when the stylesheet shows no step. */
const DEFAULT_STEP_PT = 18;

/** The indent of the entries of a level, in points. */
const indentOf = (stylesheet: Stylesheet, level: number): number =>
  resolveParagraphStyle(stylesheet, tocStyleName(level))?.paragraph.indentLeftPt ?? 0;

/** The style of the entries of a level, from those of the levels above it, which are there. */
function styleOfLevel(stylesheet: Stylesheet, level: number): YamlValue {
  if (level === 1) return { 'based-on': BODY_STYLE };
  const above = indentOf(stylesheet, level - 1);
  const step = level > 2 ? above - indentOf(stylesheet, level - 2) : 0;
  return {
    'based-on': tocStyleName(level - 1),
    'indent-left': above + (step > 0 ? step : DEFAULT_STEP_PT),
  };
}

/**
 * Adds the styles that a table of contents of `depth` levels needs and the stylesheet does not have
 * (ADR 0018): each is the style of the level above it, indented one step further. The styles that
 * are there, and the rest of the text with its comments, stay as they are.
 */
export function addContentsStyles(source: string, depth: number): StylesheetEdit {
  let text = source;
  for (const level of levelsWithoutTocStyle(parseStylesheet(source).stylesheet, depth)) {
    const edited = setProperty(
      text,
      ['paragraph-styles', tocStyleName(level)],
      styleOfLevel(parseStylesheet(text).stylesheet, level),
    );
    if (!edited.ok) return edited;
    text = edited.text;
  }
  return { ok: true, text };
}
