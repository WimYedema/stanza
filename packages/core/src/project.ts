import type { CheckLevel } from './checks.js';
import type { Diagnostic } from './diagnostic.js';
import type { DocumentMeta, MetaValue } from './document.js';
import { validateCatalogue, type DataSetEntry } from './data-sets.js';
import { holdsTerms, validateTerms } from './terms.js';
import { validateDocumentTypes, type DocumentType } from './document-types.js';
import { validateLinkSchemes, type LinkSchemes } from './link-schemes.js';
import { isSafeRelativePath } from './paths.js';
import { validateRecordTypes, type RecordType } from './record-types.js';

export { isSafeRelativePath };

export type FieldType = 'string' | 'list';

export interface FieldDeclaration {
  readonly type: FieldType;
  readonly required: boolean;
  readonly label?: string;
}

export interface ProjectDefaults {
  readonly classification?: string;
  readonly authors?: readonly string[];
  /** The page template of documents that do not select one. */
  readonly pageTemplate?: string;
}

/**
 * An entry of the outline of a project (ADR 0072): a document by its path, or a group with a title
 * that holds more entries. A group has no file; it only gives the documents a place.
 */
export type OutlineEntry =
  | { readonly kind: 'document'; readonly path: string }
  | { readonly kind: 'group'; readonly title: string; readonly items: readonly OutlineEntry[] };

/** The paths of the documents of an outline, in order, groups left out. */
export function outlinePaths(entries: readonly OutlineEntry[]): readonly string[] {
  return entries.flatMap((entry) =>
    entry.kind === 'document' ? [entry.path] : outlinePaths(entry.items),
  );
}

/**
 * How an exported DOCX is protected (ADR 0085): `none` leaves it open, so that Word for the web can
 * comment on it; `comments` lets a reviewer only comment, in Word on the desktop.
 */
export type ReviewProtection = 'comments' | 'none';
export const REVIEW_PROTECTIONS: readonly ReviewProtection[] = ['comments', 'none'];
/** The protection of a project that does not set one (ADR 0210). */
export const DEFAULT_REVIEW_PROTECTION: ReviewProtection = 'none';

export interface ProjectSettings {
  readonly linkSchemes?: LinkSchemes;
  /** Absent means `DEFAULT_REVIEW_PROTECTION`. */
  readonly reviewProtection?: ReviewProtection;
  /**
   * The address of the review folder in SharePoint, `review-folder` (ADR 0211): opened when asked,
   * never fetched. Where the folder is on a computer is not in the project.
   */
  readonly reviewFolder?: string;
  readonly title?: string;
  /** Path of the stylesheet, relative to the project root. */
  readonly stylesheet: string;
  readonly defaults: ProjectDefaults;
  /** Undefined when the project declares nothing, in which case any field is accepted. */
  readonly fields: ReadonlyMap<string, FieldDeclaration> | undefined;
  /** The documents in order, with groups. Absent when not declared: all documents, by path. */
  readonly documents?: readonly OutlineEntry[];
  /** The record types, `record-types` (ADR 0108), in the order they are declared. */
  readonly recordTypes?: readonly RecordType[];
  /** The catalogue, `data` (ADR 0108), in the order it is declared. */
  readonly data?: readonly DataSetEntry[];
  /** The document types, `document-types` (ADR 0109), in the order they are declared. */
  readonly documentTypes?: readonly DocumentType[];
  /** The levels the project sets for checks, `checks` (ADR 0110), by code. */
  readonly checks?: ReadonlyMap<string, CheckLevel>;
  /** The set of the catalogue that holds the project's terms, `terms` (ADR 0158). */
  readonly terms?: string;
}

/** Names that belong to the hardcoded metadata and cannot be declared as custom fields. */
export const HARDCODED_FIELD_NAMES: readonly string[] = [
  'keimeno-format',
  'title',
  'authors',
  'classification',
  'reviews',
  'page-template',
  'type',
  'holds',
];

/** The metadata a document effectively has: its own values, then the project's defaults. */
export function applyDefaults(
  settings: Pick<ProjectSettings, 'defaults'>,
  meta: DocumentMeta,
): DocumentMeta {
  const classification = meta.classification ?? settings.defaults.classification;
  const authors = meta.authors ?? settings.defaults.authors;
  const pageTemplate = meta.fields['page-template'] ?? settings.defaults.pageTemplate;
  return {
    ...meta,
    ...(classification !== undefined ? { classification } : {}),
    ...(authors !== undefined ? { authors } : {}),
    fields: {
      ...meta.fields,
      ...(pageTemplate !== undefined ? { 'page-template': pageTemplate } : {}),
    },
  };
}

