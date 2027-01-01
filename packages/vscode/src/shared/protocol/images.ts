/**
 * Images in the messages of the document editor: data URLs of figures, covers and diagrams, and
 * those left out (ADR 0102, ADR 0104).
 */
import { isRecord } from './checks.js';
import { MAX_TEXT_LENGTH } from './document.js';

/** A PNG or JPEG as a data URL, which the policy of the webview allows as an image. */
const IMAGE_DATA_URL = /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]*={0,2}$/;

/** An SVG as a data URL: the stored picture of a diagram (ADR 0104). */
const SVG_DATA_URL = /^data:image\/svg\+xml;base64,[A-Za-z0-9+/]*={0,2}$/;

/**
 * The key of a diagram's picture among the figure images, `diagramImageKey` of core, which this
 * file may not import.
 */
const DIAGRAM_KEY = /^mermaid:[0-9a-hjkmnp-tv-z]{10}$/;

/** An image left out of a message, by the host or by the webview's check, and why. */
export interface DroppedImage {
  readonly key: string;
  readonly reason: string;
}

/** What a webview says of the images left out, for a notice and its console; each reason once. */
export function droppedImagesText(dropped: readonly DroppedImage[]): string {
  const byReason = new Map<string, string[]>();
  for (const { key, reason } of dropped) {
    const name = key.length > 80 ? `${key.slice(0, 80)}…` : key;
    byReason.set(reason, [...(byReason.get(reason) ?? []), name]);
  }
  const what = dropped.length === 1 ? 'A picture was' : `${String(dropped.length)} pictures were`;
  const list = [...byReason].map(([reason, names]) => `${names.join(', ')} (${reason})`);
  return `${what} not shown: ${list.join('; ')}.`;
}

/** The images that the host left out of a message, as it names them; undefined when it is no list. */
export function parseDropped(value: unknown): readonly DroppedImage[] | undefined {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return undefined;
  const dropped: DroppedImage[] = [];
  for (const each of value as readonly unknown[]) {
    if (!isRecord(each)) return undefined;
    const { key, reason } = each;
    if (typeof key !== 'string' || typeof reason !== 'string') return undefined;
    dropped.push({ key, reason });
  }
  return dropped;
}

/** The images of a message that the webview takes, and those it left out. */
export interface ParsedImages {
  readonly images: Readonly<Record<string, string>>;
  readonly dropped: readonly DroppedImage[];
}

/**
 * The images of a message by path, each a data URL of a PNG or JPEG; with `diagrams`, the picture
 * of a diagram, by its key, is an SVG (ADR 0104). Each image is checked on its own: one that fails
 * is left out and named in `dropped`, and the others are kept, so that one bad picture does not
 * hide them all. Undefined when the value is not a set of images at all.
 */
export function parseImages(value: unknown, diagrams = false): ParsedImages | undefined {
  if (!isRecord(value)) return undefined;
  const images: Record<string, string> = {};
  const dropped: DroppedImage[] = [];
  let length = 0;
  for (const [key, url] of Object.entries(value)) {
    const svg = diagrams && DIAGRAM_KEY.test(key);
    if (typeof url !== 'string' || !(svg ? SVG_DATA_URL : IMAGE_DATA_URL).test(url)) {
      dropped.push({ key, reason: `it is not a data URL of ${svg ? 'an SVG' : 'a PNG or JPEG'}` });
    } else if (length + url.length > MAX_TEXT_LENGTH) {
      dropped.push({ key, reason: 'the images together are too large' });
    } else {
      length += url.length;
      images[key] = url;
    }
  }
  return { images, dropped };
}
