import {
  assignMissingIds,
  collectBlockIds,
  fixReferencePaths,
  holdsTerms,
  indexProjectReferences,
  isSafeRelativePath,
  parseDataSource,
  sortedTermsTable,
  tidyBreaks,
  validateCatalogue,
  type DataSetEntry,
  type Document,
  type DocumentType,
  type RecordType,
  type ValueFormats,
} from '@stanza/core';
import {
  completeDataRecords,
  completeRecordSections,
  completeRecordTables,
  dataFileFormat,
  decodeUtf8,
  newerFormatIn,
  parseDocument,
  serializeDocument,
  readDataFile,
  writeDataFile,
  type ParseResult,
} from '@stanza/format';
import { inFile, type ProjectDiagnostic } from './diagnostics.js';
import { DOCUMENT_SUFFIX, PROJECT_FILE, findDocuments, readText } from './files.js';
import { loadProject, loadProjectConfiguration } from './load.js';
import { areasOf } from './record-areas.js';
import type { ProjectStorage } from './storage.js';
import { parseProjectWithTypes } from './type-files.js';
import { hasView, viewData, writeDocumentViews, type ViewData } from './views.js';

export interface FormatOptions {
  /** Report what would change and write nothing. */
  readonly check: boolean;
  /** Only rewrite these project-relative documents, while reserving all given documents' IDs. */
  readonly files?: readonly string[];
  readonly fixReferences?: boolean;
  /**
   * With it, headings and tables without an ID get one (ADR 0020). It is the host's random source,
   * since this package has none, and a candidate that is already taken is not used.
   */
  readonly generateId?: () => string;
  /**
   * The record types of the project (ADR 0108). Their tables get the labels of the fields in the
   * header and, with `generateId`, keys and the numbers of a sequence in their rows.
   */
  readonly recordTypes?: readonly RecordType[];
  /** The document types of the project; those with records get their lists of fields in order. */
  readonly documentTypes?: readonly DocumentType[];
  /**
   * The data of the project, from which the rows of each view are written under it (ADR 0120).
   * Without it, the rows written last are kept.
   */
  readonly views?: { readonly data: ViewData; readonly formats?: ValueFormats };
}

export type FormatStatus =
  /** Already canonical. */
  | 'unchanged'
  /** Was not canonical: written, or only reported when checking. */
  | 'changed'
  /** Has constructs the model cannot hold, so rewriting it would lose content. */
  | 'refused';

export interface FormatResult {
  readonly files: readonly {
    readonly path: string;
    readonly status: FormatStatus;
    /** The IDs that were added, or with `check` that are missing. */
    readonly assigned: number;
    /** The keys and numbers written into rows of typed tables, or with `check` missing. */
    readonly keys: number;
    /** True for a data file that Stanza owns (ADR 0112), rather than a document. */
    readonly dataFile?: true;
  }[];
  /** The parse diagnostics of refused files, and files that could not be read. */
  readonly diagnostics: readonly ProjectDiagnostic[];
}

/** The parser reads LF, and a BOM is not content. */
const normalized = (text: string): string => text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

interface Read {
  readonly path: string;
  readonly text: string;
  readonly parsed: ParseResult;
}

/**
 * Rewrites the given documents in canonical form: a file is canonical when parsing and serializing
 * it gives the same text (ADR 0003). A document with any parse diagnostic holds something the
 * model cannot keep, so it is reported and left as it is (ADR 0015). With `generateId`, missing
 * IDs are added as well, unique across all the given documents (ADR 0020).
 */
