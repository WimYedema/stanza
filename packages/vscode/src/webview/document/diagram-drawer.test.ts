// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { base64Of, createDiagramDrawer, errorLine } from './diagram-drawer.js';

afterEach(() => {
  document.head.replaceChildren();
  delete (globalThis as { mermaid?: unknown }).mermaid;
});

/** The script element the drawer added, once it has. */
async function scriptAdded(): Promise<HTMLScriptElement> {
  for (let tries = 0; tries < 20; tries += 1) {
    const script = document.head.querySelector('script');
    if (script !== null) return script;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  throw new Error('No script was added.');
}

describe('Mermaid in the page (item 268)', () => {
  it('is loaded only when a diagram is drawn, by a script with the nonce of the page', async () => {
    const drawer = createDiagramDrawer('vscode-resource://x/mermaid.min.js', 'n1');
    expect(document.head.querySelector('script')).toBeNull();
    const styles: (string | null)[] = [];
    (globalThis as { mermaid?: unknown }).mermaid = {
      initialize: () => undefined,
      // The second drawing is measured with the CSS of the first in a style with the nonce.
      render: (_id: string, source: string) => {
        const style = document.head.querySelector('style');
        styles.push(style === null ? null : style.getAttribute('nonce'));
        return Promise.resolve({
          svg: `<svg viewBox="0 0 ${String(source.length)} 5"><style>#d1{fill:red}</style></svg>`,
        });
      },
    };
    const drawing = drawer.draw('p4c8w2m7ra', 'flowchart LR', {});
    const script = await scriptAdded();
    expect(script.getAttribute('nonce')).toBe('n1');
    expect(script.src).toBe('vscode-resource://x/mermaid.min.js');
    script.dispatchEvent(new Event('load'));
    expect(await drawing).toMatchObject({ widthPx: 12, heightPx: 5 });
    expect(styles).toEqual([null, 'n1']);
    expect(document.head.querySelector('style')).toBeNull();
  });

  it('says when it cannot be loaded, and tries again on the next drawing', async () => {
    const drawer = createDiagramDrawer('vscode-resource://x/mermaid.min.js', 'n1');
    const drawing = drawer.draw('p4c8w2m7ra', 'flowchart LR', {});
    (await scriptAdded()).dispatchEvent(new Event('error'));
    expect(await drawing).toEqual({ error: 'Mermaid could not be loaded.' });
    document.head.replaceChildren();
    void drawer.draw('p4c8w2m7ra', 'flowchart LR', {});
    expect(await scriptAdded()).not.toBeNull();
  });

  it('draws under an ID that starts with a letter, so that its CSS applies (item 323)', async () => {
    const ids: string[] = [];
    (globalThis as { mermaid?: unknown }).mermaid = {
      initialize: () => undefined,
      render: (id: string) => {
        ids.push(id);
        return Promise.resolve({ svg: '<svg viewBox="0 0 4 5"></svg>' });
      },
    };
    const drawer = createDiagramDrawer('m.js', undefined);
    const drawing = drawer.draw('7c7tfjqmkj', 'flowchart LR', {});
    (await scriptAdded()).dispatchEvent(new Event('load'));
    await drawing;
    expect(ids).toEqual(['diagram-7c7tfjqmkj']);
  });

  it('gives the error of a source with its line', async () => {
    (globalThis as { mermaid?: unknown }).mermaid = {
      initialize: () => undefined,
      render: () => Promise.reject(new Error('Parse error on line 2:\nx')),
    };
    const drawer = createDiagramDrawer('m.js', undefined);
    const drawing = drawer.draw('p4c8w2m7ra', 'flowchart LR\n  A -->', {});
    (await scriptAdded()).dispatchEvent(new Event('load'));
    expect(await drawing).toEqual({ error: 'Parse error on line 2:\nx', line: 2 });
  });
});

describe('the helpers of the drawer', () => {
  it('read the line an error names', () => {
    expect(errorLine('Parse error on line 3:')).toBe(3);
    expect(errorLine('Lexical error on line 12. Unrecognized text.')).toBe(12);
    expect(errorLine('No diagram type detected')).toBeUndefined();
  });

  it('write bytes in base64, also more than fit in one call', () => {
    const bytes = new Uint8Array(100_000).map((_, index) => index % 251);
    expect(base64Of(bytes)).toBe(Buffer.from(bytes).toString('base64'));
  });
});
