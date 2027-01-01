import { getSchema } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { describe, expect, it } from 'vitest';
import { introducedViolations, violations } from './block-styles.js';
import { schemaExtensions } from './schema.js';
import { COMMANDS_STYLESHEET } from './styles.testing.js';

const schema = getSchema(schemaExtensions());
const stylesheet = COMMANDS_STYLESHEET.stylesheet;

const paragraph = (value: string, style?: string, marks: string[] = []) => ({
  type: 'paragraph',
  attrs: style === undefined ? {} : { style },
  content: [{ type: 'text', text: value, marks: marks.map((type) => ({ type })) }],
});
const build = (...blocks: object[]): EditorNode =>
  schema.nodeFromJSON({ type: 'doc', content: blocks });

/** What an edit introduces, counted over the whole of both documents, as it was before item 242. */
function whole(before: EditorNode, after: EditorNode): string[] {
  const previous = violations(before, stylesheet);
  return [...violations(after, stylesheet)]
    .filter(([key, count]) => count > (previous.get(key) ?? 0))
    .map(([key]) => key.replace('\u0000', ' '));
}

const introduced = (before: EditorNode, after: EditorNode): string[] =>
  introducedViolations(before, after, stylesheet).map(({ style, mark }) => `${style} ${mark}`);

// "plain" does not allow strong; one block already breaks that and must not count again.
const bad = paragraph('Already strong', 'plain', ['strong']);
const ok = (value: string) => paragraph(value, undefined, ['strong']);
const before = build(ok('One'), bad, ok('Two'), ok('Three'));

describe('introducedViolations counts only the blocks that changed (item 242)', () => {
  it.each([
    ['an edit elsewhere', build(ok('One more'), bad, ok('Two'), ok('Three')), []],
    [
      'a new style that refuses a mark',
      build(ok('One'), bad, paragraph('Two', 'plain', ['strong']), ok('Three')),
      ['plain strong'],
    ],
    [
      'a new block that breaks a rule',
      build(ok('One'), bad, bad, ok('Two'), ok('Three')),
      ['plain strong'],
    ],
    ['a block that broke a rule removed', build(ok('One'), ok('Two'), ok('Three')), []],
    [
      'the last block changed',
      build(ok('One'), bad, ok('Two'), paragraph('Three', 'plain', ['strong'])),
      ['plain strong'],
    ],
    ['nothing changed', before, []],
  ])('after %s', (_name, after, expected) => {
    expect(introduced(before, after)).toEqual(expected);
    expect(introduced(before, after)).toEqual(whole(before, after));
  });
});
