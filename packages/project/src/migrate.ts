import {
  isLegacyYaml,
  migrateLegacyDocument,
  migrateLegacyYaml,
  parseProject,
} from '@stanza/format';
import { BASELINE_FILE } from '@stanza/core';
import { hasErrors, inFile, type ProjectDiagnostic } from './diagnostics.js';
import { DOCUMENT_SUFFIX, PROJECT_FILE, findDocuments } from './files.js';
import type { ProjectStorage } from './storage.js';

/**
 * The names of a project from before the format was named Keimeno, the latest first: Stanza (ADR
 * 0208) and Phrase (ADR 0083).
 */
export const LEGACY_PROJECT_FILES: readonly string[] = ['stanza.yaml', 'phrase.yaml'];
export const LEGACY_DOCUMENT_SUFFIXES: readonly string[] = ['.stanza.md', '.phrase.md'];
const LEGACY_BASELINE_FILE = 'stanza-baseline.yaml';

/** One file of the migration: written at `to` with `text`, and removed at `from` when they differ. */
export interface MigrationStep {
  readonly from: string;
  readonly to: string;
  readonly text: string;
  /** How many places in the text changed. */
  readonly changes: number;
}

export interface MigrationPlan {
  /**
   * The project file first, then the other YAML files, then the documents by path. Empty on errors.
   */
  readonly steps: readonly MigrationStep[];
  readonly diagnostics: readonly ProjectDiagnostic[];
  /** Things the migration leaves to the author, one sentence each. */
  readonly notes: readonly string[];
  /** True when the project is already in the Keimeno format, with no older document in it. */
  readonly alreadyMigrated: boolean;
}

const AGENT_FILE = 'AGENTS.md';
/** What only the old files are called, in a file of the author that the migration leaves alone. */
const OLD_NAMES = /phrase|stanza\.yaml|\.stanza\.md|stanza-format|<!-- stanza:/i;

async function tryRead(storage: ProjectStorage, path: string): Promise<string | undefined> {
  try {
    return await storage.readText(path);
  } catch {
    return undefined;
  }
}

/** The path of a document by its name in the Keimeno format; an old name gets the new ending. */
export function currentDocumentPath(path: string): string {
  const old = LEGACY_DOCUMENT_SUFFIXES.find((suffix) => path.endsWith(suffix));
  return old === undefined ? path : `${path.slice(0, -old.length)}${DOCUMENT_SUFFIX}`;
}

const unreadable = (file: string, message: string): ProjectDiagnostic => ({
  file,
  severity: 'error',
  code: 'file-unreadable',
  message,
});
const taken = (file: string, message: string): ProjectDiagnostic => ({
  file,
  severity: 'error',
  code: 'migrate-target-exists',
  message,
});

/**
 * Whether the text of a file with the name of a project file is one: only a project names its
 * stylesheet. A stylesheet can have that name too, as `styles/stanza.yaml`.
 */
export const isProjectText = (text: string): boolean => /^stylesheet:/m.test(text);

/** Tells the files of this project from those of a project in a folder below it. */
async function ownFiles(
  storage: ProjectStorage,
  yaml: readonly string[],
): Promise<(path: string) => boolean> {
  const names = [PROJECT_FILE, ...LEGACY_PROJECT_FILES];
  const folders: string[] = [];
  for (const path of yaml) {
    const slash = path.lastIndexOf('/');
    if (slash <= 0 || !names.includes(path.slice(slash + 1))) continue;
    if (isProjectText((await tryRead(storage, path)) ?? '')) folders.push(path.slice(0, slash + 1));
  }
  return (path) => !folders.some((folder) => path.startsWith(folder));
}

/** The step of the project file, or why there is none. */
async function projectStep(
  storage: ProjectStorage,
  from: string,
): Promise<{ step?: MigrationStep; diagnostics: readonly ProjectDiagnostic[] }> {
  const project = migrateLegacyYaml((await tryRead(storage, from)) ?? '');
  const parsed = parseProject(project.text);
  const diagnostics = inFile(from, parsed.diagnostics);
  if (hasErrors(parsed.diagnostics)) return { diagnostics };
  const { stylesheet } = parsed.settings;
  if ((await tryRead(storage, stylesheet)) === undefined) {
    return {
      diagnostics: [
        ...diagnostics,
        unreadable(stylesheet, `The stylesheet named in ${from} cannot be read.`),
      ],
    };
  }
  return { step: { from, to: PROJECT_FILE, ...project }, diagnostics };
}

/**
 * The steps of the other YAML files of the project: those with an old format key, such as
 * stylesheets.
 */
async function yamlSteps(
  storage: ProjectStorage,
  paths: readonly string[],
): Promise<readonly MigrationStep[]> {
  const steps: MigrationStep[] = [];
  for (const path of paths) {
    const text = await tryRead(storage, path);
    if (text === undefined || !isLegacyYaml(text)) continue;
    steps.push({ from: path, to: path, ...migrateLegacyYaml(text) });
  }
  return steps;
}

