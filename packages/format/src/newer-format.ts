/**
 * Files of a newer Stanza (ADR 0209): the diagnostic for a file whose format number is higher than
 * this version reads. Such a file is not read further and not written.
 */
import type { Diagnostic } from '@stanza/core';

export const NEWER_FORMAT_CODE = 'newer-format';

/** What is said about a file of format `version` by a Stanza that reads up to format `newest`. */
export const newerFormatMessage = (version: number, newest: number): string =>
  `This file was made with a newer version of Stanza: it is in format ${String(version)}, and this version reads up to format ${String(newest)}. Update Stanza to open it. Until then it is not changed.`;

/** Why a YAML file is not written, from the `keimeno-format` in it; undefined when it may be. */
export const notWrittenAsNewer = (version: unknown, newest: number): string | undefined =>
  typeof version === 'number' && version > newest ? newerFormatMessage(version, newest) : undefined;

/** The problem that a file is of a newer format, among what was found. */
export const newerFormatIn = <T extends Pick<Diagnostic, 'code'>>(
  diagnostics: readonly T[],
): T | undefined => diagnostics.find((diagnostic) => diagnostic.code === NEWER_FORMAT_CODE);
