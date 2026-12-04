// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildStylesHtml } from '../../host/styles-html.js';
import type { StylesWebviewMessage } from '../../shared/styles-protocol.js';

const STYLESHEET = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    '../../../../../fixtures/example-project/styles/default.yaml',
  ),
  'utf8',
);

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe('the page of the style editor', () => {
  it('starts, shows the samples, and reaches a cell of the marks grid and its inspector', async () => {
    const html = buildStylesHtml({ nonce: 'test', scriptUri: 'styles.js', cspSource: 'test:' });
    document.documentElement.innerHTML = new DOMParser().parseFromString(
      html,
      'text/html',
    ).documentElement.innerHTML;
    Element.prototype.scrollIntoView = vi.fn();
    const sent: StylesWebviewMessage[] = [];
    vi.stubGlobal('acquireVsCodeApi', () => ({
      postMessage: (message: StylesWebviewMessage) => {
        sent.push(message);
      },
      getState: () => undefined,
      setState: () => undefined,
    }));
    // The whole script runs here: a page that throws while it starts stays grey.
    await import('./main.js');
    expect(sent).toEqual([{ type: 'ready' }]);
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'init', text: STYLESHEET } }));

    const byId = (id: string): HTMLElement => {
      const found = document.getElementById(id);
      if (found === null) throw new Error(`No #${id}.`);
      return found;
    };
    expect(byId('studio').hidden).toBe(false);
    expect(byId('inspector').contains(byId('panel'))).toBe(true);
    expect(byId('samples').querySelectorAll('.sample').length).toBeGreaterThan(0);

    // A sample selects its style for the inspector.
    byId('samples').querySelector<HTMLElement>('.sample')?.click();
    expect(byId('panel').hidden).toBe(false);

    // The Marks part, and a gap in it, which the inspector of a gap answers.
    const marks = [...byId('styles-parts').querySelectorAll('button')].find(
      (button) => button.textContent === 'Marks',
    );
    marks?.click();
    expect(byId('marks').hidden).toBe(false);
    expect(byId('samples').hidden).toBe(true);
    const gap = byId('marks').querySelector<HTMLButtonElement>('.mark-cell.undeclared');
    const left = byId('marks').querySelector<HTMLButtonElement>('.mark-cell.left-off');
    left?.click();
    expect(byId('panel').hidden).toBe(false);
    expect(byId('panel').querySelector('.mark-row.focused')).not.toBeNull();
    if (gap !== null) {
      gap.click();
      expect(byId('gap').hidden).toBe(false);
      expect(byId('panel').hidden).toBe(true);
    }
  });
});
