import {
  diagramImageKey,
  isDiagram,
  resolveFigurePath,
  sizedSvg,
  type DiagramPicture,
  type Document,
  type ImageAsset,
  type NodeId,
} from '@stanza/core';
import type { DroppedImage } from '../shared/protocol.js';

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

/** Why an image of a document does not reach the editor, and that the build still has it. */
export const IMAGES_TOO_LARGE =
  'the images of this document are too large together for the editor; the DOCX has them all';

/** The images that fit in a message to the editor, and those left out of it. */
export interface FigureImageUrls {
  readonly urls: Readonly<Record<string, string>>;
  readonly dropped: readonly DroppedImage[];
}

/**
 * The images of the figures of a document as data URLs, by the `src` of each figure (ADR 0102),
 * and the stored pictures of its diagrams by `diagramImageKey` (ADR 0104). Images that would make
 * the message larger than `budget` characters are left out, and their figures show their alt text;
 * `dropped` names them, so that the editor can say so (B-250).
 */
export function figureImageUrls(
  document: Document | undefined,
  documentPath: string,
  images: ReadonlyMap<string, ImageAsset>,
  budget: number,
  diagrams: ReadonlyMap<NodeId, DiagramPicture> = new Map(),
): FigureImageUrls {
  const urls: Record<string, string> = {};
  const dropped = new Map<string, DroppedImage>();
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
    if (urls[key] !== undefined) continue;
    if (used + url.length > budget) {
      const name = isDiagram(block) ? `the diagram "${block.alt}"` : key;
      dropped.set(key, { key: name, reason: IMAGES_TOO_LARGE });
      continue;
    }
    used += url.length;
    urls[key] = url;
  }
  return { urls, dropped: [...dropped.values()] };
}
