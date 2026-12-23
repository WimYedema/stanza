/**
 * What the messages of more than one editor carry (ADR 0174), so that a webview does not import the
 * protocol of another: why a file is refused, and the pictures a webview left out.
 */
import { isRecord } from './protocol/checks.js';

export { droppedImagesText, type DroppedImage } from './protocol/images.js';

/** Why the editor will not take a file, with the line (starting at 1) when there is one. */
export interface Reason {
  readonly message: string;
  readonly line?: number;
}

export function isReason(value: unknown): value is Reason {
  return (
    isRecord(value) &&
    typeof value['message'] === 'string' &&
    (value['line'] === undefined || typeof value['line'] === 'number')
  );
}