export async function formatDocuments(
  storage: ProjectStorage,
  paths: readonly string[],
  options: FormatOptions,
): Promise<FormatResult> {
  const diagnostics: ProjectDiagnostic[] = [];
  const selected = options.files === undefined ? undefined : new Set(options.files);
  if (selected !== undefined) {
    for (const file of selected) {
      if (!isSafeRelativePath(file) || !file.endsWith(DOCUMENT_SUFFIX) || !paths.includes(file)) {
        diagnostics.push({
          file,
          severity: 'error',
          code: 'invalid-selection',
          message: 'Select an existing .k.md document inside this project.',
        });
      }
    }
    if (diagnostics.length > 0) return { files: [], diagnostics };
  }
  const documents: Read[] = [];
  let unreadable: string | undefined;
  for (const path of paths) {
    if (
      selected !== undefined &&
      !selected.has(path) &&
      options.generateId === undefined &&
      !options.fixReferences
    )
      continue;
    const text = await readText(storage, path, diagnostics);
    if (text === undefined) unreadable ??= path;
    else documents.push({ path, text, parsed: parseDocument(normalized(text)) });
  }

  // Without every document there is no telling which IDs are taken.
  const generate = unreadable === undefined ? options.generateId : undefined;
  if (unreadable !== undefined && options.generateId !== undefined) {
    diagnostics.push({
      file: unreadable,
      severity: 'error',
      code: 'ids-not-assigned',
      message: 'No IDs were assigned, because a document could not be read.',
    });
  }
  // The refused documents are read too, so that their IDs are not given out again.
  const used = new Set<string>(
    generate === undefined
      ? []
      : documents.flatMap(({ parsed }) => collectBlockIds(parsed.document).map((b) => b.id)),
  );

  const files: { path: string; status: FormatStatus; assigned: number; keys: number }[] = [];
  const references = options.fixReferences
    ? indexProjectReferences(
        documents.map(({ path, parsed }) => ({ file: path, document: parsed.document })),
      )
    : undefined;
  const unreliable =
    unreadable ?? documents.find(({ parsed }) => parsed.diagnostics.length > 0)?.path;
  if (options.fixReferences && unreliable !== undefined) {
    for (const { path, parsed } of documents) diagnostics.push(...inFile(path, parsed.diagnostics));
    diagnostics.push({
      file: unreliable,
      severity: 'error',
      code: 'references-not-fixed',
      message:
        'No reference paths were fixed because a project document could not be read without losing content.',
    });
    return { files: [], diagnostics };
  }
  if (references !== undefined && references.duplicates.size > 0) {
    for (const [id, target] of references.targets) {
      if (references.duplicates.has(id))
        diagnostics.push({
          file: target.file,
          severity: 'error',
          code: 'duplicate-id',
          nodeId: id,
          message: `The ID ${id} is duplicated; resolve duplicate IDs before fixing reference paths.`,
        });
    }
    return { files: [], diagnostics };
  }
  for (const { path, text, parsed } of documents) {
    if (selected !== undefined && !selected.has(path)) continue;
    if (parsed.diagnostics.length > 0) {
      diagnostics.push(...inFile(path, parsed.diagnostics));
      files.push({ path, status: 'refused', assigned: 0, keys: 0 });
      continue;
    }
    // The normal form keeps one break between two parts, and none at an edge (ADR 0117).
    let document: Document = tidyBreaks(
      references === undefined
        ? parsed.document
        : fixReferencePaths(parsed.document, path, references),
    );
    let assigned = 0;
    if (generate !== undefined) {
      const result = assignMissingIds(document, { used, generate });
      diagnostics.push(...inFile(path, result.diagnostics));
      // A document that ran out of candidates is left as it is, not half done.
      if (result.diagnostics.some((d) => d.code === 'id-generation-failed')) {
        files.push({ path, status: 'refused', assigned: 0, keys: 0 });
        continue;
      }
      for (const id of result.assigned) used.add(id);
      document = result.document;
      assigned = result.assigned.length;
    }
    const completed = completeRecords(document, options, generate);
    document = completed.document;
    const { keys } = completed;
    if (options.views !== undefined) {
      document = writeDocumentViews(document, path, options.views.data, options.views.formats);
    }
    const output = serializeDocument(document);
    if (output === text) {
      files.push({ path, status: 'unchanged', assigned, keys });
    } else {
      if (!options.check) await storage.writeText(path, output);
      files.push({ path, status: 'changed', assigned, keys });
    }
  }
  return { files, diagnostics };
}

