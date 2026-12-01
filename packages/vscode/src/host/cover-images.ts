import {
  diagramImageKey,
  isDiagram,
  resolveFigurePath,
  type DiagramPicture,
  type Document,
  type ImageAsset,
  type NodeId,
} from '@stanza/core';

/**
 * The images of the covers and title blocks as data URLs, by path, for the sheet of the editor
 * (item 222). The webview reads no files: the project has read and checked them already.
 */
export function imageDataUrls(
  images: ReadonlyMap<string, ImageAsset>,
): Readonly<Record<string, string>> {
  const urls: Record<string, string> = {};
  for (const [path, image] of [...images].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const base64 = Buffer.from(image.bytes).toString('base64');
    urls[path] = `data:image/${image.format};base64,${base64}`;
  }
  return urls;
}

/**
 * The images of the figures of a document as data URLs, by the `src` of each figure (ADR 0102),
 * and the stored pictures of its diagrams by `diagramImageKey` (ADR 0104). Images that would make
 * the message larger than `budget` characters are left out, and their figures show their alt text.
 */
export function figureImageUrls(
  document: Document | undefined,
  documentPath: string,
  images: ReadonlyMap<string, ImageAsset>,
  budget: number,
  diagrams: ReadonlyMap<NodeId, DiagramPicture> = new Map(),
): Readonly<Record<string, string>> {
  const urls: Record<string, string> = {};
  let used = 0;
  for (const block of document?.blocks ?? []) {
    if (block.type !== 'figure') continue;
    let key: string;
    let url: string;
    if (isDiagram(block)) {
      const picture = block.id === undefined ? undefined : diagrams.get(block.id);
      if (block.id === undefined || picture === undefined) continue;
      key = diagramImageKey(block.id);
      const svg = sizedSvg(Buffer.from(picture.svg).toString('utf8'), picture);
      url = `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
    } else {
      const path = resolveFigurePath(documentPath, block.src);
      const image = path === undefined ? undefined : images.get(path);
      if (image === undefined) continue;
      key = block.src;
      url = `data:image/${image.format};base64,${Buffer.from(image.bytes).toString('base64')}`;
    }
    if (urls[key] !== undefined || used + url.length > budget) continue;
    used += url.length;
    urls[key] = url;
  }
  return urls;
}

/**
 * The SVG with its root sized in pixels, as the size of its picture: Mermaid writes
 * `width="100%"`, which in an image has no size of its own to keep.
 */
export function sizedSvg(
  svg: string,
  size: { readonly widthPx: number; readonly heightPx: number },
): string {
  return svg.replace(/<svg\b[^>]*>/i, (root) =>
    root
      .replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/gi, '')
      .replace(/\sstyle\s*=\s*("[^"]*"|'[^']*')/i, '')
      .replace(
        /^<svg\b/i,
        `<svg width="${String(size.widthPx)}" height="${String(size.heightPx)}"`,
      ),
  );
}
