import { checkRowReferences, tableRows } from './row-references.js';
import {
  collectBlockIds,
  checkReferencePaths,
  checkTypedDocument,
  holdsTerms,
  indexProjectReferences,
  outlinePaths,
  projectIds,
  resolvePageTemplate,
  withBuiltInStyles,
  type DiagramPicture,
  type Document,
  type ImageAsset,
  type NodeId,
  type OutlineEntry,
  type ProjectSettings,
  type Stylesheet,
  parseRowTarget,
} from '@stanza/core';
import { checkProperties, projectProperties } from './properties.js';
import {
  LEGACY_FORMAT_CODE,
  LEGACY_FORMAT_MESSAGE,
  NEWER_FORMAT_CODE,
  newerFormatIn,
  checkParsedDocument,
  parseDocument,
  parseStylesheet,
  type ParseResult,
} from '@stanza/format';
import { loadCoverImages } from './cover-images.js';
import { loadData, type LoadedDataSet } from './data.js';
import { checkGlossaries, checkTermsSet } from './glossary.js';
import { checkDocumentViews, checkWrittenViews, viewData } from './views.js';
import { loadDiagramPictures } from './diagram-pictures.js';
import { loadFigureImages } from './figure-images.js';
import { applyProjectChecks, checkOptions, readBaseline, type ProjectChecks } from './checks.js';
import { hasErrors, inFile, type ProjectDiagnostic } from './diagnostics.js';
import { DOCUMENT_SUFFIX, PROJECT_FILE, findDocuments, readText } from './files.js';
import { LEGACY_PROJECT_FILES } from './migrate.js';
import type { ProjectStorage } from './storage.js';
import { checkCellStyles } from './cell-style-uses.js';
import { parseProjectWithTypes } from './type-files.js';

export interface LoadedDocument {
  /** Relative to the project root, with `/` separators. */
  readonly path: string;
  readonly document: Document;
  /** False for a document that the list of documents leaves out (ADR 0072): checked, not built. */
  readonly listed: boolean;
}

export interface LoadedProject {
  /** Undefined when the project file could not be read or has errors. */
  readonly settings: ProjectSettings | undefined;
  /** Undefined when settings are, or the stylesheet could not be read or has errors. */
  readonly stylesheet: Stylesheet | undefined;
  /** Empty until the project file and the stylesheet are in order. Listed ones come first, in order. */
  readonly documents: readonly LoadedDocument[];
  /** The outline as the project file gives it, or all documents by path when it gives none. */
  readonly outline: readonly OutlineEntry[];
  /** The images of the covers by path (ADR 0089); empty until the stylesheet is in order. */
  readonly images: ReadonlyMap<string, ImageAsset>;
  /** The images of the figures of the documents by their path in the project (ADR 0102). */
  readonly figureImages: ReadonlyMap<string, ImageAsset>;
  /** The stored pictures of the diagrams of the documents by diagram ID (ADR 0104). */
  readonly diagramPictures: ReadonlyMap<NodeId, DiagramPicture>;
  /** The sets of data (ADR 0108), read and checked; empty until the documents are read. */
  readonly data: readonly LoadedDataSet[];
  /**
   * The diagnostics to show: those found, after the project's levels, its baseline and the
   * suppressions on blocks (ADR 0110), then stale entries and suppressions that suppress nothing.
   */
  readonly diagnostics: readonly ProjectDiagnostic[];
  /** What was found before the checks were applied, and how they were applied. */
  readonly checks: ProjectChecks;
}

export interface ProjectConfiguration {
  readonly settings: ProjectSettings | undefined;
  readonly stylesheet: Stylesheet | undefined;
  readonly stylesheetText: string | undefined;
  /** The images of the covers by path (ADR 0089); empty until the stylesheet is in order. */
  readonly images: ReadonlyMap<string, ImageAsset>;
  readonly diagnostics: readonly ProjectDiagnostic[];
}

/** IDs are unique across the project (ADR 0001); repeats within one document are checked there. */
function duplicateIds(documents: readonly LoadedDocument[]): readonly ProjectDiagnostic[] {
  const first = new Map<NodeId, { file: string; path: string }>();
  const diagnostics: ProjectDiagnostic[] = [];
  for (const { path: file, document } of documents) {
    for (const { id, path } of collectBlockIds(document)) {
      const earlier = first.get(id);
      if (earlier === undefined) first.set(id, { file, path });
      else if (earlier.file !== file) {
        diagnostics.push({
          file,
          severity: 'error',
          code: 'duplicate-id',
          message: `The ID ${id} is also used in ${earlier.file} at ${earlier.path}.`,
          path,
          nodeId: id,
        });
      }
    }
  }
  return diagnostics;
}

/**
 * Reads and checks project configuration before document discovery, for a safe local preview.
 */
