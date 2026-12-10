/**
 * The diagrams of the document webview (ADR 0104, item 268): Mermaid, loaded the first time a
 * diagram is drawn; the pictures sent to the host to store; the source edited under its drawing;
 * and the diagrams the checks call stale, drawn again.
 */
import { isDiagram, mermaidConfig, resolveDiagramTheme, type Diagnostic } from '@stanza/core';
import type { CommandResult, EditorCommand, StanzaEditor } from '@stanza/editor';
import type { WebviewMessage } from '../../shared/protocol.js';
import { createDiagramDrawer, svgDataUrl } from './diagram-drawer.js';
import { createDiagramPictures } from './diagram-pictures.js';
import { createDiagramSource, type DiagramSource } from './diagram-source.js';

/** What the diagrams need of the webview. */
export interface DiagramsHost {
  editor(): StanzaEditor | undefined;
  /** Where Mermaid is loaded from, and the nonce its styles carry. */
  readonly mermaidUri: string;
  readonly nonce: string | undefined;
  send(message: WebviewMessage): void;
  say(text: string): void;
  answered(command: EditorCommand, result: CommandResult): void;
  /** Shows the drawing of a diagram over its stored picture, or takes it away. */
  preview(id: string, url: string | undefined): void;
}

export interface Diagrams {
  /** The field under a diagram where its source is edited. */
  readonly source: DiagramSource;
  /** Opens the source of the selected diagram under its drawing. */
  edit(): void;
  /**
   * Draws the diagrams whose stored pictures the checks say are missing or out of date, from their
   * source in the editor: when a document opens, and when the look of diagrams changed.
   */
  drawStale(diagnostics: readonly Diagnostic[]): void;
}

/** The checks that say a diagram needs drawing. */
const STALE_DIAGRAM = new Set([
  'diagram-missing',
  'diagram-out-of-date',
  'diagram-picture-invalid',
]);

export function createDiagrams(host: DiagramsHost): Diagrams {
  const drawer = createDiagramDrawer(host.mermaidUri, host.nonce);
  /** The configuration Mermaid draws with: the look of the stylesheet. */
  const config = (): Readonly<Record<string, unknown>> | undefined => {
    const editor = host.editor();
    return editor === undefined
      ? undefined
      : mermaidConfig(resolveDiagramTheme(editor.getStylesheet()));
  };
  const pictures = createDiagramPictures({
    drawer,
    config,
    send: (message) => {
      host.send(message);
    },
    drawn: (id, drawn) => {
      host.preview(id, svgDataUrl(drawn));
    },
    failed: (id, message) => {
      host.say(`The diagram ${id} could not be drawn: ${message.split('\n')[0] ?? ''}`);
    },
  });
  const source = createDiagramSource({
    editor: () => host.editor(),
    draw: (id, text) => {
      const drawing = config();
      return drawing === undefined ? Promise.resolve(undefined) : drawer.draw(id, text, drawing);
    },
    preview: (id, drawn) => {
      host.preview(id, drawn === undefined ? undefined : svgDataUrl(drawn));
    },
    store: (id, text) => {
      pictures.store(id, text);
    },
    answered: (command, result) => {
      host.answered(command, result);
    },
  });
  return {
    source,
    edit() {
      const figure = host.editor()?.getContext().figure;
      if (figure?.mermaid === undefined || figure.id === undefined) return;
      source.open(figure.id, figure.mermaid);
    },
    drawStale(diagnostics) {
      const editor = host.editor();
      const stale = new Set(
        diagnostics.filter((d) => STALE_DIAGRAM.has(d.code)).map((d) => d.nodeId),
      );
      if (editor === undefined || stale.size === 0) return;
      for (const block of editor.getDocument().document?.blocks ?? []) {
        if (block.type !== 'figure' || !isDiagram(block) || block.id === undefined) continue;
        // A source that is open is drawn when it is put in the document.
        if (stale.has(block.id) && block.id !== source.editing()) {
          pictures.store(block.id, block.mermaid);
        }
      }
    },
  };
}