/**
 * A document with its records as `stanza format` writes them: the tables of record types, the terms
 * in order, and the lists of fields of records in sections (ADR 0118). Without `generateKey` no
 * row gets a key.
 */
export function completeRecords(
  document: Document,
  types: {
    readonly recordTypes?: readonly RecordType[];
    readonly documentTypes?: readonly DocumentType[];
  },
  generateKey?: () => string,
): { readonly document: Document; readonly keys: number } {
  const { recordTypes = [], documentTypes = [] } = types;
  if (recordTypes.length === 0) return { document, keys: 0 };
  const tables = completeRecordTables(document, recordTypes, {
    ...(generateKey !== undefined ? { generateKey } : {}),
  });
  const sorted = sortedTermsDocument(tables.document, recordTypes);
  return {
    document: areasOf(sorted, { recordTypes, documentTypes }).reduce(
      (each, { area, recordType }) => completeRecordSections(each, area, recordType),
      sorted,
    ),
    keys: tables.keys,
  };
}

/**
 * A terms document with the rows of its tables of terms in the order of the glossary (ADR 0159);
 * any other document as it is.
 */
function sortedTermsDocument(document: Document, recordTypes: readonly RecordType[]): Document {
  if (!holdsTerms(document.meta)) return document;
  return {
    ...document,
    blocks: document.blocks.map((block) => {
      if (block.type !== 'table') return block;
      const type = recordTypes.find((each) => each.name === block.recordType);
      return type === undefined ? block : sortedTermsTable(block, type);
    }),
  };
}

/**
 * Formats project documents, or the selected ones, and, when no document is selected, the data
 * files that Stanza owns (ADR 0112). The project file need not be in order, but nothing is written in
 * a project of a newer Stanza (ADR 0209).
 */
export async function formatProject(
  storage: ProjectStorage,
  options: FormatOptions,
): Promise<FormatResult> {
  const newer = newerFormatIn((await loadProjectConfiguration(storage)).diagnostics);
  if (newer !== undefined) return { files: [], diagnostics: [newer] };
  const settings = await projectSettings(storage);
  const paths = await findDocuments(storage);
  const format = async (views: FormatOptions['views'], first = true): Promise<FormatResult> => {
    // The second time only the rows of the views are written: no IDs, no reference paths.
    const { generateId, fixReferences, ...rest } = options;
    return formatDocuments(storage, paths, {
      ...rest,
      ...(first && generateId !== undefined ? { generateId } : {}),
      ...(first && fixReferences !== undefined ? { fixReferences } : {}),
      recordTypes: options.recordTypes ?? settings.recordTypes,
      documentTypes: options.documentTypes ?? settings.documentTypes,
      ...(views !== undefined ? { views } : {}),
    });
  };
  let documents = await format(options.views);
  const data =
    options.files === undefined
      ? await formatDataFiles(storage, settings, options)
      : { files: [], diagnostics: [] };
  // The rows of the views are written last, from the data as the steps before left it: the keys
  // of a sequence, the records of owned data files (ADR 0120).
  const views = options.views === undefined ? await projectViews(storage) : undefined;
  if (views !== undefined) {
    const again = await format(views, false);
    documents = {
      files: documents.files.map((file) => {
        const second = again.files.find((each) => each.path === file.path);
        return second?.status === 'changed' ? { ...file, status: 'changed' } : file;
      }),
      diagnostics: documents.diagnostics,
    };
  }
  return {
    files: [...documents.files, ...data.files],
    diagnostics: [...documents.diagnostics, ...data.diagnostics],
  };
}

/**
 * The data of the project for its views, as it is read now (ADR 0120), or undefined when no
 * document has a view.
 */
