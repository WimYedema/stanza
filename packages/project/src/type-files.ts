/**
 * Record types in files of their own (ADR 0151): `types/<name>.yaml` next to `keimeno.yaml`, read in
 * the order of their names and given to the project file, whose problems about them are moved to
 * their files.
 */
import type { Diagnostic, RecordType } from '@stanza/core';
import {
  newerFormatIn,
  parseProject,
  parseRecordTypeFile,
  type ProjectParseResult,
} from '@stanza/format';
import type { ProjectDiagnostic } from './diagnostics.js';
import { PROJECT_FILE } from './files.js';
import type { ProjectStorage } from './storage.js';

/** The folder of the record types in files of their own. */
export const TYPES_FOLDER = 'types';

const SUFFIX = '.yaml';

/** The file of a record type of its own. */
export const typeFilePath = (name: string): string => `${TYPES_FOLDER}/${name}${SUFFIX}`;

/** The record types of `types/`, by the order of their names, with the problems of their files. */
export interface TypeFiles {
  readonly types: readonly RecordType[];
  /** The file of each type read, by its name. */
  readonly files: ReadonlyMap<string, string>;
  readonly diagnostics: readonly ProjectDiagnostic[];
}

/** Reads the record types of `types/`; a project without the folder has none. */
export async function readTypeFiles(storage: ProjectStorage): Promise<TypeFiles> {
  let names: string[];
  try {
    names = (await storage.list(TYPES_FOLDER))
      .filter((entry) => !entry.directory && entry.name.endsWith(SUFFIX))
      .map((entry) => entry.name.slice(0, -SUFFIX.length))
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  } catch {
    return { types: [], files: new Map(), diagnostics: [] };
  }
  const types: RecordType[] = [];
  const files = new Map<string, string>();
  const diagnostics: ProjectDiagnostic[] = [];
  for (const name of names) {
    const file = typeFilePath(name);
    let text: string;
    try {
      text = await storage.readText(file);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      diagnostics.push({
        file,
        severity: 'error',
        code: 'file-unreadable',
        message: `Cannot read the file: ${reason}`,
      });
      continue;
    }
    const read = parseRecordTypeFile(name, text);
    diagnostics.push(...read.diagnostics.map((diagnostic) => ({ ...diagnostic, file })));
    if (read.type !== undefined) {
      types.push(read.type);
      files.set(name, file);
    }
  }
  return { types, files, diagnostics };
}

/**
 * The place of a problem of the project file: in the file of a type of its own when its path is
 * in that type, which the project file does not have.
 */
function placed(
  diagnostic: Diagnostic,
  files: ReadonlyMap<string, string>,
  twice: ReadonlySet<string>,
): ProjectDiagnostic {
  const match = /^record-types\.([^.]+)(?:\.(.*))?$/u.exec(diagnostic.path ?? '');
  const name = match?.[1];
  const file = name === undefined || twice.has(name) ? undefined : files.get(name);
  if (file === undefined) return { ...diagnostic, file: PROJECT_FILE };
  const inner = match?.[2];
  const moved: Diagnostic = {
    severity: diagnostic.severity,
    code: diagnostic.code,
    message: diagnostic.message,
    ...(inner === undefined ? {} : { path: inner }),
  };
  return { ...moved, file };
}

/** The project file read with the record types of `types/`, and the problems of both. */
export interface ProjectWithTypes {
  readonly project: ProjectParseResult;
  readonly typeFiles: TypeFiles;
  /** The problems of the project file and of the type files, each in its file. */
  readonly diagnostics: readonly ProjectDiagnostic[];
}

/**
 * Reads the project file with the record types of `types/` (ADR 0151). A type in both places is
 * an error at both; the problems of the meaning of a type of its own are in its file.
 */
export async function parseProjectWithTypes(
  storage: ProjectStorage,
  text: string,
): Promise<ProjectWithTypes> {
  const typeFiles = await readTypeFiles(storage);
  const project = parseProject(text, { types: typeFiles.types });
  // The number of the project file counts for its types too (ADR 0209).
  const newer = newerFormatIn(project.diagnostics);
  if (newer !== undefined) {
    return { project, typeFiles, diagnostics: [{ ...newer, file: PROJECT_FILE }] };
  }
  const twice = new Set(
    project.diagnostics
      .filter((diagnostic) => diagnostic.code === 'duplicate-record-type')
      .map((diagnostic) => diagnostic.path?.slice('record-types.'.length) ?? ''),
  );
  const diagnostics: ProjectDiagnostic[] = [
    ...typeFiles.diagnostics,
    ...[...twice].flatMap((name): ProjectDiagnostic[] => {
      const file = typeFiles.files.get(name);
      return file === undefined
        ? []
        : [
            {
              file,
              severity: 'error',
              code: 'duplicate-record-type',
              message: `The record type "${name}" is also in ${PROJECT_FILE}; a type is in one place.`,
            },
          ];
    }),
    ...project.diagnostics.map((diagnostic) => placed(diagnostic, typeFiles.files, twice)),
  ];
  return { project, typeFiles, diagnostics };
}