function isEmpty(value: MetaValue): boolean {
  return typeof value === 'string' ? value === '' : value.length === 0;
}

/** Checks a document's custom metadata fields against the declarations of the project. */
export function validateMetadata(
  meta: DocumentMeta,
  settings: Pick<ProjectSettings, 'fields' | 'documentTypes' | 'recordTypes'>,
): readonly Diagnostic[] {
  const declared = settings.fields;
  if (declared === undefined) return [];
  const diagnostics: Diagnostic[] = [];
  const report = (
    severity: Diagnostic['severity'],
    code: string,
    message: string,
    name: string,
  ): void => {
    diagnostics.push({ severity, code, message, path: name });
  };

  for (const [name, declaration] of declared) {
    const value = Object.hasOwn(meta.fields, name) ? meta.fields[name] : undefined;
    if (value === undefined || isEmpty(value)) {
      // A review document and a terms document are never built, so the fields a publication needs
      // do not apply (ADR 0084, ADR 0159).
      if (declaration.required && meta.reviews === undefined && !holdsTerms(meta)) {
        report('error', 'missing-field', `The field "${name}" is required.`, name);
      }
      continue;
    }
    const actual = typeof value === 'string' ? 'string' : 'list';
    if (actual !== declaration.type) {
      report(
        'error',
        'field-type-mismatch',
        `The field "${name}" must be a ${declaration.type}, not a ${actual}.`,
        name,
      );
    }
  }
  // The fields of a document type's record are declared by the type (ADR 0109); the project
  // checks their values with the other records of the type.
  const documentType = settings.documentTypes?.find((type) => type.name === meta.type);
  const recordFields = new Set(
    settings.recordTypes
      ?.find((type) => type.name === documentType?.record)
      ?.fields.map((field) => field.name) ?? [],
  );
  for (const name of Object.keys(meta.fields)) {
    if (
      !declared.has(name) &&
      !HARDCODED_FIELD_NAMES.includes(name) &&
      !recordFields.has(name) &&
      // A document's own version, which a build shows in place of the one from Git (ADR 0153).
      name !== 'version'
    ) {
      report(
        'warning',
        'undeclared-field',
        `The field "${name}" is not declared by the project.`,
        name,
      );
    }
  }
  return diagnostics;
}

/** Checks everything about the project settings that does not depend on how they were written. */
export function validateProjectSettings(settings: ProjectSettings): readonly Diagnostic[] {
  const recordTypes = settings.recordTypes ?? [];
  const diagnostics: Diagnostic[] = [
    ...validateLinkSchemes(settings.linkSchemes ?? {}),
    ...validateRecordTypes(recordTypes),
    ...validateCatalogue(settings.data ?? [], recordTypes, settings.documentTypes ?? []),
    ...validateDocumentTypes(settings.documentTypes ?? [], recordTypes, settings.fields),
    ...validateTerms(settings.terms, settings.data ?? [], recordTypes),
  ];
  if (!isSafeRelativePath(settings.stylesheet)) {
    diagnostics.push({
      severity: 'error',
      code: 'invalid-path',
      message: `"${settings.stylesheet}" must be a relative path with "/" separators and no "..".`,
      path: 'stylesheet',
    });
  }
  for (const name of settings.fields?.keys() ?? []) {
    if (HARDCODED_FIELD_NAMES.includes(name)) {
      diagnostics.push({
        severity: 'error',
        code: 'reserved-field-name',
        message: `"${name}" is a built-in field and cannot be declared.`,
        path: `metadata-fields.${name}`,
      });
    }
  }
  const listed = new Set<string>();
  for (const path of outlinePaths(settings.documents ?? [])) {
    if (!isSafeRelativePath(path)) {
      diagnostics.push({
        severity: 'error',
        code: 'invalid-path',
        message: `"${path}" must be a relative path with "/" separators and no "..".`,
        path: 'documents',
      });
    } else if (listed.has(path)) {
      diagnostics.push({
        severity: 'error',
        code: 'duplicate-document',
        message: `The document "${path}" is listed more than once.`,
        path: 'documents',
      });
    }
    listed.add(path);
  }
  return diagnostics;
}
