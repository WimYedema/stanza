import { diagramImageKey } from '@stanza/core';
import { Extension } from '@tiptap/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { NodeView } from '@tiptap/pm/view';
import { FIGURE_CLASS } from './schema.js';

/**
 * How a figure looks in the editor (ADR 0102): its image at the share of the text width that its
 * size asks for, centred or placed as the `figure` style says. The host gives the images as data
 * URLs by the `src` of the figure, since the page of the editor cannot read the project. A figure
 * whose image it did not give shows its alt text in a box instead.
 */

export const FIGURE_IMAGE_CLASS = 'stanza-figure-image';
export const FIGURE_HALF_CLASS = 'stanza-figure-half';
export const FIGURE_MISSING_CLASS = 'stanza-figure-missing';
export const FIGURE_DIAGRAM_CLASS = 'stanza-figure-diagram';

export const FIGURE_CSS = (scope: string): string => `.${scope} .${FIGURE_CLASS} {
  margin-left: 0;
  margin-right: 0;
  line-height: 0;
}

.${scope} .${FIGURE_CLASS} .${FIGURE_IMAGE_CLASS} {
  display: inline-block;
  width: 100%;
  height: auto;
}

.${scope} .${FIGURE_CLASS}.${FIGURE_HALF_CLASS} .${FIGURE_IMAGE_CLASS} {
  width: 50%;
}

/* A diagram keeps its own size, never enlarged, at most the width its size asks for (ADR 0104). */
.${scope} .${FIGURE_CLASS}.${FIGURE_DIAGRAM_CLASS} .${FIGURE_IMAGE_CLASS} {
  width: auto;
  max-width: 100%;
}

.${scope} .${FIGURE_CLASS}.${FIGURE_DIAGRAM_CLASS}.${FIGURE_HALF_CLASS} .${FIGURE_IMAGE_CLASS} {
  width: auto;
  max-width: 50%;
}

.${scope} .${FIGURE_CLASS}.ProseMirror-selectednode .${FIGURE_IMAGE_CLASS} {
  outline: 2px solid #4a90d9;
}

.${scope} .${FIGURE_CLASS} .${FIGURE_MISSING_CLASS} {
  display: inline-block;
  width: 100%;
  box-sizing: border-box;
  padding: 16pt 8pt;
  border: 1px dashed #999999;
  color: #555555;
  font: 10pt sans-serif;
  line-height: 1.4;
}

.${scope} .${FIGURE_CLASS}.${FIGURE_HALF_CLASS} .${FIGURE_MISSING_CLASS} {
  width: 50%;
}
`;

function draw(root: HTMLElement, node: EditorNode, images: ReadonlyMap<string, string>): void {
  const owner = root.ownerDocument;
  const src = String(node.attrs['src']);
  const diagram = typeof node.attrs['mermaid'] === 'string';
  const alt = node.attrs['decorative'] === true ? '' : String(node.attrs['alt']);
  root.classList.add(FIGURE_CLASS);
  root.classList.toggle(FIGURE_HALF_CLASS, node.attrs['size'] === 'half');
  root.classList.toggle(FIGURE_DIAGRAM_CLASS, diagram);
  const id: unknown = node.attrs['id'];
  const url = diagram
    ? typeof id === 'string'
      ? images.get(diagramImageKey(id))
      : undefined
    : images.get(src);
  if (url === undefined) {
    const missing = owner.createElement('span');
    missing.className = FIGURE_MISSING_CLASS;
    const what = diagram ? 'Diagram not drawn yet' : `Image "${src}" not shown`;
    missing.textContent = `${what}${alt === '' ? '' : `: ${alt}`}`;
    root.replaceChildren(missing);
    return;
  }
  const existing = root.firstElementChild;
  const image =
    existing?.tagName === 'IMG' ? (existing as HTMLImageElement) : owner.createElement('img');
  image.className = FIGURE_IMAGE_CLASS;
  image.alt = alt;
  image.draggable = false;
  if (image.getAttribute('src') !== url) image.setAttribute('src', url);
  if (image !== existing) root.replaceChildren(image);
}

export interface FigureViewOptions {
  /** The images by the `src` of a figure, as data URLs, read whenever a figure is drawn. */
  readonly images: () => ReadonlyMap<string, string>;
}

export const FigureView = Extension.create<FigureViewOptions>({
  name: 'figureView',
  addOptions: () => ({ images: () => new Map<string, string>() }),
  addProseMirrorPlugins() {
    const { images } = this.options;
    const drawn = new Map<NodeView, { root: HTMLElement; node: () => EditorNode }>();
    let drawnWith: ReadonlyMap<string, string> | undefined;
    return [
      new Plugin({
        key: new PluginKey('stanza-figure-view'),
        props: {
          nodeViews: {
            figure: (initial, view) => {
              // A block like a paragraph, so that the class of the `figure` style applies to it.
              const root = view.dom.ownerDocument.createElement('div');
              let current = initial;
              draw(root, current, images());
              const nodeView: NodeView = {
                dom: root,
                update: (next) => {
                  if (next.type !== current.type) return false;
                  current = next;
                  draw(root, current, images());
                  return true;
                },
                ignoreMutation: () => true,
                destroy: () => {
                  drawn.delete(nodeView);
                },
              };
              drawn.set(nodeView, { root, node: () => current });
              return nodeView;
            },
          },
        },
        // New images come with a transaction of their own, after which every figure is redrawn.
        view: () => ({
          update: () => {
            const current = images();
            if (current === drawnWith) return;
            drawnWith = current;
            for (const { root, node } of drawn.values()) draw(root, node(), current);
          },
        }),
      }),
    ];
  },
});