export async function loadProjectConfiguration(
  storage: ProjectStorage,
): Promise<ProjectConfiguration> {
  const diagnostics: ProjectDiagnostic[] = [];
  const stopped = (settings?: ProjectSettings): ProjectConfiguration => ({
    settings,
    stylesheet: undefined,
    stylesheetText: undefined,
    images: new Map(),
    diagnostics,
  });

  const projectText = await readText(storage, PROJECT_FILE, diagnostics);
  if (projectText === undefined) {
    await explainLegacyProject(storage, diagnostics);
    return stopped();
  }
  // The record types in files of their own are part of the project file (ADR 0151).
  const read = await parseProjectWithTypes(storage, projectText);
  diagnostics.push(...read.diagnostics);
  if (hasErrors(read.diagnostics)) return stopped();
  const { project } = read;
  const { settings } = project;

  const stylesheetText = await readText(storage, settings.stylesheet, diagnostics);
  if (stylesheetText === undefined) return stopped(settings);
  const parsedStylesheet = parseStylesheet(stylesheetText, { looks: true });
  diagnostics.push(...inFile(settings.stylesheet, parsedStylesheet.diagnostics));
  if (hasErrors(parsedStylesheet.diagnostics)) return stopped(settings);
  const { stylesheet } = parsedStylesheet;

  const defaultTemplate = settings.defaults.pageTemplate;
  if (
    defaultTemplate !== undefined &&
    resolvePageTemplate(stylesheet, defaultTemplate) === undefined
  ) {
    diagnostics.push({
      file: PROJECT_FILE,
      severity: 'error',
      code: 'unknown-page-template',
      message: `The page template "${defaultTemplate}" does not exist in the stylesheet.`,
      path: 'defaults.page-template',
    });
    return stopped(settings);
  }

  diagnostics.push(...checkCellStyles(settings, stylesheet, read.typeFiles.files));
  const images = await loadCoverImages(storage, stylesheet, settings.stylesheet, diagnostics);
  return { settings, stylesheet, stylesheetText, images, diagnostics };
}

