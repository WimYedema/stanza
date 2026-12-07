import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { MERMAID_VERSION, mermaidElementId, sizedSvg } from '@stanza/core';
import type { DiagramDrawer } from '@stanza/project';
import { chromium, type Browser } from 'playwright-core';

/** Each way, the PNG of a diagram has this many pixels per CSS pixel of its SVG (ADR 0104). */
const PNG_SCALE = 3;

/**
 * The browsers that are tried, in order: those that come with the system or are commonly
 * installed. Playwright finds each where it is installed and never downloads one.
 */
const CHANNELS = ['msedge', 'chrome', 'chromium'] as const;

/** The Mermaid script that Stanza ships, and its version. */
function mermaidScript(): { readonly path: string; readonly version: string } {
  const require = createRequire(import.meta.url);
  const main = require.resolve('mermaid');
  // The package's main file is in `dist`, beside the bundle for browsers.
  let directory = dirname(main);
  while (!directory.endsWith('mermaid') && dirname(directory) !== directory) {
    directory = dirname(directory);
  }
  const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')) as {
    version?: string;
  };
  return { path: join(directory, 'dist', 'mermaid.min.js'), version: manifest.version ?? '' };
}

/** A drawer and what closes it, or why there is none. */
export type DrawerResult =
  | { readonly ok: true; readonly drawer: DiagramDrawer; readonly close: () => Promise<void> }
  | { readonly ok: false; readonly message: string };

/** Launches the first installed browser that starts, or explains that there is none. */
async function launchBrowser(): Promise<Browser | string> {
  const executablePath = process.env['STANZA_BROWSER'];
  if (executablePath !== undefined && executablePath !== '') {
    try {
      return await chromium.launch({ executablePath, headless: true });
    } catch (error) {
      const reason = error instanceof Error ? (error.message.split('\n')[0] ?? '') : String(error);
      return `the browser in STANZA_BROWSER did not start: ${reason}`;
    }
  }
  for (const channel of CHANNELS) {
    try {
      return await chromium.launch({ channel, headless: true });
    } catch {
      // Not installed; try the next.
    }
  }
  return 'no browser was found. Install Microsoft Edge or Google Chrome, or set STANZA_BROWSER to the path of a Chromium-based browser.';
}

/**
 * A drawer that runs Mermaid in a headless browser that is already installed (ADR 0104). Every
 * request of its pages is refused, so nothing is fetched: Mermaid is the copy that Stanza ships.
 */
export async function openMermaidDrawer(): Promise<DrawerResult> {
  const script = mermaidScript();
  if (script.version !== MERMAID_VERSION) {
    return {
      ok: false,
      message: `Mermaid ${script.version} is installed, but Stanza draws with ${MERMAID_VERSION}.`,
    };
  }
  const browser = await launchBrowser();
  if (typeof browser === 'string') return { ok: false, message: browser };
  const context = await browser.newContext({ deviceScaleFactor: PNG_SCALE });
  await context.route('**/*', (route) => route.abort());
  const drawing = await context.newPage();
  await drawing.setContent('<!doctype html><html><body></body></html>');
  await drawing.addScriptTag({ content: readFileSync(script.path, 'utf8') });
  const picture = await context.newPage();

  const drawer: DiagramDrawer = {
    draw: async (id, source, config) =>
      drawing.evaluate(
        async ({ id, source, config }) => {
          const mermaid = (
            globalThis as unknown as {
              mermaid: {
                initialize: (config: unknown) => void;
                render: (id: string, source: string) => Promise<{ svg: string }>;
              };
            }
          ).mermaid;
          mermaid.initialize(config);
          try {
            const { svg } = await mermaid.render(id, source);
            return { svg };
          } catch (error) {
            return { error: error instanceof Error ? error.message : String(error) };
          }
        },
        { id: mermaidElementId(String(id)), source, config },
      ),
    png: async (svg, size) => {
      const width = Math.ceil(size.widthPx);
      const height = Math.ceil(size.heightPx);
      await picture.setViewportSize({ width, height });
      await picture.setContent(
        `<!doctype html><html><body style="margin:0;background:transparent">${sizedSvg(svg, size)}</body></html>`,
      );
      return new Uint8Array(
        await picture.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width, height } }),
      );
    },
  };
  return { ok: true, drawer, close: () => browser.close() };
}
