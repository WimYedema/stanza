import { referredRows, tableRows } from './row-references.js';
import {
  DEFAULT_REVIEW_PROTECTION,
  applyDefaults,
  indexProjectReferences,
  indexReferences,
  drawProperties,
} from '@stanza/core';
import { projectProperties } from './properties.js';
import { exportDocx } from '@stanza/export-docx';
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
import { PROJECT_FILE } from './files.js';
import type { LoadedProject } from './load.js';
import { referenceTargets } from './reference-links.js';
import { readBuildInformation, withBuildValues } from './build-values.js';
import { withColumnAlignments } from './column-alignments.js';
import { sourceStamps } from './revisions.js';
import type { ProjectStorage } from './storage.js';
import { outDirProblem, outputPath, type BuildOptions } from './build.js';

export interface ExportDocumentResult {
  /** The file written, relative to the project root. Undefined when nothing was written. */
  readonly written: string | undefined;
  /** What the export found. The problems of loading the project are in the loaded project. */
  readonly diagnostics: readonly ProjectDiagnostic[];
  /**
   * The export was not tried: the project file, the stylesheet or the document has an error, or
   * the document is not one of the project.
   */
  readonly blocked: boolean;
}

/** The DOCX of a document, made in memory, or why there is none. */
export interface DocumentBytes {
  /** Undefined when the export was blocked or found errors. */
  readonly bytes: Uint8Array | undefined;
  readonly diagnostics: readonly ProjectDiagnostic[];
  readonly blocked: boolean;
}

/**
 * Writes the DOCX of one document of a project that was loaded. Errors in other documents do not
 * stop it, since this file does not depend on them. Nothing is written when there are errors, so
 * the file of an earlier export stays as it was.
 */
export async function exportDocument(
  storage: ProjectStorage,
  loaded: LoadedProject,
  documentPath: string,
  options: BuildOptions,
): Promise<ExportDocumentResult> {
  const problem = outDirProblem(options.outDir);
  const made = await documentBytes(storage, loaded, documentPath, options);
  if (made.blocked) return { written: undefined, diagnostics: made.diagnostics, blocked: true };
  if (problem !== undefined) return { written: undefined, diagnostics: [problem], blocked: false };
  if (made.bytes === undefined) {
    return { written: undefined, diagnostics: made.diagnostics, blocked: false };
  }
  const written = outputPath(options.outDir, documentPath);
  await storage.writeFile(written, made.bytes);
  return { written, diagnostics: made.diagnostics, blocked: false };
}

/**
 * The DOCX of one document as a build makes it, in memory, for a host that writes it elsewhere,
 * such as a push for review (ADR 0088).
 */
export async function documentBytes(
  storage: ProjectStorage,
  loaded: LoadedProject,
  documentPath: string,
  options: Omit<BuildOptions, 'outDir'>,
): Promise<DocumentBytes> {
  const { settings, stylesheet } = loaded;
  const found = loaded.documents.find((entry) => entry.path === documentPath);
  const relevant = [PROJECT_FILE, settings?.stylesheet, documentPath];
  const blocked =
    settings === undefined ||
    stylesheet === undefined ||
    found === undefined ||
    hasErrors(loaded.diagnostics.filter((d) => relevant.includes(d.file)));
  if (blocked) return { bytes: undefined, diagnostics: [], blocked: true };
  const index = indexProjectReferences(
    loaded.documents.map(({ path, document }) => ({ file: path, document })),
  );
  const own = indexReferences(found.document);
  const ambiguous = [...index.duplicates].filter(
    (id) => own.targets.has(id) || own.references.some((reference) => reference.target === id),
  );
  if (ambiguous.length > 0) {
    return {
      bytes: undefined,
      blocked: true,
      diagnostics: ambiguous.map((id) => ({
        file: documentPath,
        severity: 'error',
        code: 'duplicate-id',
        nodeId: id,
        message: `The ID ${id} is duplicated in the project; this document cannot be exported with an ambiguous target.`,
      })),
    };
  }
  // The views are drawn as tables from the data that was read (ADR 0111), and the fields of
  // records in sections as key-value tables (ADR 0118).
  const views = viewData(loaded.data);
  // The glossary lists the terms of the project that the document uses (ADR 0158); a use of a term
  // kept in a document that is not built is plain text (ADR 0159).
  const unbuilt = new Set(loaded.documents.filter((entry) => !entry.listed).map((e) => e.path));
  const glossary = drawDocumentGlossary(
    found.document,
    settings,
    plainDataSets(loaded.data),
    unbuilt,
    stylesheet,
  );
  const effective = {
    ...drawProperties(
      drawDocumentRecords(
        withoutOwnKeys(
          withColumnAlignments(
            drawDocumentViews(glossary.document, views, stylesheet.values),
            settings.recordTypes ?? [],
          ),
          settings.recordTypes ?? [],
        ),
        settings.documentTypes ?? [],
        settings.recordTypes ?? [],
        stylesheet.values,
        views.reference,
        { path: documentPath, place: views.place ?? (() => undefined) },
        stylesheet,
      ),
      projectProperties({
        documents: loaded.documents,
        settings,
        stylesheet,
        data: loaded.data,
        reference: views.reference,
      })(found.document),
    ),
    meta: withBuildValues(
      applyDefaults(settings, found.document.meta),
      await readBuildInformation(options.information),
      stylesheet.values,
    ),
  };
  const source = (await sourceStamps(storage, [documentPath], options.revisions)).get(documentPath);
  const result = await exportDocx(effective, stylesheet, {
    timestamp: options.timestamp,
    images: new Map([...loaded.images, ...loaded.figureImages]),
    diagrams: loaded.diagramPictures,
    documentPath,
    ...(source !== undefined ? { source } : {}),
    protection: options.protection ?? settings.reviewProtection ?? DEFAULT_REVIEW_PROTECTION,
    otherTargets: referenceTargets(loaded.documents)(documentPath),
    referredRows: withGlossaryRows(
      referredRows(withRecordLinks(loaded, views), tableRows(loaded.data)),
      glossary,
    ),
    ...(settings.linkSchemes !== undefined ? { linkSchemes: settings.linkSchemes } : {}),
  });
  // The exporter checks the document again, so its findings repeat those of loading.
  const known = new Set(loaded.diagnostics.map((d) => JSON.stringify([d.file, d.code, d.message])));
  const diagnostics = withoutRepeats(inFile(documentPath, ofDrawn(result.diagnostics))).filter(
    (d) => !known.has(JSON.stringify([d.file, d.code, d.message])),
  );
  if (result.bytes === undefined || hasErrors(diagnostics)) {
    return { bytes: undefined, diagnostics, blocked: false };
  }
  return { bytes: result.bytes, diagnostics, blocked: false };
}
