import {
  hasFigureExtension,
  readImageInfo,
  resolveFigurePath,
  type ImageAsset,
} from '@stanza/core';
import type { ProjectStorage } from './storage.js';

/** Where an image picked for a figure goes when it is outside the project (ADR 0102). */
export const FIGURE_ASSETS_FOLDER = 'assets';

/** An image file picked for a figure. */
export interface PickedImage {
  /** Its path in the project, relative to the root, when it is in the project. */
  readonly projectPath?: string;
  /** Its file name, with the extension. */
  readonly name: string;
  readonly bytes: Uint8Array;
}

export type PlacedImage =
  | {
      readonly ok: true;
      /** The `src` of the figure: the path relative to the document, with URL escapes. */
      readonly src: string;
      /** The path in the project. */
      readonly path: string;
      /** True when the file was copied into the project. */
      readonly copied: boolean;
      readonly image: ImageAsset;
    }
  | { readonly ok: false; readonly message: string };

/** The `src` that leads from a document to a file, both relative to the project root. */
export function figureSrc(documentPath: string, path: string): string {
  const from = documentPath.split('/').slice(0, -1);
  const to = path.split('/');
  let common = 0;
  while (common < from.length && common < to.length - 1 && from[common] === to[common]) {
    common += 1;
  }
  return [...from.slice(common).map(() => '..'), ...to.slice(common)]
    .map((segment) => (segment === '..' ? segment : encodeURIComponent(segment)))
    .join('/');
}

/** A file name with only letters, digits, dots, hyphens and underscores, for a copy. */
function safeName(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+/, '');
  return cleaned === '' || cleaned.startsWith('.') ? `image${cleaned}` : cleaned;
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index]);

/**
 * Puts the image picked for a figure where the document can show it (ADR 0102): an image in the
 * project stays where it is, and one from outside is copied into `assets/`, under its own name or,
 * when another file has that name, the first free one with a number. A copy that is there already
 * with the same content is used again. It refuses a file that is not a PNG or JPEG.
 */
export async function placeFigureImage(
  storage: ProjectStorage,
  documentPath: string,
  picked: PickedImage,
): Promise<PlacedImage> {
  const info = readImageInfo(picked.bytes);
  if (info === undefined || !hasFigureExtension(picked.name)) {
    return { ok: false, message: `"${picked.name}" is not a PNG or JPEG file.` };
  }
  const image: ImageAsset = { ...info, bytes: picked.bytes };
  if (picked.projectPath !== undefined) {
    const path = picked.projectPath;
    return { ok: true, src: figureSrc(documentPath, path), path, copied: false, image };
  }
  const name = safeName(picked.name);
  const dot = name.lastIndexOf('.');
  const [base, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  for (let number = 1; number < 1000; number += 1) {
    const file = number === 1 ? name : `${base}-${String(number)}${extension}`;
    const path = `${FIGURE_ASSETS_FOLDER}/${file}`;
    let existing: Uint8Array | undefined;
    try {
      existing = await storage.readBytes(path);
    } catch {
      existing = undefined;
    }
    if (existing !== undefined && !sameBytes(existing, picked.bytes)) continue;
    if (existing === undefined) await storage.writeFile(path, picked.bytes);
    const src = figureSrc(documentPath, path);
    // The path is made here, so it always resolves; the check keeps the two in step.
    if (resolveFigurePath(documentPath, src) !== path) {
      return { ok: false, message: `The image could not be placed at "${path}".` };
    }
    return { ok: true, src, path, copied: existing === undefined, image };
  }
  return { ok: false, message: `There is no free name for "${name}" in ${FIGURE_ASSETS_FOLDER}/.` };
}
