import { describe, expect, it } from 'vitest';
import { parseDocument } from '@stanza/format';
import { layoutRemovalBlocker, layoutUses } from './page-layouts.js';

const document = (path: string, template?: string) => ({
  path,
  document: parseDocument(
    `---\ntitle: "A"\n${template === undefined ? '' : `page-template: "${template}"\n`}---\n\n# A\n`,
  ).document,
});
const DOCUMENTS = [document('a.k.md'), document('b.k.md', 'letter'), document('c.k.md', 'page')];

describe('the documents that use a page layout (ADR 0217)', () => {
  it('counts a document that names none with the default', () => {
    const uses = layoutUses({ defaults: {} }, DOCUMENTS);
    expect(uses.fallback).toBe('page');
    expect(Object.fromEntries(uses.named)).toEqual({ letter: ['b.k.md'], page: ['c.k.md'] });
    expect(Object.fromEntries(uses.used)).toEqual({
      page: ['a.k.md', 'c.k.md'],
      letter: ['b.k.md'],
    });
  });

  it('takes the default of the project', () => {
    const uses = layoutUses({ defaults: { pageTemplate: 'letter' } }, DOCUMENTS);
    expect(uses.fallback).toBe('letter');
    expect(uses.used.get('letter')).toEqual(['a.k.md', 'b.k.md']);
  });

  it('says what keeps a layout', () => {
    const many = Array.from({ length: 7 }, (_, n) => document(`${String(n)}.k.md`, 'letter'));
    const uses = layoutUses({ defaults: {} }, many);
    expect(layoutRemovalBlocker(uses, 'letter', { size: 3 })).toBe(
      'These documents use the layout letter: 0.k.md, 1.k.md, 2.k.md, 3.k.md, 4.k.md and 2 more. Give them another layout first.',
    );
    expect(layoutRemovalBlocker(uses, 'page', { size: 3 })).toMatch(/is the default/);
    expect(layoutRemovalBlocker(uses, 'plain', { size: 3 })).toBeUndefined();
    expect(layoutRemovalBlocker(uses, 'plain', { size: 1 })).toMatch(/is the only one/);
  });
});
