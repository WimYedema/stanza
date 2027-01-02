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

    // Edit layout of a document opens its layout where the title is set (ADR 0207).
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'document-layout', name: 'page', document: 'one.k.md', open: true },
      }),
    );
    expect(byId('layout-view').hidden).toBe(false);
    expect(byId('parts').querySelector('[aria-pressed="true"]')?.textContent).toBe('Title');
    expect(byId('pages').querySelector('.title-places')?.closest('[hidden]')).toBeNull();
  });

  it('shows the checks of how the stylesheet looks, and the levels of the project (B-383)', async () => {
    vi.resetModules();
    const html = buildStylesHtml({ nonce: 'test', scriptUri: 'styles.js', cspSource: 'test:' });
    document.documentElement.innerHTML = new DOMParser().parseFromString(
      html,
      'text/html',
    ).documentElement.innerHTML;
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal('acquireVsCodeApi', () => ({
      postMessage: () => undefined,
      getState: () => undefined,
      setState: () => undefined,
    }));
    await import('./main.js');
    // heading-2 looks like body: the same font, size and colour, not bold.
    const text = STYLESHEET.replaceAll('\r\n', '\n').replace(
      '  heading-2:\n    based-on: heading-1\n    size: 14\n',
      '  heading-2:\n    based-on: body\n    size: 11\n    keep-with-next: true\n',
    );
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'init', text } }));
    const problems = document.getElementById('problems');
    const panel = document.getElementById('panel');
    expect(problems?.hidden).toBe(false);
    const link = [...(problems?.querySelectorAll<HTMLButtonElement>('.problem-link') ?? [])].find(
      (each) => each.title === 'heading-like-body',
    );
    expect(link?.textContent).toMatch(/^heading-2: The heading style "heading-2" looks like body/);
    link?.click();
    expect(panel?.hidden).toBe(false);
    expect(panel?.querySelector('.style-checks')?.textContent).toContain(
      'heading-like-body The heading style "heading-2" looks like body text',
    );
    expect(panel?.querySelector('.style-checks')?.textContent).toContain('Set size.');
    expect(problems?.classList.contains('warning')).toBe(true);

    // A font that does not come with Word is shown at its token in the Theme view (B-339).
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'text', text: text.replace("body: ['", "body: ['Made Up Sans', '") },
      }),
    );
    const font = [...(problems?.querySelectorAll<HTMLButtonElement>('.problem-link') ?? [])].find(
      (each) => each.title === 'font-not-with-word',
    );
    expect(font?.textContent).toMatch(/^body: "Made Up Sans" does not come with Word/);
    font?.click();
    expect(document.querySelector('#theme .style-checks')?.textContent).toContain(
      'font-not-with-word',
    );
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'text', text } }));
    link?.click();

    // A project that makes the check an error sees it as one, in the bar and the inspector (B-406).
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'check-levels', levels: { 'heading-like-body': 'error' } },
      }),
    );
    expect(problems?.classList.contains('error')).toBe(true);
    expect(problems?.classList.contains('warning')).toBe(false);
    expect(problems?.textContent).toMatch(/error/);
    const checks = panel?.querySelector('.style-checks');
    expect(checks?.classList.contains('error')).toBe(true);
    expect(checks?.textContent).toContain('Error:');

    // A project that turns the check off does not see it.
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'check-levels', levels: { 'heading-like-body': 'off' } },
      }),
    );
    expect(problems?.textContent).not.toContain('heading-like-body');
    expect(panel?.querySelector('.style-checks')?.textContent ?? '').not.toContain(
      'heading-like-body',
    );
  });
});
