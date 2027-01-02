import {
  applyDefaults,
  validateDocument,
  validateMetadata,
  type Diagnostic,
  type Document,
  type ProjectSettings,
  type Stylesheet,
  withStyledRecordHeadings,
} from '@stanza/core';
import { DOCUMENT_FORMAT_VERSION, RECORDS_FORMAT_VERSION } from './front-matter.js';
import { parseDocument, type ParseResult } from './parse.js';
import { documentFormatVersion } from './serialize.js';

/**
 * A document of an older format that holds what needs a newer one (ADR 0102). It is read in full,
 * so this is not a reading problem: formatting or saving the document writes the newer format.
 */
function formatVersionCheck(parsed: ParseResult): Diagnostic[] {
  const { formatVersion } = parsed;
  const needed = documentFormatVersion(parsed.document);
  if (formatVersion === undefined || formatVersion >= needed) return [];
  const [code, holds] =
    needed === DOCUMENT_FORMAT_VERSION
      ? ['format-version-comments', 'an author comment']
      : needed === RECORDS_FORMAT_VERSION
        ? ['format-version-records', 'records under a heading or a reference that shows a property']
        : ['format-version-figure', 'a figure or a reference with computed text'];
  return [
    {
      severity: 'warning',
      code,
      message: `A document with ${holds} needs "keimeno-format: ${String(needed)}", or an older Stanza drops them; formatting or saving the document writes it.`,
      line: 1,
    },
  ];
}

export interface CheckResult {
  readonly document: Document;
  /** Reading problems first, then problems found by checking the document against the stylesheet. */
  readonly diagnostics: readonly Diagnostic[];
}

/**
 * Reads a document and checks it against a stylesheet. Constructs the dialect cannot represent are
 * reported while reading, and nothing in the model can express direct formatting, so these two
 * sets of diagnostics cover everything that is unsupported or invalid. When the project settings
 * are given, the metadata is checked against them as well. With `projectIds`, a reference may point
 * at a block of another document of the project (ADR 0073).
 */
export function checkDocumentText(
  source: string,
  stylesheet: Stylesheet,
  settings?: ProjectSettings,
  options: { readonly projectIds?: ReadonlySet<string> } = {},
): CheckResult {
  return checkParsedDocument(parseDocument(source), stylesheet, settings, options);
}

/** Checks a document already parsed for a project index, without reading its source again. */
export function checkParsedDocument(
  parsed: ParseResult,
  stylesheet: Stylesheet,
  settings?: ProjectSettings,
  options: { readonly projectIds?: ReadonlySet<string> } = {},
): CheckResult {
  const metadata =
    settings === undefined
      ? []
      : validateMetadata(applyDefaults(settings, parsed.document.meta), settings);
  return {
    document: parsed.document,
    diagnostics: [
      ...parsed.diagnostics,
      ...formatVersionCheck(parsed),
      ...validateDocument(withStyledRecordHeadings(parsed.document, settings ?? {}), stylesheet, {
        ...options,
        ...(settings?.linkSchemes !== undefined ? { linkSchemes: settings.linkSchemes } : {}),
      }),
      ...metadata,
    ],
  };
}
