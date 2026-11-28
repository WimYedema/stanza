import { resolveFigurePath, type Document, type ImageAsset } from '@stanza/core';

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
 * The images of the figures of a document as data URLs, by the `src` of each figure (ADR 0102).
 * Images that would make the message larger than `budget` characters are left out, and their
 * figures show their alt text.
 */
export function figureImageUrls(
  document: Document | undefined,
  documentPath: string,
  images: ReadonlyMap<string, ImageAsset>,
  budget: number,
): Readonly<Record<string, string>> {
  const urls: Record<string, string> = {};
  let used = 0;
  for (const block of document?.blocks ?? []) {
    if (block.type !== 'figure' || urls[block.src] !== undefined) continue;
    const path = resolveFigurePath(documentPath, block.src);
    const image = path === undefined ? undefined : images.get(path);
    if (image === undefined) continue;
    const url = `data:image/${image.format};base64,${Buffer.from(image.bytes).toString('base64')}`;
    if (used + url.length > budget) continue;
    used += url.length;
    urls[block.src] = url;
  }
  return urls;
}