/**
 * Plans the migration of a project of Stanza or Phrase to the Keimeno format (ADR 0208): the
 * project file becomes `keimeno.yaml`, the baseline `keimeno-baseline.yaml` and every document
 * `*.k.md`, and the texts are rewritten by `migrateLegacyDocument` and `migrateLegacyYaml`. IDs do
 * not change, so references keep working. In a project that is migrated already, documents with an
 * old name, as a branch can bring in later, are still taken. A project in a folder below this one is
 * left alone: it is migrated by itself. Nothing is written here. The plan is
 * refused, with diagnostics, when a target exists or the project file is invalid.
 */
export async function planMigration(storage: ProjectStorage): Promise<MigrationPlan> {
  const diagnostics: ProjectDiagnostic[] = [];
  const refused = (): MigrationPlan => ({
    steps: [],
    diagnostics,
    notes: [],
    alreadyMigrated: false,
  });
  const root = await storage.list('');
  const inRoot = (name: string): boolean =>
    root.some((entry) => entry.name === name && !entry.directory);
  const legacy = LEGACY_PROJECT_FILES.find(inRoot);
  const migrated = inRoot(PROJECT_FILE);
  if (legacy === undefined && !migrated) {
    diagnostics.push(
      unreadable(
        PROJECT_FILE,
        `There is no ${[PROJECT_FILE, ...LEGACY_PROJECT_FILES].join(' or ')} here, so this is not a project.`,
      ),
    );
    return refused();
  }
  if (legacy !== undefined && migrated) {
    diagnostics.push(
      taken(
        PROJECT_FILE,
        `Both ${legacy} and ${PROJECT_FILE} exist. Remove the one that is not the project, then migrate again.`,
      ),
    );
    return refused();
  }

  const steps: MigrationStep[] = [];
  if (legacy !== undefined) {
    const project = await projectStep(storage, legacy);
    diagnostics.push(...project.diagnostics);
    if (project.step === undefined) return refused();
    steps.push(project.step);
  }
  const yaml = await findDocuments(storage, '.yaml');
  const own = await ownFiles(storage, yaml);
  steps.push(
    ...(await yamlSteps(
      storage,
      yaml.filter((path) => own(path) && path !== legacy && path !== LEGACY_BASELINE_FILE),
    )),
  );
  const baseline = await tryRead(storage, LEGACY_BASELINE_FILE);
  if (baseline !== undefined) {
    if (inRoot(BASELINE_FILE)) {
      diagnostics.push(
        taken(
          BASELINE_FILE,
          `${LEGACY_BASELINE_FILE} would become ${BASELINE_FILE}, which exists already.`,
        ),
      );
    } else {
      steps.push({
        from: LEGACY_BASELINE_FILE,
        to: BASELINE_FILE,
        ...migrateLegacyYaml(baseline),
      });
    }
  }

  const existing = new Set(await findDocuments(storage));
  const old: string[] = [];
  for (const suffix of LEGACY_DOCUMENT_SUFFIXES)
    old.push(...(await findDocuments(storage, suffix)));
  for (const path of old.filter(own).sort()) {
    const to = currentDocumentPath(path);
    if (existing.has(to)) {
      diagnostics.push(taken(to, `${path} would become ${to}, which exists already.`));
      continue;
    }
    existing.add(to);
    const text = await tryRead(storage, path);
    if (text === undefined) diagnostics.push(unreadable(path, 'Cannot read the document.'));
    else steps.push({ from: path, to, ...migrateLegacyDocument(text) });
  }
  if (hasErrors(diagnostics)) return refused();
  if (migrated && steps.length === 0) {
    return { steps: [], diagnostics, notes: [], alreadyMigrated: true };
  }

  const notes: string[] = [];
  const agents = await tryRead(storage, AGENT_FILE);
  if (agents !== undefined && OLD_NAMES.test(agents)) {
    notes.push(
      `${AGENT_FILE} still has the old names. It is yours, so it is left as it is: update it, or delete it and run "Stanza: Add Agent Instructions".`,
    );
  }
  const attributes = await tryRead(storage, '.gitattributes');
  if (attributes !== undefined && OLD_NAMES.test(attributes)) {
    notes.push(
      `.gitattributes still has the old names, so its rules do not apply to *.k.md files.`,
    );
  }
  return { steps, diagnostics, notes, alreadyMigrated: false };
}

/**
 * Carries out a plan: every new text is written first, and only then are the renamed files
 * removed, so a failed write leaves all the old files in place. `remove` deletes one file by its
 * project-relative path; the storage port has no deletion, since only this needs one.
 */
export async function applyMigration(
  storage: ProjectStorage,
  plan: MigrationPlan,
  remove: (path: string) => Promise<void>,
): Promise<void> {
  for (const step of plan.steps) await storage.writeText(step.to, step.text);
  for (const step of plan.steps) if (step.from !== step.to) await remove(step.from);
}
