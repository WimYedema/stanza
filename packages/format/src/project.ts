import {
  CHECK_LEVELS,
  DIAGNOSTIC_CODES,
  REVIEW_PROTECTIONS,
  isCheck,
  isCheckLevel,
  validateProjectSettings,
  type CheckLevel,
  type Diagnostic,
  type FieldDeclaration,
  type FieldType,
  type OutlineEntry,
  type ProjectDefaults,
  type ProjectSettings,
  type LinkSchemes,
  type RecordType,
  type ReviewProtection,
} from '@stanza/core';
import {
  KEBAB_CASE,
  asMap,
  checkKeys,
  describe,
  isNonEmptyStringList,
  join,
  readBoolean,
  readFormatVersion,
  reportLegacyFormat,
  reportNewerFormat,
  readString,
  readYamlRoot,
  type Data,
  type Mutable,
  type Report,
} from './yaml-decode.js';
import { PROJECT_FORMAT_VERSION } from './front-matter.js';
import { readCatalogue, readRecordTypes } from './data-settings.js';
import { readDocumentTypes } from './document-type-settings.js';

export interface ProjectParseResult {
  readonly settings: ProjectSettings;
  readonly diagnostics: readonly Diagnostic[];
  /** The `keimeno-format` value found in the file, when there was one. */
  readonly formatVersion: number | undefined;
}

const EMPTY: ProjectSettings = { stylesheet: '', defaults: {}, fields: undefined };
const FIELD_TYPES: readonly string[] = ['string', 'list'];

function readDefaults(data: Data, report: Report): ProjectDefaults {
  const raw = data['defaults'];
  if (raw === undefined) return {};
  const map = asMap(raw, 'defaults', report);
  if (map === undefined) return {};
  checkKeys(map, ['classification', 'authors', 'page-template'], 'defaults', report);
  const result: Mutable<ProjectDefaults> = {};
  const classification = readString(map, 'classification', 'defaults', report);
  if (classification !== undefined) result.classification = classification;
  const pageTemplate = readString(map, 'page-template', 'defaults', report);
  if (pageTemplate !== undefined) result.pageTemplate = pageTemplate;
  const authors = map['authors'];
  if (authors !== undefined) {
    if (isNonEmptyStringList(authors)) result.authors = authors;
    else {
      report(
        'invalid-type',
        `Expected a non-empty list of names, found ${describe(authors)}.`,
        'defaults.authors',
      );
    }
  }
  return result;
}

function readField(map: Data, path: string, report: Report): FieldDeclaration | undefined {
  checkKeys(map, ['type', 'required', 'label'], path, report);
  const type = map['type'];
  let fieldType: FieldType | undefined;
  if (typeof type === 'string' && FIELD_TYPES.includes(type)) {
    fieldType = type as FieldType;
  } else {
    report('invalid-value', 'Expected the type "string" or "list".', join(path, 'type'));
  }
  const required = readBoolean(map, 'required', path, report);
  const label = readString(map, 'label', path, report);
  if (fieldType === undefined) return undefined;
  return {
    type: fieldType,
    required: required ?? false,
    ...(label !== undefined ? { label } : {}),
  };
}

function readFields(data: Data, report: Report): ReadonlyMap<string, FieldDeclaration> | undefined {
  const raw = data['metadata-fields'];
  if (raw === undefined) return undefined;
  const map = asMap(raw, 'metadata-fields', report);
  if (map === undefined) return undefined;
  const fields = new Map<string, FieldDeclaration>();
  for (const [name, value] of Object.entries(map)) {
    const path = join('metadata-fields', name);
    if (!KEBAB_CASE.test(name)) {
      report('invalid-value', `"${name}" is not a kebab-case field name.`, path);
      continue;
    }
    const declaration = asMap(value, path, report);
    if (declaration === undefined) continue;
    const field = readField(declaration, path, report);
    if (field !== undefined) fields.set(name, field);
  }
  return fields;
}

