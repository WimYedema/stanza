import { referredRows, tableRows } from './row-references.js';
import {
  DEFAULT_REVIEW_PROTECTION,
  applyDefaults,
  isSafeRelativePath,
  type ReviewProtection,
  drawProperties,
} from '@stanza/core';
import { projectProperties } from './properties.js';
import { exportDocx } from '@stanza/export-docx';
import { applyProjectChecks } from './checks.js';
import {
  hasErrors,
  inFile,
  ofDrawn,
  withoutRepeats,
  type ProjectDiagnostic,
} from './diagnostics.js';
import { drawDocumentRecords, withRecordLinks, withoutOwnKeys } from './record-drawing.js';
import { drawDocumentViews, plainDataSets, viewData } from './views.js';
import { drawDocumentGlossary, withGlossaryRows } from './glossary.js';
import { DOCUMENT_SUFFIX } from './files.js';
import { loadProject } from './load.js';
import { referenceTargets } from './reference-links.js';
import { readBuildInformation, withBuildValues, type BuildInformation } from './build-values.js';
import { withColumnAlignments } from './column-alignments.js';
import { sourceStamps, type SourceRevisions } from './revisions.js';
import type { ProjectStorage } from './storage.js';

export interface BuildOptions {
  /** The directory for the output, relative to the project root. */
  readonly outDir: string;
  /** Written into every package, so the same project gives the same bytes. */
  readonly timestamp: Date;
  /**
   * Where the documents stand in version control, for the revision stamp of each package
   * (ADR 0084). Without it the packages are stamped with their path and source only.
   */
  readonly revisions?: SourceRevisions;
  /**
   * Where the version and the date of the tokens come from (ADR 0153). Without it they stay empty,
   * unless a document gives its own version.
   */
  readonly information?: BuildInformation;
  /**
   * The protection of the packages for this build, in place of the project's `review-protection`
   * (ADR 0085), such as `comments` for a copy that reviewers open in Word on the desktop.
   */
  readonly protection?: ReviewProtection;
}

export interface BuildResult {
  /** The files written, relative to the project root. Empty when there were errors. */
  readonly written: readonly string[];
  /** After the project's levels, its baseline and its suppressions (ADR 0110). */
  readonly diagnostics: readonly ProjectDiagnostic[];
  readonly documents: number;
  /** Diagnostics accepted by the baseline, suppressed, and stale entries of the baseline. */
  readonly accepted: number;
  readonly suppressed: number;
  readonly stale: number;
}

/** `documents/a.k.md` becomes `<outDir>/documents/a.docx`. */
export function outputPath(outDir: string, documentPath: string): string {
  return `${outDir}/${documentPath.slice(0, -DOCUMENT_SUFFIX.length)}.docx`;
}

/** The earliest date the zip format can hold, used when no date is given, so output repeats. */
export const DEFAULT_BUILD_DATE = new Date('1980-01-01T00:00:00Z');

/** The problem with an output directory, or undefined when it is a safe relative path. */
export function outDirProblem(outDir: string): ProjectDiagnostic | undefined {
  return isSafeRelativePath(outDir)
    ? undefined
    : {
        file: outDir,
        severity: 'error',
        code: 'invalid-output-directory',
        message: 'The output directory must be a relative path with "/" separators and no "..".',
      };
}

/**
 * Checks a project and writes one DOCX per document. Nothing is written when anything has an
 * error, so an output directory never holds half a build.
 */
