/**
 * The release each kind of hint came in (ADR 0152), so that after an update a document can say
 * once which of its hints are new: a document written before a release never gets the hints it
 * adds, as they come only on blocks that are typed or edited (ADR 0132).
 */
import type { HintKind } from './hints.js';

/** The release of Stanza that each kind of hint came in. */
export const HINT_SINCE: Readonly<Record<HintKind, string>> = {
  'bold-line-heading': '0.6.0',
  'create-records': '0.6.0',
  'add-field': '0.6.0',
  'typed-reference': '0.6.0',
  'typed-title': '0.7.0',
  'typed-properties': '0.7.0',
  'no-title-matter': '0.7.0',
  'table-data': '0.7.0',
  'typed-heading-number': '0.8.0',
  'typed-list': '0.8.0',
  'typed-caption': '0.8.0',
  'larger-line-heading': '0.8.0',
  'lead-in': '0.8.0',
};

/** The numbers of a version, `0.7.0` as 0, 7 and 0; what follows a `-` is left out. */
const numbers = (version: string): number[] =>
  (version.split('-')[0] ?? '').split('.').map((part) => Number.parseInt(part, 10) || 0);

/** Whether one version comes after another. */
export function isLaterVersion(version: string, than: string): boolean {
  const [a, b] = [numbers(version), numbers(than)];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) return difference > 0;
  }
  return false;
}

/**
 * The kinds of hint that came after the version that last opened a project, up to the version that
 * opens it now: those a document says are new, once.
 */
export function newHintKinds(lastOpened: string, now: string): readonly HintKind[] {
  return (Object.keys(HINT_SINCE) as HintKind[]).filter(
    (kind) =>
      isLaterVersion(HINT_SINCE[kind], lastOpened) && !isLaterVersion(HINT_SINCE[kind], now),
  );
}
