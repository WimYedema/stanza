/** Writes the address of the review folder into the text of `keimeno.yaml` (ADR 0211). */
import { isMap, isScalar, parseDocument } from 'yaml';
import { findPair } from './edit-stylesheet.js';
import { isReviewFolderLink, parseProject, type ProjectParseOptions } from './project.js';

export type ReviewFolderEdit =
  { readonly ok: true; readonly text: string } | { readonly ok: false; readonly message: string };

const KEY = 'review-folder';

/**
 * The project file with this address as its `review-folder`: in place of the one that is there, else
 * on a line of its own at the end. Everything else stays as it is written.
 */
export function editReviewFolder(
  source: string,
  link: string,
  options: ProjectParseOptions = {},
): ReviewFolderEdit {
  const refused = (message: string): ReviewFolderEdit => ({ ok: false, message });
  if (!isReviewFolderLink(link)) return refused('The address must start with "https://".');
  // A wrong address is what this edit puts right, so it is no reason to refuse.
  const errors = parseProject(source, options).diagnostics.filter(
    (d) => d.severity === 'error' && d.path !== KEY,
  );
  if (errors.length > 0) {
    return refused(`Fix the errors in keimeno.yaml first. ${errors[0]?.message ?? ''}`.trim());
  }
  const root = parseDocument(source).contents;
  if (!isMap(root) || root.flow === true) {
    return refused('Write keimeno.yaml with each setting on a line of its own first.');
  }
  const value = `'${link.replaceAll("'", "''")}'`;
  const pair = findPair(root, KEY);
  let text: string;
  if (pair !== undefined) {
    const range = isScalar(pair.value) ? pair.value.range : undefined;
    const keyEnd = isScalar(pair.key) ? pair.key.range?.[1] : undefined;
    if (!range || keyEnd === undefined) {
      return refused(`Write ${KEY} in keimeno.yaml as one line of text first.`);
    }
    // An empty value is put right after the colon, before a comment that follows.
    const colon = source.indexOf(':', keyEnd) + 1;
    text =
      range[0] === range[1]
        ? `${source.slice(0, colon)} ${value}${source.slice(colon)}`
        : `${source.slice(0, range[0])}${value}${source.slice(range[1])}`;
  } else {
    const eol = source.includes('\r\n') ? '\r\n' : '\n';
    text = `${source}${source.endsWith('\n') ? '' : eol}${KEY}: ${value}${eol}`;
  }
  // The edit is made on the text, so what it gives is read again before it is used.
  if (parseProject(text, options).settings.reviewFolder !== link) {
    return refused(`${KEY} could not be written without changing other settings.`);
  }
  return { ok: true, text };
}
