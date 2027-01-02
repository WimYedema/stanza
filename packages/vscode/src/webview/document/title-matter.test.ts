// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocumentMeta, FieldDeclaration, SlotPart } from '@stanza/core';
import { parseStylesheet } from '@stanza/format';
import { createSheet } from '../shared/sheet.js';
import {
  FIELD_CLASS,
  FIXED_CLASS,
  createTitleMatterFields,
  labelOf,
  withProperty,
  type PropertyKey,
} from './title-matter.js';

/** Title matter written on the page (ADR 0143). */

const META: DocumentMeta = {
  title: 'Pump test',
  authors: ['Ann', 'Bo'],
  fields: { site: 'North' },
};
const DECLARED = new Map<string, FieldDeclaration>([
  ['site', { type: 'string', required: false, label: 'Site' }],
  ['reviewers', { type: 'list', required: false }],
]);

describe('withProperty', () => {
  it('sets and removes the title, the authors and the classification', () => {
    expect(withProperty(META, 'title', ' Pump trial ', DECLARED).title).toBe('Pump trial');
    expect('title' in withProperty(META, 'title', '  ', DECLARED)).toBe(false);
    expect(withProperty(META, 'authors', 'Ann,  Cy , ', DECLARED).authors).toEqual(['Ann', 'Cy']);
    expect('authors' in withProperty(META, 'authors', '', DECLARED)).toBe(false);
    expect(withProperty(META, 'classification', 'Internal', DECLARED).classification).toBe(
      'Internal',
    );
  });

  it('writes a field as text, or as a list where it is declared as one or is one', () => {
    expect(withProperty(META, 'field:site', 'South', DECLARED).fields).toEqual({ site: 'South' });
    expect(withProperty(META, 'field:reviewers', 'Di, Ed', DECLARED).fields['reviewers']).toEqual([
      'Di',
      'Ed',
    ]);
    expect(withProperty(META, 'field:site', '', DECLARED).fields).toEqual({});
    // A field the project does not declare is written all the same.
    expect(withProperty(META, 'field:room', '3B', DECLARED).fields['room']).toBe('3B');
  });

  it('labels a property by its built-in label, its declared label, or its name', () => {
    expect(labelOf('authors', DECLARED)).toBe('Authors');
    expect(labelOf('field:site', DECLARED)).toBe('Site');
    expect(labelOf('field:review-date', DECLARED)).toBe('Review date');
  });
});