async function projectViews(storage: ProjectStorage): Promise<FormatOptions['views']> {
  const loaded = await loadProject(storage);
  if (!loaded.documents.some(({ document }) => hasView(document.blocks))) return undefined;
  const values = loaded.stylesheet?.values;
  return { data: viewData(loaded.data), ...(values !== undefined ? { formats: values } : {}) };
}

interface FormatSettings {
  readonly recordTypes: readonly RecordType[];
  readonly documentTypes: readonly DocumentType[];
  readonly data: readonly DataSetEntry[];
}

/**
 * The record types and the catalogue of the project, or none when `keimeno.yaml` cannot be read or
 * has errors: formatting does not need the project file to be in order, so its tables and data
 * files are then left as they are.
 */
async function projectSettings(storage: ProjectStorage): Promise<FormatSettings> {
  let text: string;
  try {
    text = await storage.readText(PROJECT_FILE);
  } catch {
    return { recordTypes: [], documentTypes: [], data: [] };
  }
  const read = await parseProjectWithTypes(storage, text);
  if (read.diagnostics.some((d) => d.severity === 'error')) {
    return { recordTypes: [], documentTypes: [], data: [] };
  }
  const parsed = read.project;
  const recordTypes = parsed.settings.recordTypes ?? [];
  const documentTypes = parsed.settings.documentTypes ?? [];
  const data = parsed.settings.data ?? [];
  // An owned set that the catalogue gets wrong is not written.
  return validateCatalogue(data, recordTypes).some((d) => d.severity === 'error')
    ? { recordTypes, documentTypes, data: [] }
    : { recordTypes, documentTypes, data };
}

type FormattedFile = FormatResult['files'][number];

/**
 * Writes each data file that Stanza owns in its normal form (ADR 0112), with `generateId` its
 * missing keys and the numbers of a sequence too. A file that cannot be read whole, such as one
 * with a nested value, is refused and left as it is. A file that is not owned is never written.
 */
async function formatDataFiles(
  storage: ProjectStorage,
  settings: FormatSettings,
  options: FormatOptions,
): Promise<{ files: FormattedFile[]; diagnostics: ProjectDiagnostic[] }> {
  const files: FormattedFile[] = [];
  const diagnostics: ProjectDiagnostic[] = [];
  for (const entry of settings.data) {
    if (entry.owned !== true || entry.source === undefined || entry.type === undefined) continue;
    const source = parseDataSource(entry.source);
    const type = settings.recordTypes.find((each) => each.name === entry.type);
    if (source?.kind !== 'file' || type === undefined) continue;
    const format = dataFileFormat(source.path);
    if (format === undefined) continue;
    const { path } = source;
    const refused = (): void => {
      files.push({ path, status: 'refused', assigned: 0, keys: 0, dataFile: true });
    };
    let bytes: Uint8Array;
    try {
      bytes = await storage.readBytes(path);
    } catch {
      diagnostics.push({
        file: path,
        severity: 'error',
        code: 'data-file-unreadable',
        message: `The data file of the set "${entry.name}" cannot be read.`,
      });
      refused();
      continue;
    }
    const read = readDataFile(bytes, { format, type });
    if (read.diagnostics.length > 0) {
      diagnostics.push(...inFile(path, read.diagnostics));
      refused();
      continue;
    }
    const completed =
      options.generateId === undefined
        ? { records: read.records, keys: 0 }
        : completeDataRecords(read.records, type, options.generateId);
    const output = writeDataFile(completed.records, { format, type });
    const { keys } = completed;
    if (output === decodeUtf8(bytes)) {
      files.push({ path, status: 'unchanged', assigned: 0, keys, dataFile: true });
      continue;
    }
    if (options.check) {
      diagnostics.push({
        file: path,
        severity: 'error',
        code: 'data-file-not-canonical',
        message: `The data file of the set "${entry.name}" is owned by Stanza but not in its normal form; stanza format writes it.`,
      });
    } else {
      await storage.writeText(path, output);
    }
    files.push({ path, status: 'changed', assigned: 0, keys, dataFile: true });
  }
  return { files, diagnostics };
}
