/**
 * The messages between the extension host and the document editor's webview (ADR 0025), by topic
 * in `protocol/` (B-370): the two directions with their parsers, and the views they carry. Both
 * directions are plain data; what the webview sends is untrusted, so the host checks it with
 * `parseWebviewMessage`.
 */
export { isReason, type Reason } from './common-protocol.js';
export * from './protocol/host-messages.js';
export * from './protocol/webview-messages.js';
export * from './protocol/document.js';
export * from './protocol/images.js';
export * from './protocol/review.js';
export * from './protocol/records.js';
export * from './protocol/measure.js';
