import { diagramImageKey } from '@stanza/core';
import { PAGE_SELECTION_COLOUR } from '@stanza/css';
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
 *
 * Under a diagram whose source is being edited, the page of the editor puts its panel (item 268):
 * the figure shows it below the drawing, and the editor leaves the events inside it alone.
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
  outline: 2px solid ${PAGE_SELECTION_COLOUR};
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

/** The panel that is shown under the drawing of one diagram, by the ID of the diagram. */
export interface DiagramPanel {
  readonly id: string;
  readonly element: HTMLElement;
}

/**
 * Puts the picture first and the panel, when there is one, after it, and removes anything else. It
 * moves nothing that is in place, so that a panel with the focus keeps it as the drawing changes.
 */
function place(root: HTMLElement, picture: HTMLElement, panel: HTMLElement | undefined): void {
  if (root.firstChild !== picture) root.insertBefore(picture, root.firstChild);
  for (const child of [...root.childNodes]) {
    if (child !== picture && child !== panel) child.remove();
  }
  if (panel !== undefined && panel.parentNode !== root) root.append(panel);
}

function draw(
  root: HTMLElement,
  node: EditorNode,
  images: ReadonlyMap<string, string>,
  panel: DiagramPanel | undefined,
): void {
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
  const below = diagram && panel !== undefined && panel.id === id ? panel.element : undefined;
  const existing = root.firstElementChild;
  if (url === undefined) {
    const missing =
      existing?.classList.contains(FIGURE_MISSING_CLASS) === true
        ? (existing as HTMLElement)
        : owner.createElement('span');
    missing.className = FIGURE_MISSING_CLASS;
    const what = diagram ? 'Diagram not drawn yet' : `Image "${src}" not shown`;
    missing.textContent = `${what}${alt === '' ? '' : `: ${alt}`}`;
    place(root, missing, below);
    return;
  }
  const image =
    existing?.tagName === 'IMG' ? (existing as HTMLImageElement) : owner.createElement('img');
  image.className = FIGURE_IMAGE_CLASS;
  image.alt = alt;
  image.draggable = false;
  if (image.getAttribute('src') !== url) image.setAttribute('src', url);
  place(root, image, below);
}

export interface FigureViewOptions {
  /** The images by the `src` of a figure, as data URLs, read whenever a figure is drawn. */
  readonly images: () => ReadonlyMap<string, string>;
  /** The panel under the diagram whose source is being edited, if any (item 268). */
  readonly panel: () => DiagramPanel | undefined;
}

export const FigureView = Extension.create<FigureViewOptions>({
  name: 'figureView',
  addOptions: () => ({ images: () => new Map<string, string>(), panel: () => undefined }),
  addProseMirrorPlugins() {
    const { images, panel } = this.options;
    const drawn = new Map<NodeView, { root: HTMLElement; node: () => EditorNode }>();
    let drawnWith: ReadonlyMap<string, string> | undefined;
    let drawnPanel: DiagramPanel | undefined;
    return [
      new Plugin({
        key: new PluginKey('stanza-figure-view'),
        props: {
          nodeViews: {
            figure: (initial, view) => {
              // A block like a paragraph, so that the class of the `figure` style applies to it.
              const root = view.dom.ownerDocument.createElement('div');
              let current = initial;
              draw(root, current, images(), panel());
              const nodeView: NodeView = {
                dom: root,
                update: (next) => {
                  if (next.type !== current.type) return false;
                  current = next;
                  draw(root, current, images(), panel());
                  return true;
                },
                // What is typed and clicked in the panel is the panel's, not the editor's.
                stopEvent: (event) => {
                  const shown = panel()?.element;
                  return (
                    shown !== undefined &&
                    event.target instanceof Node &&
                    shown.contains(event.target)
                  );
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
        // New images, or a panel opened or closed, come with a transaction of their own, after
        // which every figure is redrawn.
        view: () => ({
          update: () => {
            const current = images();
            const shown = panel();
            if (current === drawnWith && shown === drawnPanel) return;
            drawnWith = current;
            drawnPanel = shown;
            for (const { root, node } of drawn.values()) draw(root, node(), current, shown);
          },
        }),
      }),
    ];
  },
});
