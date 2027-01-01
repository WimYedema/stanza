import type { Diagnostic } from '@stanza/core';

/** A diagnostic and the file it is about, relative to the project root. */
export interface ProjectDiagnostic extends Diagnostic {
  readonly file: string;
}

export const hasErrors = (diagnostics: readonly Diagnostic[]): boolean =>
  diagnostics.some((diagnostic) => diagnostic.severity === 'error');

export function inFile(
  file: string,
  diagnostics: readonly Diagnostic[],
): readonly ProjectDiagnostic[] {
  return diagnostics.map((diagnostic) => ({ ...diagnostic, file }));
}

/**
 * What the exporter found in a document as it is drawn, without its missing IDs: loading reports
 * those of the file, and a table that the build draws, as of a record, has no ID to add (B-475).
 */
export const ofDrawn = (diagnostics: readonly Diagnostic[]): readonly Diagnostic[] =>
  diagnostics.filter((diagnostic) => diagnostic.code !== 'missing-id');

/** Drops diagnostics that repeat an earlier one: the same problem found by two checks. */
export function withoutRepeats(
  diagnostics: readonly ProjectDiagnostic[],
): readonly ProjectDiagnostic[] {
  const seen = new Set<string>();
  return diagnostics.filter((d) => {
    const key = [d.file, d.severity, d.code, d.path ?? '', d.line ?? '', d.message].join('\u0000');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
