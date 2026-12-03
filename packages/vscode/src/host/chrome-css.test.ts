import { describe, expect, it } from 'vitest';
import { CHROME_CSS } from './chrome-css.js';
import { buildHtml } from './html.js';
import { buildStylesHtml } from './styles-html.js';

const input = { scriptUri: 'x.js', nonce: 'n', cspSource: 'c' };
const pages = {
  'the document editor': buildHtml(input),
  'the style editor': buildStylesHtml(input),
};

describe('the styles both editors share (item 275)', () => {
  for (const [name, page] of Object.entries(pages)) {
    it(`are in the page of ${name} once, before its own`, () => {
      const style = /<style nonce="n">([\s\S]*?)<\/style>/.exec(page)?.[1] ?? '';
      expect(style.trimStart().startsWith(CHROME_CSS.trim())).toBe(true);
      expect(page.split('.bar-menu {').length).toBe(2);
    });
  }

  it('mark a checked menu entry with a check mark', () => {
    expect(CHROME_CSS).toContain('::before { content: "\\2713";');
  });

  it('dock the inspector beside the element marked inspected', () => {
    expect(CHROME_CSS).toContain('body.inspector-docked .inspected >');
    expect(pages['the document editor']).toContain('id="editing" class="inspected"');
  });

  it('take VS Code theme colours for the top bar, the menus and the inspector', () => {
    const chrome = CHROME_CSS.split('\n').filter((line) =>
      /^\s*(#toolbar|\.bar-menu|#inspector)/.test(line),
    );
    expect(chrome.length).toBeGreaterThan(20);
    // A fixed colour is only a fallback of a theme colour.
    const fixed = chrome.filter((line) =>
      line.replace(/var\(--vscode-[\w-]+, [^)]*\)?\)/g, '').match(/#[0-9a-f]{6}\b/i),
    );
    expect(fixed).toEqual([]);
  });
});
