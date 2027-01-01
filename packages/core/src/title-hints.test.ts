import { describe, expect, it } from 'vitest';
import type { Block, Inline } from './document.js';
import { n, plainStyle, sheet } from './stylesheet.testing.js';
import { applyMetaPatch, findTitleHints, type TitleHintContext } from './title-hints.js';

/** The hints of title matter written by hand (ADR 0143, B-424 and B-428). */

/** A stylesheet with a style of a title, and one based on it. */
const DEFAULT_STYLESHEET_STYLES = sheet({
  paragraph: { title: plainStyle, 'cover-title': { ...plainStyle, basedOn: n('title') } },
});

const text = (value: string): Inline[] => [{ type: 'text', text: value, marks: [] }];
const heading = (value: string): Block => ({ type: 'heading', level: 1, content: text(value) });
const paragraph = (value: string): Block => ({ type: 'paragraph', content: text(value) });
const context = (patch: Partial<TitleHintContext> = {}): TitleHintContext => ({
  showsTitle: true,
  quiet: false,
  properties: new Map([
    ['site', { key: 'field:site', list: false }],
    ['reviewers', { key: 'field:reviewers', list: true }],
  ]),
  ...patch,
});
const kinds = (blocks: readonly Block[], given = context()): string[] =>
  findTitleHints(blocks, DEFAULT_STYLESHEET_STYLES, given).map((hint) => hint.kind);

describe('a typed title', () => {
  it("is offered as the document's title, and goes where the template shows the title", () => {
    const [hint] = findTitleHints(
      [heading('Pump test'), paragraph('Text.')],
      DEFAULT_STYLESHEET_STYLES,
      context(),
    );
    expect(hint).toMatchObject({
      kind: 'typed-title',
      first: 0,
      last: 0,
      label: "Make this the document's title",
      conversion: { type: 'properties', patch: { title: 'Pump test' }, remove: true },
    });
  });

  it('stays where the template shows no title, and is not offered when it changes nothing', () => {
    const shown = context({ showsTitle: false });
    expect(
      findTitleHints([heading('Pump test')], DEFAULT_STYLESHEET_STYLES, shown)[0]?.conversion,
    ).toEqual({ type: 'properties', patch: { title: 'Pump test' }, remove: false });
    // The same title, and no title block: setting it again changes nothing.
    expect(kinds([heading('Pump test')], { ...shown, title: 'Pump test' })).toEqual([
      'no-title-matter',
    ]);
    // Another title already: the heading is the author's.
    expect(kinds([heading('Pump test')], context({ title: 'Other' }))).toEqual([]);
  });

  it('replaces another title where the template shows none, and keeps the heading (B-454)', () => {
    const [hint, ...rest] = findTitleHints(
      [heading('Pump test'), paragraph('Text.')],
      DEFAULT_STYLESHEET_STYLES,
      context({ showsTitle: false, title: 'Other' }),
    );
    expect(rest).toEqual([]);
    expect(hint).toMatchObject({
      kind: 'typed-title',
      label: "Make this the document's title",
      conversion: { type: 'properties', patch: { title: 'Pump test' }, remove: false },
    });
    expect(hint?.why).toContain('"Other"');
  });

  it('is a level 1 heading or a paragraph in a style of a title, not a heading of another level', () => {
    expect(kinds([{ type: 'heading', level: 2, content: text('Pump test') }])).toEqual([]);
    expect(kinds([{ ...paragraph('Pump test'), style: n('cover-title') }])).toEqual([
      'typed-title',
    ]);
    expect(kinds([paragraph('Pump test')])).toEqual([]);
  });
});

describe('typed lines of properties', () => {
  it('moves lines at the top whose labels name properties, after a typed title', () => {
    const hints = findTitleHints(
      [
        heading('Pump test'),
        paragraph('Author: Ann, Bo'),
        paragraph('Site: North\nReviewers: Cy; Di'),
        heading('Introduction'),
        paragraph('Classification: Internal'),
      ],
      DEFAULT_STYLESHEET_STYLES,
      context(),
    );
    expect(hints.map((hint) => hint.kind)).toEqual(['typed-title', 'typed-properties']);
    expect(hints[1]).toMatchObject({
      first: 1,
      last: 2,
      label: "Move to the document's properties",
      conversion: {
        type: 'properties',
        remove: true,
        patch: { authors: ['Ann', 'Bo'], fields: { site: 'North', reviewers: ['Cy', 'Di'] } },
      },
    });
  });

  it('stops at a line whose label names no property, and offers nothing for one alone', () => {
    expect(kinds([paragraph('Room: 3B'), paragraph('Author: Ann')])).toEqual([]);
    const hints = findTitleHints(
      [paragraph('Author: Ann'), paragraph('Room: 3B')],
      DEFAULT_STYLESHEET_STYLES,
      context(),
    );
    expect(hints.map((hint) => [hint.kind, hint.first, hint.last])).toEqual([
      ['typed-properties', 0, 0],
    ]);
  });

  it('is offered only for the blocks that were touched', () => {
    const blocks = [paragraph('Author: Ann'), paragraph('Site: North'), paragraph('Text.')];
    expect(findTitleHints(blocks, DEFAULT_STYLESHEET_STYLES, context(), (i) => i === 2)).toEqual(
      [],
    );
    expect(
      findTitleHints(blocks, DEFAULT_STYLESHEET_STYLES, context(), (i) => i === 1).map(
        (hint) => hint.kind,
      ),
    ).toEqual(['typed-properties']);
  });
});

describe('a template without title matter', () => {
  it('points to the Properties tab, unless the template means to have none', () => {
    const none = context({ showsTitle: false });
    const [hint] = findTitleHints([paragraph('Text.')], DEFAULT_STYLESHEET_STYLES, none);
    expect(hint).toMatchObject({
      kind: 'no-title-matter',
      label: 'Title and properties…',
      conversion: { type: 'open', action: 'document-properties' },
    });
    expect(kinds([paragraph('Text.')], { ...none, quiet: true })).toEqual([]);
    expect(kinds([paragraph('Text.')])).toEqual([]);
  });
});

describe('applyMetaPatch', () => {
  it('sets what the patch holds and keeps the rest', () => {
    expect(
      applyMetaPatch(
        { title: 'Old', classification: 'Open', fields: { site: 'South', room: '1' } },
        { title: 'New', authors: ['Ann'], fields: { site: 'North' } },
      ),
    ).toEqual({
      title: 'New',
      authors: ['Ann'],
      classification: 'Open',
      fields: { site: 'North', room: '1' },
    });
  });
});

describe('a typed version (B-485)', () => {
  it("becomes the document's own version with the other lines", () => {
    const [hint] = findTitleHints(
      [paragraph('Author: Ann Example'), paragraph('Version: 2')],
      DEFAULT_STYLESHEET_STYLES,
      context(),
    );
    expect(hint).toMatchObject({
      first: 0,
      last: 1,
      conversion: { patch: { authors: ['Ann Example'], fields: { version: '2' } } },
    });
  });
});
