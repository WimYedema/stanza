import { commentText } from '@stanza/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { captionOwners } from './captions.js';
import { readComments } from './schema.js';

/**
 * Author comments in the editor (ADR 0192): what each one is about and its text, and the edits that
 * add, change or remove one. They are attributes of the blocks at the top level and of the document,
 * never text of the page.
 */

/** What an author comment is about: the document, a block by its index, or what comes at the end. */
export type CommentSubject = 'document' | 'end' | number;

/** Where an author comment is: what it is about, and its place among the others about that. */
export interface CommentPlace {
  readonly about: CommentSubject;
  readonly index: number;
}

export interface AuthorComment extends CommentPlace {
  readonly text: string;
}

/** An author comment with the height of its subject on the screen, in the coordinates of the window. */
export interface AuthorCommentBox extends AuthorComment {
  readonly top: number;
}

const own = (node: EditorNode, name = 'comments'): readonly string[] =>
  readComments(node.attrs[name]) ?? [];

/**
 * The comments of a block at the top level. One on a block inside it, as after a paragraph with a
 * comment became an item of a list, belongs to the whole, as in the normal form of the document.
 */
function commentsOf(block: EditorNode): readonly string[] {
  const found = [...own(block)];
  if (!block.isTextblock) {
    block.descendants((node) => {
      found.push(...own(node));
      return !node.isTextblock;
    });
  }
  return found;
}

const listed = (about: CommentSubject, texts: readonly string[]): AuthorComment[] =>
  texts.map((text, index) => ({ about, index, text }));

/** The author comments of the document, in the order of the file. */
export function authorComments(doc: EditorNode): readonly AuthorComment[] {
  const found = listed('document', own(doc));
  doc.forEach((block, _pos, index) => {
    found.push(...listed(index, commentsOf(block)));
  });
  return [...found, ...listed('end', own(doc, 'endComments'))];
}

/** The comments about one subject; undefined when the document has no such block. */
function commentsAbout(doc: EditorNode, about: CommentSubject): readonly string[] | undefined {
  if (about === 'document') return own(doc);
  if (about === 'end') return own(doc, 'endComments');
  const block = doc.maybeChild(about);
  return block === null ? undefined : commentsOf(block);
}

/** Where the block at the top level with this index starts. */
function startOf(doc: EditorNode, index: number): number {
  let pos = 0;
  for (let child = 0; child < index; child += 1) pos += doc.child(child).nodeSize;
  return pos;
}

/** Gives a subject these comments in place of the ones it has. */
function setComments(
  state: EditorState,
  about: CommentSubject,
  texts: readonly string[],
): Transaction {
  const value = texts.length === 0 ? null : texts;
  if (about === 'document') return state.tr.setDocAttribute('comments', value);
  if (about === 'end') return state.tr.setDocAttribute('endComments', value);
  const tr = state.tr;
  const pos = startOf(state.doc, about);
  state.doc.child(about).descendants((node, offset) => {
    if (own(node).length > 0) tr.setNodeAttribute(pos + 1 + offset, 'comments', null);
  });
  return tr.setNodeAttribute(pos, 'comments', value);
}

/**
 * Writes the text of an author comment: a new one at the place after the last, and none for an
 * empty text, which removes it. Undefined when nothing changes or the place is not there.
 */
export function writeComment(
  state: EditorState,
  { about, index }: CommentPlace,
  text: string,
): Transaction | undefined {
  const before = commentsAbout(state.doc, about);
  if (before === undefined || index > before.length) return undefined;
  const written = commentText(text);
  if (written === (before[index] ?? '')) return undefined;
  const after = [...before];
  after.splice(index, 1, ...(written === '' ? [] : [written]));
  return setComments(state, about, after);
}

/**
 * Where a new author comment goes: after the others of the block at the selection. A caption is
 * part of its figure or table.
 */
export function newCommentPlace(state: EditorState): CommentPlace | undefined {
  const { doc, selection } = state;
  if (doc.childCount === 0) return undefined;
  const at = Math.min(selection.$from.index(0), doc.childCount - 1);
  const block = captionOwners(doc).get(at)?.owner ?? at;
  // One above the first block is about the document, so it is written there at once.
  if (block === 0) return { about: 'document', index: own(doc).length };
  return { about: block, index: commentsOf(doc.child(block)).length };
}

/**
 * Where a comment is now, after the document was replaced, as by a change from outside: the one
 * with the same text nearest to where it was. Undefined when it is gone.
 */
export function findComment(
  doc: EditorNode,
  place: CommentPlace,
  text: string,
): CommentPlace | undefined {
  const order = ({ about }: CommentPlace): number =>
    about === 'document' ? -1 : about === 'end' ? doc.childCount : about;
  const same = authorComments(doc).filter((comment) => comment.text === text);
  const distance = (comment: CommentPlace): number =>
    Math.abs(order(comment) - order(place)) + Math.abs(comment.index - place.index) / 1000;
  const [nearest] = same.sort((a, b) => distance(a) - distance(b));
  return nearest === undefined ? undefined : { about: nearest.about, index: nearest.index };
}