/** Reads and checks every document against the configuration of this same project snapshot. */
export async function loadProject(
  storage: ProjectStorage,
  configuration?: ProjectConfiguration,
): Promise<LoadedProject> {
  const config = configuration ?? (await loadProjectConfiguration(storage));
  const { settings, stylesheet } = config;
  const diagnostics = [...config.diagnostics];
  // The baseline is read once the documents can be: until then nothing is matched to it, and
  // none of it is stale.
  const withChecks = (
    documents: readonly LoadedDocument[],
    baseline: Awaited<ReturnType<typeof readBaseline>> = {
      baseline: new Map(),
      exists: false,
      diagnostics: [],
    },
  ): Pick<LoadedProject, 'diagnostics' | 'checks'> => {
    const partial = {
      found: diagnostics,
      options: checkOptions(settings, baseline.baseline, documents),
      baselineProblems: baseline.diagnostics,
    };
    const applied = applyProjectChecks(partial);
    return {
      diagnostics: applied.shown,
      checks: {
        ...partial,
        hasBaseline: baseline.exists,
        accepted: applied.accepted,
        suppressed: applied.suppressed,
        stale: applied.stale,
      },
    };
  };
  if (settings === undefined || stylesheet === undefined) {
    return {
      settings,
      stylesheet,
      documents: [],
      outline: settings?.documents ?? [],
      images: config.images,
      figureImages: new Map(),
      diagramPictures: new Map(),
      data: [],
      ...withChecks([]),
    };
  }
  const paths = await findDocuments(storage);
  const baseline = await readBaseline(storage);
  if (paths.length === 0) {
    diagnostics.push({
      file: PROJECT_FILE,
      severity: 'warning',
      code: 'no-documents',
      message: `The project has no ${DOCUMENT_SUFFIX} documents.`,
    });
  }

  const documents: LoadedDocument[] = [];
  // The list gives the order. What it leaves out is still checked, after the rest (ADR 0072).
  const listedPaths = settings.documents === undefined ? paths : outlinePaths(settings.documents);
  const listed = new Set(listedPaths);
  const found = new Set(paths);
  for (const path of listedPaths) {
    if (!path.endsWith(DOCUMENT_SUFFIX)) {
      diagnostics.push({
        file: PROJECT_FILE,
        severity: 'error',
        code: 'invalid-path',
        message: `The document "${path}" must end in ${DOCUMENT_SUFFIX}.`,
        path: 'documents',
      });
    } else if (!found.has(path)) {
      diagnostics.push({
        file: PROJECT_FILE,
        severity: 'error',
        code: 'missing-document',
        message: `The document "${path}" in the list of documents does not exist.`,
        path: 'documents',
        fix: { kind: 'document-list', action: 'remove', document: path },
      });
    }
  }
  const order = [
    ...listedPaths.filter((path) => found.has(path)),
    ...paths.filter((path) => !listed.has(path)),
  ];
  const texts: { readonly path: string; readonly parsed: ParseResult }[] = [];
  for (const path of order) {
    const text = await readText(storage, path, diagnostics);
    if (text !== undefined) texts.push({ path, parsed: parseDocument(text) });
  }
  // A reference may point at a block of any document, so every document is read before checking.
  const ids = projectIds(texts.map(({ parsed }) => ({ document: parsed.document })));
  const allPaths = new Set(texts.map(({ path }) => path));
  for (const { path, parsed } of texts) {
    // A review document (ADR 0084) is checked like any other, and never listed or built.
    const reviews = parsed.document.meta.reviews;
    if (reviews !== undefined && !allPaths.has(reviews)) {
      diagnostics.push({
        file: path,
        severity: 'warning',
        code: 'unknown-reviewed-document',
        message: `This review document reviews "${reviews}", which is not a document of the project.`,
      });
    }
    // A terms document (ADR 0159) is checked like any other, and never listed or built either.
    const terms = holdsTerms(parsed.document.meta);
    if (!listed.has(path) && reviews === undefined && !terms) {
      diagnostics.push({
        file: path,
        severity: 'warning',
        code: 'unlisted-document',
        message: `The document is not in the list of documents of ${PROJECT_FILE}, so it is checked but not built.`,
        fix: { kind: 'document-list', action: 'append', document: path },
      });
    }
    const checked = checkParsedDocument(parsed, withBuiltInStyles(stylesheet), settings, {
      projectIds: ids,
    });
    diagnostics.push(...inFile(path, checked.diagnostics));
    // A document of a type is checked against it (ADR 0109).
    diagnostics.push(
      ...inFile(
        path,
        checkTypedDocument(
          path,
          checked.document,
          settings.documentTypes ?? [],
          settings.recordTypes ?? [],
        ),
      ),
    );
    documents.push({
      path,
      document: checked.document,
      listed: listed.has(path) && reviews === undefined && !terms,
    });
  }
  diagnostics.push(...duplicateIds(documents));
  const references = indexProjectReferences(
    documents.map(({ path, document }) => ({ file: path, document })),
  );
  const documentPaths = new Set(documents.map(({ path }) => path));
  for (const { path, document } of documents) {
    diagnostics.push(
      ...inFile(path, checkReferencePaths(document, path, documentPaths, references)),
    );
  }
  const data = await loadData(storage, settings, documents);
  diagnostics.push(...data.diagnostics);
  // A reference to a row names a key of a table of a record type (ADR 0121).
  diagnostics.push(...checkRowReferences(documents, references, tableRows(data.sets)));
  // The views of the documents are checked against the sets just read (ADR 0111).
  const views = viewData(data.sets);
  // What the references that show a property show, from every document and set (ADR 0178).
  const properties = projectProperties({
    documents,
    settings,
    stylesheet,
    data: data.sets,
    reference: views.reference,
  });
  const rows = tableRows(data.sets);
  const exists = (target: string): boolean => {
    const row = parseRowTarget(target);
    return row === undefined ? ids.has(target) : rows.get(row.table)?.has(row.key) === true;
  };
  // The list of terms has what a term needs, and a glossary has a list to draw from (ADR 0158).
  diagnostics.push(...checkTermsSet(settings, data.sets));
  for (const { path, document } of documents) {
    diagnostics.push(...inFile(path, checkGlossaries(document, settings)));
    diagnostics.push(...inFile(path, checkProperties(document, properties(document), exists)));
    diagnostics.push(...inFile(path, checkDocumentViews(document, views, stylesheet.values)));
    // Their written rows are what they give now (ADR 0120).
    diagnostics.push(...inFile(path, checkWrittenViews(document, path, views, stylesheet.values)));
  }
  // Of a document of a newer Stanza only that is said: the rest was read by guessing (ADR 0209).
  const newer = new Set(
    texts.flatMap(({ path, parsed }) =>
      newerFormatIn(parsed.diagnostics) === undefined ? [] : [path],
    ),
  );
  if (newer.size > 0) {
    const kept = diagnostics.filter((d) => !newer.has(d.file) || d.code === NEWER_FORMAT_CODE);
    diagnostics.splice(0, diagnostics.length, ...kept);
  }
  const outline =
    settings.documents ?? paths.map((path): OutlineEntry => ({ kind: 'document', path }));
  const figureImages = await loadFigureImages(
    storage,
    documents,
    stylesheet,
    settings,
    diagnostics,
  );
  const diagramPictures = await loadDiagramPictures(
    storage,
    documents,
    stylesheet,
    settings,
    diagnostics,
  );
  return {
    settings,
    stylesheet,
    documents,
    outline,
    images: config.images,
    figureImages,
    diagramPictures,
    data: data.sets,
    ...withChecks(documents, baseline),
  };
}

/**
 * A folder with an old project file and no `keimeno.yaml` is a project from before the format was
 * named Keimeno (ADR 0208): the unreadable project file becomes the `legacy-format` error, which
 * names the fix.
 */
async function explainLegacyProject(
  storage: ProjectStorage,
  diagnostics: ProjectDiagnostic[],
): Promise<void> {
  const files = await storage.list('').catch(() => []);
  const legacy = LEGACY_PROJECT_FILES.find((name) => files.some((file) => file.name === name));
  if (legacy === undefined) return;
  const index = diagnostics.findIndex(
    (d) => d.file === PROJECT_FILE && d.code === 'file-unreadable',
  );
  if (index === -1) return;
  diagnostics[index] = {
    file: legacy,
    severity: 'error',
    code: LEGACY_FORMAT_CODE,
    message: LEGACY_FORMAT_MESSAGE,
  };
}
