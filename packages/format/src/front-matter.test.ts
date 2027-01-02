import { describe, expect, it } from 'vitest';
import { renameFrontMatterValue } from './front-matter.js';

const document = (line: string): string =>
  `---\ntitle: "A"\n${line}\n---\n\n# A\n\npage-template: page\n`;
const rename = (line: string): string | undefined =>
  renameFrontMatterValue(document(line), 'page-template', 'page', 'letter');

describe('another value for a field of the front matter (ADR 0217)', () => {
  it.each([
    ['page-template: "page"', 'page-template: "letter"'],
    ["page-template: 'page' # as agreed", 'page-template: "letter" # as agreed'],
    ['page-template: page', 'page-template: "letter"'],
  ])('changes %s', (before, after) => {
    expect(rename(before)).toBe(document(after));
  });

  it('leaves another value, a value it cannot read, and text outside the front matter', () => {
    expect(rename('page-template: "plain"')).toBeUndefined();
    expect(rename('page-template: |\n  page')).toBeUndefined();
    expect(rename('subtitle: "page"')).toBeUndefined();
  });
});