/** The list of `documents`: a path, or a mapping with a `group` title and its `items`. */
function readOutline(
  raw: unknown,
  path: string,
  report: Report,
): readonly OutlineEntry[] | undefined {
  if (!Array.isArray(raw)) {
    report('invalid-type', `Expected a list, found ${describe(raw)}.`, path);
    return undefined;
  }
  const entries: OutlineEntry[] = [];
  (raw as unknown[]).forEach((item, index) => {
    const at = `${path}[${String(index)}]`;
    if (typeof item === 'string') {
      entries.push({ kind: 'document', path: item });
      return;
    }
    const map = asMap(item, at, report);
    if (map === undefined) return;
    checkKeys(map, ['group', 'items'], at, report);
    const title = readString(map, 'group', at, report);
    if (map['group'] === undefined) {
      report('missing-property', 'A group needs a "group" title.', at);
    } else if (title !== undefined && title.trim() === '') {
      report('invalid-value', 'The title of a group cannot be empty.', join(at, 'group'));
    }
    const items =
      map['items'] === undefined ? [] : readOutline(map['items'], join(at, 'items'), report);
    if (title !== undefined && items !== undefined) entries.push({ kind: 'group', title, items });
  });
  return entries;
}

function readDocuments(data: Data, report: Report): readonly OutlineEntry[] | undefined {
  const raw = data['documents'];
  return raw === undefined ? undefined : readOutline(raw, 'documents', report);
}

function readLinkSchemes(data: Data, report: Report): LinkSchemes | undefined {
  if (data['link-schemes'] === undefined) return undefined;
  const map = asMap(data['link-schemes'], 'link-schemes', report);
  if (map === undefined) return undefined;
  const entries: [string, string][] = [];
  for (const name of Object.keys(map)) {
    const value = readString(map, name, 'link-schemes', report);
    if (value !== undefined) entries.push([name, value]);
  }
  return Object.fromEntries(entries);
}

/** The protection of exported files (ADR 0085): `comments` or `none`. */
function readReviewProtection(data: Data, report: Report): ReviewProtection | undefined {
  const value = readString(data, 'review-protection', '', report);
  if (value === undefined) return undefined;
  if ((REVIEW_PROTECTIONS as readonly string[]).includes(value)) return value as ReviewProtection;
  report(
    'invalid-review-protection',
    '"review-protection" must be "none" (reviewers can comment in Word for the web too) or "comments" (they can only comment, in Word on the desktop).',
    'review-protection',
  );
  return undefined;
}