describe('the fields of the title matter', () => {
  const written: [PropertyKey, string][] = [];
  const toBody = vi.fn();
  let fields: ReturnType<typeof createTitleMatterFields>;
  let editable = true;

  const title: SlotPart = { kind: 'token', token: 'title', label: 'Untitled' };
  const authors: SlotPart = { kind: 'token', token: 'authors', label: '' };
  const version: SlotPart = { kind: 'token', token: 'version', label: 'Draft' };

  /** Draws lines of parts as paragraphs, as the sheet does. */
  const draw = (meta: DocumentMeta, ...lines: readonly (readonly SlotPart[])[]): void => {
    document.body.replaceChildren(
      ...lines.map((parts) => {
        const paragraph = document.createElement('p');
        fields.draw(parts, meta, paragraph);
        return paragraph;
      }),
    );
    fields.drawn();
  };
  const all = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(`.${FIELD_CLASS}`)];
  const type = (field: HTMLElement | undefined, text: string): void => {
    if (field === undefined) throw new Error('No field.');
    field.textContent = text;
    field.dispatchEvent(new Event('input'));
  };
  const key = (field: HTMLElement | undefined, name: string, shiftKey = false): void => {
    field?.dispatchEvent(new KeyboardEvent('keydown', { key: name, shiftKey, cancelable: true }));
  };

  beforeEach(() => {
    written.length = 0;
    toBody.mockClear();
    editable = true;
    fields = createTitleMatterFields({
      fields: () => DECLARED,
      editable: () => editable,
      write: (property, value) => written.push([property, value]),
      toBody,
    });
  });
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('makes the properties fields, with their label as placeholder, and leaves other text as it is', () => {
    draw(
      { fields: {} },
      [{ kind: 'text', text: 'By ' }, authors],
      [title, { kind: 'text', text: ' ' }, version],
    );
    const [byline, heading] = document.querySelectorAll('p');
    expect(byline?.textContent).toBe('By ');
    expect(all().map((field) => [field.dataset['property'], field.dataset['placeholder']])).toEqual(
      [
        ['authors', 'Authors'],
        ['title', 'Title'],
      ],
    );
    expect(all()[0]?.getAttribute('contenteditable')).toBe('plaintext-only');
    // The version is set by the build: drawn, not typed into.
    const fixed = heading?.querySelector(`.${FIXED_CLASS}`);
    expect(fixed?.textContent).toBe('Draft');
    expect(fixed?.getAttribute('contenteditable')).toBeNull();
    expect(fixed?.getAttribute('title')).toBe(
      'The version is set by the build, from the tags of Git, unless the document gives one.',
    );
  });

  it('writes a field when the cursor leaves it, and only when it changed', () => {
    draw(META, [title], [authors]);
    const [heading, byline] = all();
    heading?.focus();
    byline?.focus();
    expect(written).toEqual([]);
    heading?.focus();
    type(heading, 'Pump trial');
    byline?.focus();
    expect(written).toEqual([['title', 'Pump trial']]);
  });

  it('puts back what a field had on Escape, and writes nothing', () => {
    draw(META, [title], [title]);
    const [first, second] = all();
    first?.focus();
    type(first, 'Something else');
    // A property shown twice is one value: the other follows what is typed.
    expect(second?.textContent).toBe('Something else');
    key(first, 'Escape');
    expect(first?.textContent).toBe('Pump test');
    expect(second?.textContent).toBe('Pump test');
    expect(written).toEqual([]);
  });

  it('goes to the next field on Tab and Enter, back on Shift+Tab, and from the last to the body', () => {
    draw(META, [title], [authors]);
    const [heading, byline] = all();
    heading?.focus();
    key(heading, 'Tab');
    expect(document.activeElement).toBe(byline);
    key(byline, 'Tab', true);
    expect(document.activeElement).toBe(heading);
    key(heading, 'Enter');
    expect(document.activeElement).toBe(byline);
    type(byline, 'Ann, Cy');
    key(byline, 'ArrowDown');
    expect(toBody).toHaveBeenCalledOnce();
    expect(written).toEqual([['authors', 'Ann, Cy']]);
  });

  it('gives the focus back to a field that is drawn again, with what was typed', () => {
    draw(META, [title], [authors]);
    const [, byline] = all();
    byline?.focus();
    type(byline, 'Ann, Cy, D');
    // The sheet is drawn again, as after a write of another field or a change of the stylesheet.
    draw(META, [title], [authors]);
    const again = all()[1];
    expect(again).not.toBe(byline);
    expect(document.activeElement).toBe(again);
    expect(again?.textContent).toBe('Ann, Cy, D');
  });

  it('writes nothing while the document cannot be edited', () => {
    editable = false;
    draw(META, [title]);
    const [heading] = all();
    expect(heading?.getAttribute('contenteditable')).toBe('false');
    heading?.focus();
    type(heading, 'Changed');
    heading?.blur();
    expect(written).toEqual([]);
  });
});

describe('the sheet with fields', () => {
  it('keeps the empty entries of the title block, so that they can be filled (ADR 0143)', () => {
    const { stylesheet } = parseStylesheet(`keimeno-format: 1
page-templates:
  page:
    title-block:
      - text: '[Untitled](keimeno:title)'
      - text: 'Site: [](keimeno:field:site)'
`);
    const cover = document.createElement('div');
    const titleBlock = document.createElement('div');
    const header = document.createElement('div');
    const footer = document.createElement('div');
    document.body.append(cover, titleBlock, header, footer);
    const fields = createTitleMatterFields({
      fields: () => undefined,
      editable: () => true,
      write: () => undefined,
      toBody: () => undefined,
    });
    createSheet({ cover, titleBlock, header, footer, fields }).update({
      stylesheet,
      defaults: {},
      document: { meta: { fields: {} }, blocks: [] },
    });
    expect(titleBlock.hidden).toBe(false);
    expect([...titleBlock.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['', 'Site: ']);
    expect(
      [...titleBlock.querySelectorAll<HTMLElement>(`.${FIELD_CLASS}`)].map(
        (field) => field.dataset['placeholder'],
      ),
    ).toEqual(['Title', 'Site']);
    document.body.replaceChildren();
    document.head.replaceChildren();
  });
});
