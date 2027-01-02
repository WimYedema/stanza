/**
 * Edits of the data of a project over its files (ADR 0151): the steps about a record type in a file
 * of its own change that file, a new record type is a new file, and the other steps change
 * `keimeno.yaml`, each checked with the others.
 */
import type { RecordType } from '@stanza/core';
import { parseRecordTypeFile } from './data-settings.js';
import {
  editProjectDataSteps,
  editRecordTypeFile,
  recordTypeFileText,
  type DataEditFailure,
  type DataPart,
  type DataStep,
  type DataValue,
} from './edit-project-data.js';
import { newerFormatIn } from './newer-format.js';
import { parseProject } from './project.js';

/** The text of `keimeno.yaml` and of the files of `types/`, by the name of their type. */
export interface ProjectFiles {
  readonly project: string;
  readonly types: ReadonlyMap<string, string>;
}

/** What changed: the new text of `keimeno.yaml`, and of each type file changed or made. */
export type ProjectFilesEdit =
  | {
      readonly ok: true;
      readonly project: string;
      /** The type files changed or made, by the name of their type, with their new text. */
      readonly types: ReadonlyMap<string, string>;
      /** The names of the type files made. */
      readonly created: ReadonlySet<string>;
    }
  | DataEditFailure;

/** The record type a part is in, for the parts that are in one. */
function typeOf(part: DataPart): string | undefined {
  switch (part.part) {
    case 'record-type':
    case 'field':
    case 'choice-value':
      return part.recordType;
    default:
      return undefined;
  }
}

const isMapping = (value: DataValue | undefined): value is { readonly [key: string]: DataValue } =>
  typeof value === 'object' && !Array.isArray(value);

const readTypes = (texts: ReadonlyMap<string, string>): RecordType[] =>
  [...texts].flatMap(([name, text]) => {
    const { type } = parseRecordTypeFile(name, text);
    return type === undefined ? [] : [type];
  });

/**
 * Makes the steps over the files of a project, as {@link editProjectDataSteps} makes them in
 * `keimeno.yaml` alone: a step about a record type that is in a file of its own changes that file;
 * a record type that is added is written to a file of its own (ADR 0151); the other steps change
 * `keimeno.yaml`. Nothing is changed when one of them is refused.
 */
export function editProjectFiles(
  files: ProjectFiles,
  steps: readonly DataStep[],
): ProjectFilesEdit {
  const current = parseProject(files.project);
  // The number of `keimeno.yaml` counts for the types in files of their own too (ADR 0209).
  const newer = newerFormatIn(current.diagnostics);
  if (newer !== undefined) return { ok: false, code: 'invalid-project', message: newer.message };
  const own = new Set((current.settings.recordTypes ?? []).map((t) => t.name));
  const texts = new Map(files.types);
  const changed = new Map<string, DataStep[]>();
  const created = new Set<string>();
  const projectSteps: DataStep[] = [];
  for (const step of steps) {
    const name = typeOf(step.part);
    if (name === undefined || own.has(name)) {
      projectSteps.push(step);
    } else if (step.part.part === 'record-type' && step.change.kind === 'add') {
      if (texts.has(name)) {
        return {
          ok: false,
          code: 'exists',
          message: `The record type "${name}" is there already.`,
        };
      }
      if (!isMapping(step.change.value)) {
        return { ok: false, code: 'invalid-value', message: 'A record type is a mapping.' };
      }
      const text = recordTypeFileText(name, step.change.value);
      const [problem] = parseRecordTypeFile(name, text).diagnostics;
      if (problem !== undefined) {
        const where = problem.path === undefined ? '' : ` [${problem.path}]`;
        return {
          ok: false,
          code: 'invalid-result',
          message: `The record type "${name}" would be invalid: ${problem.message}${where}`,
        };
      }
      texts.set(name, text);
      created.add(name);
    } else if (texts.has(name)) {
      changed.set(name, [...(changed.get(name) ?? []), step]);
    } else {
      projectSteps.push(step);
    }
  }
  const context = parseProject(files.project, { types: readTypes(texts) }).settings;
  for (const [name, typeSteps] of changed) {
    const edit = editRecordTypeFile(texts.get(name) ?? '', name, typeSteps, context);
    if (!edit.ok) return edit;
    texts.set(name, edit.text);
  }
  const project = editProjectDataSteps(files.project, projectSteps, { types: readTypes(texts) });
  if (!project.ok) return project;
  const types = new Map(
    [...texts].filter(([name, text]) => created.has(name) || files.types.get(name) !== text),
  );
  return { ok: true, project: project.text, types, created };
}
