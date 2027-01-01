/**
 * "Stanza: Migrate Project" (ADR 0208): a project from before the file format was named Keimeno
 * gets the new names, as `stanza migrate` gives them, and the offer to do so when one is opened.
 */
import * as vscode from 'vscode';
import {
  LEGACY_PROJECT_FILES,
  PROJECT_FILE,
  applyMigration,
  isProjectText,
  planMigration,
  type MigrationPlan,
} from '@stanza/project';
import { isLegacyYaml } from '@stanza/format';
import { reasonOf } from './errors.js';
import { chosenProject, folderName, storageOf, uriInProject } from './project-files.js';

export const MIGRATE_PROJECT_COMMAND = 'stanza.migrateProject';

const MIGRATE = 'Migrate Project';

const uriOfTab = (tab: vscode.Tab): vscode.Uri | undefined =>
  tab.input instanceof vscode.TabInputText || tab.input instanceof vscode.TabInputCustom
    ? tab.input.uri
    : undefined;

/** The folders of the window with a project file of an older format, and none of the new one. */
async function oldProjects(): Promise<readonly vscode.Uri[]> {
  const roots: vscode.Uri[] = [];
  for (const name of LEGACY_PROJECT_FILES) {
    for (const file of await vscode.workspace.findFiles(`**/${name}`, '**/node_modules/**', 20)) {
      const root = vscode.Uri.joinPath(file, '..');
      const storage = storageOf(root);
      try {
        // Another tool, or a stylesheet, can have that name.
        const text = await storage.readText(name);
        if (!isLegacyYaml(text) || !isProjectText(text)) continue;
        if ((await storage.list('')).some((entry) => entry.name === PROJECT_FILE)) continue;
      } catch {
        continue;
      }
      roots.push(root);
    }
  }
  return roots.sort((a, b) => a.path.localeCompare(b.path));
}

/** The project to migrate: the only old one or the one picked, else the project in front. */
async function projectToMigrate(): Promise<vscode.Uri | undefined> {
  const old = await oldProjects();
  if (old.length === 1) return old[0];
  if (old.length > 1) {
    const picked = await vscode.window.showQuickPick(
      old.map((root) => ({ label: vscode.workspace.asRelativePath(root), root })),
      { placeHolder: 'Which project?' },
    );
    return picked?.root;
  }
  const chosen = await chosenProject();
  if (chosen === 'none') {
    void vscode.window.showErrorMessage('Stanza: there is no project here to migrate.');
  }
  return typeof chosen === 'string' ? undefined : chosen;
}

const countOf = (files: number): string => `${String(files)} ${files === 1 ? 'file' : 'files'}`;

/** Closes the tabs of files that have a new name, and opens the one in front under its new name. */
async function followTabs(root: vscode.Uri, plan: MigrationPlan): Promise<void> {
  const moved = new Map(
    plan.steps
      .filter((step) => step.from !== step.to)
      .map((step) => [uriInProject(root, step.from).toString(), uriInProject(root, step.to)]),
  );
  const target = (tab: vscode.Tab | undefined): vscode.Uri | undefined => {
    const uri = tab === undefined ? undefined : uriOfTab(tab);
    return uri === undefined ? undefined : moved.get(uri.toString());
  };
  const front = target(vscode.window.tabGroups.activeTabGroup.activeTab);
  const tabs = vscode.window.tabGroups.all
    .flatMap((group) => group.tabs)
    .filter((tab) => target(tab) !== undefined);
  if (tabs.length > 0) await vscode.window.tabGroups.close(tabs);
  if (front !== undefined) await vscode.commands.executeCommand('vscode.open', front);
}

/** Migrates a project, after the files with changes are saved, and says what was done. */
export async function migrateProject(root: vscode.Uri): Promise<void> {
  const name = folderName(root);
  const unsaved = vscode.workspace.textDocuments.filter(
    (document) => document.isDirty && document.uri.path.startsWith(`${root.path}/`),
  );
  if (unsaved.length > 0) {
    void vscode.window.showErrorMessage(
      `Stanza: nothing was migrated, because ${countOf(unsaved.length)} in ${name} ${unsaved.length === 1 ? 'has' : 'have'} changes that are not saved. Save them, then run "Stanza: Migrate Project".`,
    );
    return;
  }
  const storage = storageOf(root);
  let plan: MigrationPlan;
  try {
    plan = await planMigration(storage);
    if (plan.steps.length > 0) {
      await applyMigration(storage, plan, async (path) => {
        await vscode.workspace.fs.delete(uriInProject(root, path));
      });
    }
  } catch (error) {
    void vscode.window.showErrorMessage(
      `Stanza: ${name} could not be migrated. ${reasonOf(error)}`,
    );
    return;
  }
  if (plan.alreadyMigrated) {
    void vscode.window.showInformationMessage(`Stanza: ${name} has no old files to migrate.`);
    return;
  }
  if (plan.steps.length === 0) {
    const first = plan.diagnostics.find((diagnostic) => diagnostic.severity === 'error');
    void vscode.window.showErrorMessage(
      `Stanza: nothing was migrated in ${name}.${first === undefined ? '' : ` ${first.file}: ${first.message}`}`,
    );
    return;
  }
  await followTabs(root, plan);
  void vscode.window.showInformationMessage(
    [
      `Stanza: migrated ${countOf(plan.steps.length)} in ${name}. The text and the references are as they were.`,
      ...plan.notes,
    ].join(' '),
  );
}

/** Says that the project in a folder is of an older format, and migrates it when asked. */
export async function offerMigration(root: vscode.Uri): Promise<void> {
  const answer = await vscode.window.showWarningMessage(
    `Stanza: the project in ${folderName(root)} is from an older version, so its documents do not open in the editor. Migrating gives its files their new names and changes nothing else in the text.`,
    MIGRATE,
  );
  if (answer === MIGRATE) await migrateProject(root);
}

/** Offers the migration of the old projects in the window; with more than one, which is asked. */
export async function offerMigrationOnStart(): Promise<void> {
  const old = await oldProjects();
  const [only] = old;
  if (only === undefined) return;
  if (old.length === 1) {
    await offerMigration(only);
    return;
  }
  const answer = await vscode.window.showWarningMessage(
    `Stanza: ${String(old.length)} projects here are from an older version, so their documents do not open in the editor.`,
    MIGRATE,
  );
  if (answer === MIGRATE) await vscode.commands.executeCommand(MIGRATE_PROJECT_COMMAND);
}

export function registerMigrateProject(): vscode.Disposable {
  return vscode.commands.registerCommand(MIGRATE_PROJECT_COMMAND, async () => {
    const root = await projectToMigrate();
    if (root !== undefined) await migrateProject(root);
  });
}
