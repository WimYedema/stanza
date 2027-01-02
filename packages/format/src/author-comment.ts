import { commentText } from '@stanza/core';
import { isLegacyAnnotation } from './legacy.js';

/**
 * An author comment in the file (ADR 0192): an ordinary HTML comment on lines of its own, read and
 * written here.
 */

const COMMENT = /^<!--([\s\S]*?)-->$/;

/** The text of an HTML block that is one comment, and undefined for other HTML or for
 * an annotation of a file from before the format was named Keimeno. */
export function parseComment(html: string): string | undefined {
  const text = COMMENT.exec(html.trim())?.[1];
  if (text === undefined || isLegacyAnnotation(text.trim())) return undefined;
  const [first = '', ...rest] = text.split('\n');
  // Text that starts under the opening has no indentation of its own.
  if (first.trim() !== '' || rest.length === 0) return commentText(text);
  const indents = rest.filter((line) => line.trim() !== '').map((line) => line.search(/\S/));
  const indent = Math.min(...indents, Number.MAX_SAFE_INTEGER);
  return commentText(rest.map((line) => line.slice(indent)).join('\n'));
}

/** The lines of a comment: one for a text of one line, else the text between two lines. */
export function formatComment(text: string): readonly string[] {
  if (text === '') return ['<!-- -->'];
  const lines = text.split('\n');
  return lines.length === 1 ? [`<!-- ${text} -->`] : ['<!--', ...lines, '-->'];
}