/** Whether a text is the address of a review folder (ADR 0211): an `https` address. */
export const isReviewFolderLink = (value: string): boolean =>
  /^https:\/\/[^\s/?#@]+([/?#]\S*)?$/i.test(value);

/** The address of the review folder, `review-folder` (ADR 0211). */
function readReviewFolder(data: Data, report: Report): string | undefined {
  const value = readString(data, 'review-folder', '', report);
  if (value === undefined || isReviewFolderLink(value)) return value;
  report(
    'invalid-review-folder',
    '"review-folder" must be the address of the folder in the browser, starting with "https://". Its place on a computer is not in the project.',
    'review-folder',
  );
  return undefined;
}

/** The levels of checks, `checks` (ADR 0110): a code of a check and one of the four levels. */
function readChecks(data: Data, report: Report): ReadonlyMap<string, CheckLevel> | undefined {
  if (data['checks'] === undefined) return undefined;
  const map = asMap(data['checks'], 'checks', report);
  if (map === undefined) return undefined;
  const levels = new Map<string, CheckLevel>();
  for (const [code, level] of Object.entries(map)) {
    const path = join('checks', code);
    if (!isCheck(code)) {
      report(
        'invalid-check',
        DIAGNOSTIC_CODES.has(code)
          ? `${code} is a problem of reading, whose level cannot be changed.`
          : `${code} is no code of Stanza.`,
        path,
      );
    } else if (!isCheckLevel(level)) {
      report(
        'invalid-check',
        `The level of ${code} must be one of ${CHECK_LEVELS.join(', ')}; found ${typeof level === 'string' ? `"${level}"` : describe(level)}.`,
        path,
      );
    } else levels.set(code, level);
  }
  return levels;
}

/** The record types of the project file, then those of their own files that it does not have. */
function withTypeFiles(
  own: readonly RecordType[] | undefined,
  files: readonly RecordType[],
  report: Report,
): readonly RecordType[] | undefined {
  if (files.length === 0) return own;
  const names = new Set((own ?? []).map((type) => type.name));
  for (const type of files) {
    if (names.has(type.name)) {
      report(
        'duplicate-record-type',
        `The record type "${type.name}" is also in types/${type.name}.yaml; a type is in one place.`,
        join('record-types', type.name),
      );
    }
  }
  return [...(own ?? []), ...files.filter((type) => !names.has(type.name))];
}

/** What a project file is read with, from outside it. */
export interface ProjectParseOptions {
  /**
   * The record types in files of their own (ADR 0151), in the order of their names. They follow
   * those of `record-types`; one with the name of a type there is left out, and reported.
   */
  readonly types?: readonly RecordType[];
}

/**
 * Reads a project file. Problems in the file are reported and the rest is still read. The record
 * types in files of their own are needed for the meaning of the rest, such as a set of their type.
 */
export function parseProject(
  source: string,
  options: ProjectParseOptions = {},
): ProjectParseResult {
  const diagnostics: Diagnostic[] = [];
  const report: Report = (code, message, path) => {
    diagnostics.push({ severity: 'error', code, message, path });
  };

  const data = readYamlRoot(source, diagnostics);
  if (data === undefined) return { settings: EMPTY, diagnostics, formatVersion: undefined };
  if (reportLegacyFormat(data, report) || reportNewerFormat(data, PROJECT_FORMAT_VERSION, report)) {
    return { settings: EMPTY, diagnostics, formatVersion: undefined };
  }

  checkKeys(
    data,
    [
      'keimeno-format',
      'title',
      'stylesheet',
      'defaults',
      'metadata-fields',
      'documents',
      'link-schemes',
      'review-protection',
      'review-folder',
      'record-types',
      'data',
      'document-types',
      'checks',
      'terms',
    ],
    '',
    report,
  );
  const formatVersion = readFormatVersion(data, report);

  const title = readString(data, 'title', '', report);
  const stylesheet = readString(data, 'stylesheet', '', report);
  if (data['stylesheet'] === undefined) {
    report('missing-property', 'The project file must name its "stylesheet".', 'stylesheet');
  }
  const documents = readDocuments(data, report);
  const linkSchemes = readLinkSchemes(data, report);
  const reviewProtection = readReviewProtection(data, report);
  const reviewFolder = readReviewFolder(data, report);
  const recordTypes = withTypeFiles(readRecordTypes(data, report), options.types ?? [], report);
  const catalogue = readCatalogue(data, report);
  const documentTypes = readDocumentTypes(data, report);
  const checks = readChecks(data, report);
  // The set that holds the terms of the project (ADR 0158).
  const terms = readString(data, 'terms', '', report);
  const settings: ProjectSettings = {
    ...(title !== undefined ? { title } : {}),
    stylesheet: stylesheet ?? '',
    defaults: readDefaults(data, report),
    fields: readFields(data, report),
    ...(documents !== undefined ? { documents } : {}),
    ...(linkSchemes !== undefined ? { linkSchemes } : {}),
    ...(reviewProtection !== undefined ? { reviewProtection } : {}),
    ...(reviewFolder !== undefined ? { reviewFolder } : {}),
    ...(recordTypes !== undefined ? { recordTypes } : {}),
    ...(catalogue !== undefined ? { data: catalogue } : {}),
    ...(documentTypes !== undefined ? { documentTypes } : {}),
    ...(checks !== undefined ? { checks } : {}),
    ...(terms !== undefined ? { terms } : {}),
  };

  // The meaning of the settings is only checked once they have been read without errors.
  const semantic = diagnostics.length === 0 ? validateProjectSettings(settings) : [];
  return { settings, diagnostics: [...diagnostics, ...semantic], formatVersion };
}
