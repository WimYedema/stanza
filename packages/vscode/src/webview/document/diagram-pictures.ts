import type { WebviewMessage } from '../../shared/protocol.js';
import { base64Of, type DiagramDrawer, type DrawnDiagram } from './diagram-drawer.js';

/**
 * The pictures of the diagrams, as the editor makes them (ADR 0104, item 268). The page draws the
 * SVG and the PNG, and the extension host stores them in `assets/diagrams` under the hash of the
 * source and the look, and removes the older ones. A diagram is drawn when its source is put in the
 * document, and when the checks say that its stored picture is missing or out of date, as when a
 * document opens or the stylesheet changes its look.
 *
 * The same source with the same look is drawn once: a source that Mermaid cannot draw is not tried
 * again on every check, and keeps its older picture until it is changed.
 */

export interface DiagramPicturesHost {
  readonly drawer: DiagramDrawer;
  /** The configuration Mermaid draws with, from the stylesheet; undefined without one. */
  config(): Readonly<Record<string, unknown>> | undefined;
  send(message: WebviewMessage): void;
  /** A diagram was drawn: the page can show it before the host has stored it. */
  drawn(id: string, drawn: DrawnDiagram): void;
  /** A diagram could not be drawn, and why. */
  failed(id: string, message: string): void;
}

export interface DiagramPictures {
  /** Draws a diagram and has its pictures stored, unless this source and look were drawn before. */
  store(id: string, source: string): void;
}

export function createDiagramPictures(host: DiagramPicturesHost): DiagramPictures {
  const tried = new Set<string>();

  async function draw(id: string, source: string, config: Readonly<Record<string, unknown>>) {
    const drawn = await host.drawer.draw(id, source, config);
    if ('error' in drawn) {
      host.failed(id, drawn.error);
      return;
    }
    const png = await host.drawer.png(drawn);
    host.drawn(id, drawn);
    host.send({
      type: 'diagram-drawn',
      id,
      source,
      config: JSON.stringify(config),
      svg: drawn.svg,
      png: base64Of(png),
    });
  }

  return {
    store(id, source) {
      const config = host.config();
      if (config === undefined) return;
      const key = JSON.stringify([id, config, source]);
      if (tried.has(key)) return;
      tried.add(key);
      draw(id, source, config).catch((error: unknown) => {
        host.failed(id, error instanceof Error ? error.message : String(error));
      });
    },
  };
}
