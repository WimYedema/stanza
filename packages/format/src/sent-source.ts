import { documentWithoutComments, hasComments } from '@stanza/core';
import { parseDocument } from './parse.js';
import { serializeDocument } from './serialize.js';

/** What a comment that is no annotation starts with, to leave most documents unread. */
const OTHER_COMMENT = /<!--(?!\s*keimeno:)/;

/**
 * The text of a document as it may leave the project: without its author comments (ADR 0192). A DOCX
 * holds the source it was built from (ADR 0084), and anyone can read that. The text of a document
 * without author comments is unchanged, so adding one is no change of what was sent.
 */
export function sentSource(text: string): string {
  if (!OTHER_COMMENT.test(text)) return text;
  const { document } = parseDocument(text);
  return hasComments(document) ? serializeDocument(documentWithoutComments(document)) : text;
}
