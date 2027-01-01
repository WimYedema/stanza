import { mermaidElementId, readSvgSize, sizedSvg } from '@stanza/core';

/**
 * Mermaid in the page of the editor (ADR 0104, item 268). The page loads the copy of Mermaid that
 * the extension ships, `dist/mermaid.min.js`, the same file the command line draws with, and only
 * when a document has a diagram: it is 5 MB, and a document without one opens as fast as before
 * (ADR 0101). It is loaded by a script element with the nonce of the page, so the policy of the
 * page stays as it is.
 *
 * That policy refuses the styles that Mermaid puts in the page while it draws, and Mermaid measures
 * its text with them: without them the boxes come out the wrong size. So a diagram is drawn twice.
 * The first drawing gives the CSS that Mermaid wrote into its SVG; that CSS goes into a style
 * element with the nonce, and the second drawing is measured with it. The SVG it gives has the
 * size and layout that the command line draws.
 */

/** What the page needs of Mermaid. */
interface Mermaid {
  initialize(config: unknown): void;
  render(id: string, source: string): Promise<{ readonly svg: string }>;
}

/** Each way, the PNG of a diagram has this many pixels per CSS pixel of its SVG (ADR 0104). */
const PNG_SCALE = 3;

export interface DrawnDiagram {
  readonly svg: string;
  readonly widthPx: number;
  readonly heightPx: number;
}

/** What Mermaid could not draw, with the line of the source it names, when it names one. */
export interface DiagramError {
  readonly error: string;
  readonly line?: number;
}

export interface DiagramDrawer {
  /** The SVG of a diagram, or what Mermaid says is wrong with its source. */
  draw(
    id: string,
    source: string,
    config: Readonly<Record<string, unknown>>,
  ): Promise<DrawnDiagram | DiagramError>;
  /** The diagram as a PNG of three times its size each way, on a transparent background. */
  png(drawn: DrawnDiagram): Promise<Uint8Array>;
}

/** The line that an error of Mermaid names, as "Parse error on line 3". */
export function errorLine(message: string): number | undefined {
  const match = /\bline (\d+)/i.exec(message);
  return match === null ? undefined : Number(match[1]);
}

/** The bytes in base64, without the stack limit of `String.fromCharCode(...bytes)`. */
export function base64Of(bytes: Uint8Array): string {
  let binary = '';
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(binary);
}

/** An SVG as a data URL with its size in pixels, as the editor shows a diagram. */
export const svgDataUrl = (drawn: DrawnDiagram): string =>
  `data:image/svg+xml;base64,${base64Of(new TextEncoder().encode(sizedSvg(drawn.svg, drawn)))}`;

/**
 * A drawer that loads Mermaid from `scriptUrl` the first time it draws. Drawings take turns, since
 * Mermaid has one configuration for the page.
 */
export function createDiagramDrawer(scriptUrl: string, nonce: string | undefined): DiagramDrawer {
  let loaded: Promise<Mermaid> | undefined;
  let turn: Promise<unknown> = Promise.resolve();

  function load(): Promise<Mermaid> {
    loaded ??= new Promise<Mermaid>((resolve, reject) => {
      const script = document.createElement('script');
      if (nonce !== undefined) script.setAttribute('nonce', nonce);
      script.src = scriptUrl;
      script.addEventListener('load', () => {
        const mermaid = (globalThis as { mermaid?: Mermaid }).mermaid;
        if (mermaid === undefined) reject(new Error('Mermaid did not start.'));
        else resolve(mermaid);
      });
      script.addEventListener('error', () => {
        reject(new Error('Mermaid could not be loaded.'));
      });
      document.head.append(script);
    });
    // A failed load is tried again on the next drawing.
    loaded.catch(() => {
      loaded = undefined;
    });
    return loaded;
  }

  async function render(mermaid: Mermaid, id: string, source: string): Promise<string> {
    const first = (await mermaid.render(id, source)).svg;
    const css = /<style>([\s\S]*?)<\/style>/.exec(first)?.[1];
    if (css === undefined || css === '') return first;
    const style = document.createElement('style');
    if (nonce !== undefined) style.setAttribute('nonce', nonce);
    style.textContent = css;
    document.head.append(style);
    try {
      return (await mermaid.render(id, source)).svg;
    } finally {
      style.remove();
    }
  }

  async function draw(
    id: string,
    source: string,
    config: Readonly<Record<string, unknown>>,
  ): Promise<DrawnDiagram | DiagramError> {
    let mermaid: Mermaid;
    try {
      mermaid = await load();
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
    const elementId = mermaidElementId(id);
    try {
      mermaid.initialize(config);
      const svg = await render(mermaid, elementId, source);
      const size = readSvgSize(svg);
      return size === undefined
        ? { error: 'Mermaid drew an SVG without a size.' }
        : { svg, ...size };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const line = errorLine(message);
      return { error: message, ...(line !== undefined ? { line } : {}) };
    } finally {
      // Mermaid can leave the element it drew in behind when the source is wrong.
      document.getElementById(`d${elementId}`)?.remove();
    }
  }

  async function png(drawn: DrawnDiagram): Promise<Uint8Array> {
    const image = new Image();
    image.src = svgDataUrl(drawn);
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(drawn.widthPx) * PNG_SCALE;
    canvas.height = Math.ceil(drawn.heightPx) * PNG_SCALE;
    const context = canvas.getContext('2d');
    if (context === null) throw new Error('The page cannot draw a PNG.');
    context.scale(PNG_SCALE, PNG_SCALE);
    context.drawImage(image, 0, 0, drawn.widthPx, drawn.heightPx);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/png');
    });
    if (blob === null) throw new Error('The page could not make a PNG.');
    return new Uint8Array(await blob.arrayBuffer());
  }

  /** Runs one drawing after the one before it, whatever became of that. */
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const next = turn.then(work, work);
    turn = next.catch(() => undefined);
    return next;
  }

  return {
    draw: (id, source, config) => inTurn(() => draw(id, source, config)),
    png: (drawn) => inTurn(() => png(drawn)),
  };
}
