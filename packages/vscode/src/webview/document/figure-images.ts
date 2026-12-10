/**
 * The images of the figures of the document as the editor shows them (ADR 0102): those the host
 * stored, and over them the drawings of diagrams that it has not stored yet (item 268).
 */

export class FigureImages {
  /** The images by `src`, as the host sent them last. */
  private stored: ReadonlyMap<string, string> = new Map();
  /** Drawings by `diagramImageKey`: the preview of a source being edited, and a picture just drawn. */
  private readonly previews = new Map<string, string>();

  /** `show` gives the images to the editor, whenever they change. */
  constructor(private readonly show: (images: ReadonlyMap<string, string>) => void) {}

  /** The images as the editor shows them: the stored ones, and the previews over them. */
  shown(): ReadonlyMap<string, string> {
    return this.previews.size === 0 ? this.stored : new Map([...this.stored, ...this.previews]);
  }

  /**
   * Takes the images the host stored. It has stored what was drawn, so only the preview of the
   * source that is open stays, by its key.
   */
  setStored(images: ReadonlyMap<string, string>, open: string | undefined): void {
    this.stored = images;
    for (const key of [...this.previews.keys()]) {
      if (key !== open) this.previews.delete(key);
    }
    this.show(this.shown());
  }

  /** Shows a picked image at once; the host sends it again once the project is checked. */
  add(src: string, url: string): void {
    this.stored = new Map([...this.stored, [src, url]]);
    this.show(this.shown());
  }

  /** Shows a drawing of a diagram by its key, or takes it away. */
  setPreview(key: string, url: string | undefined): void {
    if (url === undefined) this.previews.delete(key);
    else this.previews.set(key, url);
    this.show(this.shown());
  }

  /** Forgets the drawings, as when the document is opened again or refused. */
  clearPreviews(): void {
    this.previews.clear();
  }
}