export async function buildProject(
  storage: ProjectStorage,
  options: BuildOptions,
): Promise<BuildResult> {
  const problem = outDirProblem(options.outDir);
  if (problem !== undefined) {
    return {
      written: [],
      documents: 0,
      diagnostics: [problem],
      accepted: 0,
      suppressed: 0,
      stale: 0,
    };
  }

  const loaded = await loadProject(storage);
  // A document that the list leaves out is checked, and not built (ADR 0072).
  const built = loaded.documents.filter((entry) => entry.listed);
  const documents = built.length;
  const { settings, stylesheet } = loaded;
  const { accepted, suppressed, stale } = loaded.checks;
  if (hasErrors(loaded.diagnostics) || settings === undefined || stylesheet === undefined) {
    return { written: [], documents, diagnostics: loaded.diagnostics, accepted, suppressed, stale };
  }

  // The checks are applied once, to what loading and the exporter found together.
  const diagnostics: ProjectDiagnostic[] = [];
  const outputs: { path: string; bytes: Uint8Array }[] = [];
  const targetsFor = referenceTargets(loaded.documents);
  const stamps = await sourceStamps(
    storage,
    built.map((entry) => entry.path),
    options.revisions,
  );
  const views = viewData(loaded.data);
  // What the references that show a property show (ADR 0178).
  const properties = projectProperties({
    documents: loaded.documents,
    settings,
    stylesheet,
    data: loaded.data,
    reference: views.reference,
  });
  // Git is read once for the build, not for each document (ADR 0153).
  const information = await readBuildInformation(options.information);
  // The rows that references point at get bookmarks (ADR 0121), also those that only a reference
  // field of a record names, which the build draws as a link (ADR 0142).
  const rows = referredRows(withRecordLinks(loaded, views), tableRows(loaded.data));
  // The glossaries list the terms of the project that each document uses (ADR 0158).
  const sets = plainDataSets(loaded.data);
  // A use of a term whose list is in a document that is not built has no file to go to (ADR 0159).
  const unbuilt = new Set(loaded.documents.filter((entry) => !entry.listed).map((e) => e.path));
  for (const { path, document } of built) {
    const source = stamps.get(path);
    const glossary = drawDocumentGlossary(document, settings, sets, unbuilt, stylesheet);
    // The effective metadata has the project's defaults filled in, and the views are drawn as
    // tables from the data that was read (ADR 0111).
    const effective = {
      ...drawProperties(
        drawDocumentRecords(
          withoutOwnKeys(
            withColumnAlignments(
              drawDocumentViews(glossary.document, views, stylesheet.values),
              settings.recordTypes ?? [],
              stylesheet.values,
            ),
            settings.recordTypes ?? [],
          ),
          settings.documentTypes ?? [],
          settings.recordTypes ?? [],
          stylesheet.values,
          views.reference,
          { path, place: views.place ?? (() => undefined) },
          stylesheet,
        ),
        properties(document),
      ),
      meta: withBuildValues(applyDefaults(settings, document.meta), information, stylesheet.values),
    };
    const result = await exportDocx(effective, stylesheet, {
      timestamp: options.timestamp,
      images: new Map([...loaded.images, ...loaded.figureImages]),
      diagrams: loaded.diagramPictures,
      documentPath: path,
      otherTargets: targetsFor(path),
      referredRows: withGlossaryRows(rows, glossary),
      ...(source !== undefined ? { source } : {}),
      protection: options.protection ?? settings.reviewProtection ?? DEFAULT_REVIEW_PROTECTION,
      ...(settings.linkSchemes !== undefined ? { linkSchemes: settings.linkSchemes } : {}),
      // An error that the check levels or the baseline accept does not stop it (ADR 0110, B-392).
      stops: (found) =>
        hasErrors(
          applyProjectChecks(
            { ...loaded.checks, baselineProblems: [], found: inFile(path, ofDrawn(found)) },
            new Set([path]),
          ).shown,
        ),
    });
    diagnostics.push(...inFile(path, ofDrawn(result.diagnostics)));
    if (result.bytes !== undefined) {
      outputs.push({ path: outputPath(options.outDir, path), bytes: result.bytes });
    }
  }

  // The exporter checks the document again, so its findings repeat those of loading.
  const checked = applyProjectChecks({
    ...loaded.checks,
    found: withoutRepeats([...loaded.checks.found, ...diagnostics]),
  });
  const unique = [...checked.shown];
  const counts = {
    accepted: checked.accepted,
    suppressed: checked.suppressed,
    stale: checked.stale,
  };
  if (hasErrors(unique)) return { written: [], documents, diagnostics: unique, ...counts };
  // A file that cannot be written, such as one that is open in Word during a review, is reported,
  // and the other files are still written.
  const written: string[] = [];
  for (const { path, bytes } of outputs) {
    try {
      await storage.writeFile(path, bytes);
      written.push(path);
    } catch (error) {
      unique.push(notWritten(path, error));
    }
  }
  return { written, documents, diagnostics: unique, ...counts };
}

/** The error code of a file system error, such as `EBUSY`, when it has one. */
const errorCode = (error: unknown): string | undefined =>
  typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined;

/** Why an output file could not be written, in words that say what to do. */
export function notWritten(path: string, error: unknown): ProjectDiagnostic {
  const code = errorCode(error);
  const locked = code === 'EBUSY' || code === 'EPERM' || code === 'EACCES';
  const reason = error instanceof Error ? error.message : String(error);
  return {
    file: path,
    severity: 'error',
    code: 'output-not-written',
    message: locked
      ? 'The file is open in another program, such as Word, so it was not written. Close it and build again.'
      : `The file could not be written: ${reason}`,
  };
}
