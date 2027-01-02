import { describe, expect, it } from 'vitest';
import { parseStylesheet } from '@stanza/format';
import type { Diagnostic, StyleName } from '@stanza/core';
import { RunStyles, splitToggles } from './run-styles.js';

describe('splitToggles', () => {
  it('keeps changes that a character style can express', () => {
    expect(splitToggles({ bold: true, color: 'FF0000' }, {})).toEqual({
      style: { bold: true, color: 'FF0000' },
      direct: {},
    });
  });

  it('writes an explicit property to switch off a toggle the paragraph style has on', () => {
    expect(splitToggles({ bold: false, italics: true }, { bold: true })).toEqual({
      style: { italics: true },
      direct: { bold: false },
    });
  });

  it('drops an off value for a toggle that is not on', () => {
    expect(splitToggles({ bold: false }, {})).toEqual({ style: {}, direct: {} });
    expect(splitToggles({ italics: false }, { italics: false })).toEqual({ style: {}, direct: {} });
  });
});

describe('a lead-in (ADR 0189)', () => {
  const { stylesheet } = parseStylesheet(`keimeno-format: 1
paragraph-styles:
  body: { variants: { strong: { bold: true, italic: true } } }
  list-terms: { based-on: body, variants: { lead-in: { bold: true, color: "#aa0000" } } }
character-styles:
  lead-in: { italic: true }
`);
  const terms = 'list-terms' as StyleName;
  const strong = [{ type: 'strong' }] as const;

  it('gets a character style of its own, in place of that of strong', () => {
    const runs = new RunStyles(stylesheet, new Set(), []);
    expect(runs.format(terms, strong, undefined, true)).toEqual({ style: 'ListTermsLeadIn' });
    expect(runs.format(terms, strong)).toEqual({ style: 'ListTermsStrong' });
    expect(runs.styles()).toMatchObject([
      { name: 'List Terms Lead In', run: { bold: true, color: 'AA0000' } },
      { name: 'List Terms Strong', run: { bold: true, italics: true } },
    ]);
    expect(runs.styles()[0]?.run).not.toHaveProperty('italics');
  });

  it('is strong in a style that has no lead-ins', () => {
    const runs = new RunStyles(stylesheet, new Set(), []);
    expect(runs.format('body' as StyleName, strong, undefined, true)).toEqual({
      style: 'NormalStrong',
    });
  });

  it('is told apart from a character style of the same name', () => {
    const found: Diagnostic[] = [];
    const runs = new RunStyles(stylesheet, new Set(), found);
    runs.format(terms, strong, undefined, true);
    runs.format(terms, [{ type: 'style', name: 'lead-in' as StyleName }]);
    expect(found).toMatchObject([{ code: 'style-id-collision' }]);
  });
});
