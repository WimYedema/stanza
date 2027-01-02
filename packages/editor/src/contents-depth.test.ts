// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { parseDocument, parseStylesheet, serializeDocument } from '@stanza/format';
import { createStanzaEditor, type StanzaEditor } from './editor.js';

const { stylesheet } = parseStylesheet(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../../fixtures/example-project/styles/default.yaml',
    ),
    'utf8',
  ),
);

let editor: StanzaEditor | undefined;
afterEach(() => {
  editor?.destroy();
  document.body.replaceChildren();
});

/** An editor with the table of contents selected, whose block has this body. */
function open(body: string): StanzaEditor {
  const element = document.createElement('div');
  document.body.append(element);
  const text = `---\nkeimeno-format: 1\n---\n\n\`\`\`keimeno-toc\n${body}\n\`\`\`\n\n# One\n\n## Two\n\n### Three\n`;
  editor = createStanzaEditor({ element, stylesheet, document: parseDocument(text).document });
  editor.selectAt(0);
  return editor;
}
const entries = (): (string | null)[] =>
  [...document.querySelectorAll('.stanza-block p')].map((each) => each.textContent);
const written = (api: StanzaEditor): string => {
  const { document: back } = api.getDocument();
  return back === undefined ? '' : serializeDocument(back);
};

describe('set-contents-depth (B-525)', () => {
  it('changes the levels that the table of contents lists, in the file and on the page', () => {
    const api = open('depth: 2');
    expect(entries()).toHaveLength(2);
    expect(api.run({ type: 'set-contents-depth', depth: 3 })).toEqual({ ok: true });
    expect(entries()).toHaveLength(3);
    expect(written(api)).toContain('```keimeno-toc\ndepth: 3\n```');
    // It stays selected, so that the Properties tab goes on showing it.
    expect(api.getSelectionPath().at(-1)?.contentsDepth).toBe(3);
  });

  it('shows the default of a block that says none, which can be written', () => {
    const api = open('');
    expect(api.getSelectionPath().at(-1)?.contentsDepth).toBe(3);
    expect(api.run({ type: 'set-contents-depth', depth: 1 })).toEqual({ ok: true });
    expect(written(api)).toContain('```keimeno-toc\ndepth: 1\n```');
  });

  it('is refused for a level without a style, a depth that is none, and another block', () => {
    const api = open('depth: 2');
    expect(api.run({ type: 'set-contents-depth', depth: 4 })).toMatchObject({
      ok: false,
      reason: 'unknown-style',
      message: 'The stylesheet has no style "toc-4" for a table of contents.',
    });
    expect(api.run({ type: 'set-contents-depth', depth: 7 })).toMatchObject({ ok: false });
    const figures = open('of: figures');
    expect(figures.getSelectionPath().at(-1)?.contentsDepth).toBeUndefined();
    expect(figures.run({ type: 'set-contents-depth', depth: 1 })).toMatchObject({ ok: false });
  });
});
