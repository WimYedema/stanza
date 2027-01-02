/**
 * Writes one of the settings for review into the text of `keimeno.yaml`: the address of the review
 * folder (ADR 0211) and the protection of the Word files (ADRs 0085, 0210).
 */
import type { ProjectSettings, ReviewProtection } from '@stanza/core';
import { isMap, isScalar, parseDocument } from 'yaml';
import { findPair } from './edit-stylesheet.js';
import { isReviewFolderLink, parseProject, type ProjectParseOptions } from './project.js';

export type SettingEdit =
  { readonly ok: true; readonly text: string } | { readonly ok: false; readonly message: string };

const refused = (message: string): SettingEdit => ({ ok: false, message });

/** The project file with this address as its `review-folder`. */
export function editReviewFolder(
  source: string,
  link: string,
  options: ProjectParseOptions = {},
): SettingEdit {
  if (!isReviewFolderLink(link)) return refused('The address must start with "https://".');
  const value = `'${link.replaceAll("'", "''")}'`;
  return editLine(source, 'review-folder', value, options, (s) => s.reviewFolder === link);
}

/** The project file with this protection as its `review-protection`. */
export function editReviewProtection(
  source: string,
  protection: ReviewProtection,
  options: ProjectParseOptions = {},
): SettingEdit {
  const isSet = (s: ProjectSettings): boolean => s.reviewProtection === protection;
  return editLine(source, 'review-protection', protection, options, isSet);
}

/**
 * Puts the value of a setting in place of the one that is there, else on a line of its own at the
 * end. Everything else stays as it is written. `isSet` says whether the result has the value.
 */
function editLine(
  source: string,
  key: string,
  value: string,
  options: ProjectParseOptions,
  isSet: (settings: ProjectSettings) => boolean,
): SettingEdit {
  // A wrong value is what this edit puts right, so it is no reason to refuse.
  const errors = parseProject(source, options).diagnostics.filter(
    (d) => d.severity === 'error' && d.path !== key,
  );
  if (errors.length > 0) {
    return refused(`Fix the errors in keimeno.yaml first. ${errors[0]?.message ?? ''}`.trim());
  }
  const root = parseDocument(source).contents;
  if (!isMap(root) || root.flow === true) {
    return refused('Write keimeno.yaml with each setting on a line of its own first.');
  }
  const pair = findPair(root, key);
  let text: string;
  if (pair !== undefined) {
    const range = isScalar(pair.value) ? pair.value.range : undefined;
    const keyEnd = isScalar(pair.key) ? pair.key.range?.[1] : undefined;
    if (!range || keyEnd === undefined) {
      return refused(`Write ${key} in keimeno.yaml as one line of text first.`);
    }
    // An empty value is put right after the colon, before a comment that follows.
    const colon = source.indexOf(':', keyEnd) + 1;
    text =
      range[0] === range[1]
        ? `${source.slice(0, colon)} ${value}${source.slice(colon)}`
        : `${source.slice(0, range[0])}${value}${source.slice(range[1])}`;
  } else {
    const eol = source.includes('\r\n') ? '\r\n' : '\n';
    text = `${source}${source.endsWith('\n') ? '' : eol}${key}: ${value}${eol}`;
  }
  // The edit is made on the text, so what it gives is read again before it is used.
  if (!isSet(parseProject(text, options).settings)) {
    return refused(`${key} could not be written without changing other settings.`);
  }
  return { ok: true, text };
}
