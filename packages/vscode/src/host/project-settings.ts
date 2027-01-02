/**
 * The settings of the project in the data editor (ADR 0215): what its view Project shows, the edits
 * of `keimeno.yaml` that a change makes, and what a change does to the documents before it is kept.
 */
import { posix } from 'node:path';
import { defaultLabel, type ProjectSettings } from '@stanza/core';
import type { DataStep, DataValue } from '@stanza/format';
import type { LoadedProject, ProjectStorage } from '@stanza/project';
import type { SectionEffectView } from '../shared/data-protocol.js';
import type { ProjectChange, ProjectView, PropertyDraft } from '../shared/project-settings.js';

/** The stylesheets beside the one of the project, by their path, that one first when it is alone. */
export async function stylesheetsOf(
  storage: ProjectStorage,
  current: string,
): Promise<readonly string[]> {
  const folder = posix.dirname(current) === '.' ? '' : posix.dirname(current);
  const entries = await storage.list(folder).catch(() => []);
  const paths = entries
    .filter((entry) => !entry.directory && /\.ya?ml$/.test(entry.name))
    .map((entry) => posix.join(folder, entry.name));
  const found = await Promise.all(
    paths.map(async (path) => {
      const text = await storage.readText(path).catch(() => '');
      return /^paragraph-styles:/m.test(text) ? [path] : [];
    }),
  );
  return [...new Set([current, ...found.flat()])].sort();
}

export function projectView(
  project: LoadedProject,
  settings: ProjectSettings,
  stylesheets: readonly string[],
): ProjectView {
  const { defaults, title, reviewFolder } = settings;
  const { classification, pageTemplate } = defaults;
  const having = (name: string): number =>
    project.documents.filter(({ document }) => {
      const value = Object.hasOwn(document.meta.fields, name)
        ? document.meta.fields[name]
        : undefined;
      return value !== undefined && value.length > 0;
    }).length;
  return {
    ...(title !== undefined ? { title } : {}),
    stylesheet: settings.stylesheet,
    stylesheets,
    authors: defaults.authors ?? [],
    ...(classification !== undefined ? { classification } : {}),
    ...(pageTemplate !== undefined ? { pageTemplate } : {}),
    pageTemplates: [...(project.stylesheet?.pageTemplates.keys() ?? [])],
    ...(reviewFolder !== undefined ? { reviewFolder } : {}),
    commentsOnly: settings.reviewProtection === 'comments',
    properties: [...(settings.fields ?? [])].map(([name, field]) => ({
      name,
      label: field.label ?? defaultLabel(name),
      type: field.type,
      required: field.required,
      documents: having(name),
    })),
    declares: settings.fields !== undefined,
    links: Object.entries(settings.linkSchemes ?? {}).map(([name, address]) => ({ name, address })),
    documents: project.documents.length,
    checks: settings.checks?.size ?? 0,
    ordered: settings.documents !== undefined,
  };
}

/** The declaration of a property, with its label only when it is not the one its name gives. */
function declaration(draft: PropertyDraft): DataValue {
  const label = draft.label.trim();
  return {
    type: draft.type,
    ...(label !== '' && label !== defaultLabel(draft.name) ? { label } : {}),
    ...(draft.required ? { required: true } : {}),
  };
}

/** The edits of `keimeno.yaml` that make the change, as one. */
export function projectSteps(change: ProjectChange): DataStep[] {
  if (change.kind === 'setting') {
    const part = { part: 'setting', setting: change.setting } as const;
    return [
      {
        part,
        change:
          change.value === undefined ? { kind: 'remove' } : { kind: 'set', value: change.value },
      },
    ];
  }
  const partOf = (name: string): DataStep['part'] =>
    change.kind === 'property'
      ? { part: 'metadata-field', field: name }
      : { part: 'link-scheme', scheme: name };
  const { name, draft } = change;
  if (draft === undefined) {
    return name === undefined ? [] : [{ part: partOf(name), change: { kind: 'remove' } }];
  }
  const value = 'address' in draft ? draft.address : declaration(draft);
  const part = partOf(draft.name);
  if (name === undefined) return [{ part, change: { kind: 'add', value } }];
  return [
    ...(name === draft.name
      ? []
      : [{ part: partOf(name), change: { kind: 'rename', name: draft.name } } as const]),
    { part, change: { kind: 'set', value } },
  ];
}

/** Why an edit was refused, at the field it is about: without the file and the place in it. */
export const reasonAtField = (message: string): string =>
  message.replace(/^The change would make \S+ invalid: /, '').replace(/ \[[^\]]*\]$/, '');

/** The problems of each document that are shown, by what they say and where. */
function problemsOf(project: LoadedProject): ReadonlyMap<string, ReadonlyMap<string, string>> {
  const documents = new Map(project.documents.map(({ path }) => [path, new Map<string, string>()]));
  for (const { file, code, path, message } of project.diagnostics) {
    documents.get(file)?.set(JSON.stringify([code, path, message]), message);
  }
  return documents;
}

/** What the change does to the documents: those that get a problem, and those that lose theirs. */
export function projectEffect(before: LoadedProject, after: LoadedProject): SectionEffectView {
  // Without its stylesheet no document can be read, which would seem to solve every problem.
  const failed = after.diagnostics.find(({ severity }) => severity === 'error');
  if (after.settings === undefined || after.stylesheet === undefined) {
    return { breaks: [], fits: [], refused: failed?.message ?? 'The project could not be read.' };
  }
  const now = problemsOf(before);
  const then = problemsOf(after);
  const breaks: { path: string; problems: readonly string[] }[] = [];
  const fits: string[] = [];
  for (const [path, problems] of then) {
    const known = now.get(path) ?? new Map<string, string>();
    const added = [...problems].filter(([key]) => !known.has(key)).map(([, message]) => message);
    if (added.length > 0) breaks.push({ path, problems: [...new Set(added)] });
    else if (known.size > 0 && problems.size === 0) fits.push(path);
  }
  return { breaks, fits };
}
