/**
 * The commands of the Command Palette that run what the command line runs (B-53): "Stanza: Format"
 * and "Stanza: Assign IDs" on the document in front, as an edit of its buffer, and "Stanza: Build
 * Project" and "Stanza: Validate Project" on the project of the file in front.
 */
import { randomBytes } from 'node:crypto';
import { posix } from 'node:path';
import * as vscode from 'vscode';
import { nodeIdFromRandomBytes } from '@stanza/core';
import {
  DEFAULT_BUILD_DATE,
  DOCUMENT_SUFFIX,
  buildProject,
  formatProject,
  type ProjectStorage,
} from '@stanza/project';
import { replaceText } from './declare-variant.js';
import { reasonOf } from './errors.js';
import { vscodeGitBuildState, vscodeGitRevisions } from './git-revisions.js';
import type { ProjectDiagnostics } from './project-diagnostics.js';
import { activeFile, findRoot, projectRoot, storageOf, uriInProject } from './project-files.js';

export const FORMAT_COMMAND = 'stanza.format';
export const ASSIGN_IDS_COMMAND = 'stanza.assignIds';
export const BUILD_PROJECT_COMMAND = 'stanza.buildProject';
export const VALIDATE_PROJECT_COMMAND = 'stanza.validateProject';

/** Where a build writes, as `stanza build` does. */
const OUT_DIR = 'build';
const SHOW_PROBLEMS = 'Show Problems';

/**
 * A storage that reads the open text of one document in place of the file, and keeps what is
 * written in memory: formatting the document in front changes its buffer, never the disk.
 */
export function overlayStorage(
  base: ProjectStorage,
  path: string,
  text: string,
): { readonly storage: ProjectStorage; readonly written: Map<string, string> } {
  const written = new Map<string, string>();
  const storage: ProjectStorage = {
    readText: (file) => (file === path ? Promise.resolve(text) : base.readText(file)),
    readBytes: (file) => base.readBytes(file),
    list: (directory) => base.list(directory),
    writeText: (file, content) => {
      written.set(file, content);
      return Promise.resolve();
    },
    writeFile: (file) => Promise.reject(new Error(`Formatting a document does not write ${file}.`)),
  };
  return { storage, written };
}

/** The open text document of the Stanza document in front, with its project, or why there is none. */
async function documentInFront(): Promise<
  { document: vscode.TextDocument; root: vscode.Uri; path: string } | string
> {
  const uri = activeFile();
  if (uri === undefined || !uri.path.endsWith(DOCUMENT_SUFFIX)) {
    return 'open a Stanza document (.stanza.md) first.';
  }
  const root = await findRoot(uri);
  if (root === undefined)
    return 'this document is not in a project. Add a stanza.yaml file above it.';
  const document = await vscode.workspace.openTextDocument(uri);
  return { document, root, path: posix.relative(root.path, uri.path) };
}

/**
 * Writes the document in front in its canonical form, as `stanza format` does, with IDs for the
 * headings and tables that have none when `assign` is set. The change is one edit of the buffer,
 * which Undo takes back, and is not saved.
 */
async function formatInFront(assign: boolean): Promise<void> {
  const found = await documentInFront();
  if (typeof found === 'string') {
    void vscode.window.showErrorMessage(`Stanza: ${found}`);
    return;
  }
  const { document, root, path } = found;
  const before = document.getText().replace(/\r\n/gu, '\n');
  const { storage, written } = overlayStorage(storageOf(root), path, before);
  try {
    const result = await formatProject(storage, {
      check: false,
      files: [path],
      ...(assign ? { generateId: () => nodeIdFromRandomBytes(randomBytes(10)) } : {}),
    });
    const file = result.files.find((each) => each.path === path);
    if (file?.status === 'refused') {
      void vscode.window.showWarningMessage(
        `Stanza: ${path} was not formatted: it has text that the editor cannot hold, which formatting would lose.`,
      );
      return;
    }
    const after = written.get(path);
    if (after === undefined || after === before) {
      vscode.window.setStatusBarMessage(`Stanza: ${path} is formatted already`, 4000);
      return;
    }
    if (!(await replaceText(document, before, after))) {
      void vscode.window.showErrorMessage(`Stanza: ${path} changed meanwhile. Try again.`);
      return;
    }
    const ids = file?.assigned ?? 0;
    vscode.window.setStatusBarMessage(
      assign && ids > 0
        ? `Stanza: formatted ${path} and gave ${String(ids)} ${ids === 1 ? 'block an ID' : 'blocks IDs'}`
        : `Stanza: formatted ${path}`,
      4000,
    );
  } catch (error) {
    void vscode.window.showErrorMessage(`Stanza: ${path} was not formatted: ${reasonOf(error)}`);
  }
}

/** Counts the errors and warnings of a list of diagnostics, as words. */
function counted(diagnostics: readonly { readonly severity: string }[]): string {
  const errors = diagnostics.filter((d) => d.severity === 'error').length;
  const warnings = diagnostics.filter((d) => d.severity === 'warning').length;
  const words = (n: number, one: string): string => `${String(n)} ${one}${n === 1 ? '' : 's'}`;
  return `${words(errors, 'error')} and ${words(warnings, 'warning')}`;
}

async function showProblems(message: string, warn: boolean): Promise<void> {
  const show = warn ? vscode.window.showWarningMessage : vscode.window.showInformationMessage;
  if ((await show(message, SHOW_PROBLEMS)) === SHOW_PROBLEMS) {
    await vscode.commands.executeCommand('workbench.actions.view.problems');
  }
}

/** Saves the Stanza documents of a project that have changes, when the author agrees. */
async function savedFirst(root: vscode.Uri): Promise<boolean> {
  const dirty = vscode.workspace.textDocuments.filter(
    (document) => document.isDirty && document.uri.path.startsWith(`${root.path}/`),
  );
  if (dirty.length === 0) return true;
  const save = 'Save All and Build';
  const answer = await vscode.window.showWarningMessage(
    `Stanza: ${String(dirty.length)} ${dirty.length === 1 ? 'file of the project has' : 'files of the project have'} changes that are not saved. The build reads the files as they are saved.`,
    save,
    'Build What Is Saved',
  );
  if (answer === undefined) return false;
  if (answer === save) {
    for (const document of dirty) await document.save();
  }
  return true;
}

/** Checks the project and writes one DOCX per document into `build/`, as `stanza build` does. */
async function buildInFront(diagnostics: ProjectDiagnostics, log: vscode.OutputChannel) {
  const root = await projectRoot();
  if (root === undefined) {
    void vscode.window.showErrorMessage(
      'Stanza: open a file of a project, or a stanza.yaml, first.',
    );
    return;
  }
  if (!(await savedFirst(root))) return;
  const name = vscode.workspace.asRelativePath(root);
  // The progress ends with the build; what it says comes after, so that a message the person
  // leaves unanswered does not keep the progress on screen (B-444).
  const result = await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: `Stanza: building ${name}` },
    async () => {
      try {
        // The Problems panel shows what is wrong with the project, as it does while editing.
        await diagnostics.refresh(root);
        return await buildProject(storageOf(root), {
          outDir: OUT_DIR,
          timestamp: DEFAULT_BUILD_DATE,
          revisions: vscodeGitRevisions(root),
          // The version and the date of the tokens, from Git (ADR 0153).
          information: { git: vscodeGitBuildState(root) },
        });
      } catch (error) {
        return { failed: reasonOf(error) };
      }
    },
  );
  if ('failed' in result) {
    log.appendLine(`The build of ${name} failed: ${result.failed}`);
    void vscode.window.showErrorMessage(
      `Stanza: ${name} was not built: ${result.failed} If a DOCX is open in Word, close it and build again.`,
    );
    return;
  }
  for (const each of result.diagnostics) {
    log.appendLine(`${each.file}: ${each.severity}: ${each.message}`);
  }
  if (result.written.length === 0) {
    await showProblems(
      `Stanza: ${name} was not built: ${counted(result.diagnostics)}. Nothing was written.`,
      true,
    );
    return;
  }
  const first = result.written[0];
  const open = 'Show in Explorer';
  const answer = await vscode.window.showInformationMessage(
    `Stanza: built ${String(result.written.length)} ${result.written.length === 1 ? 'document' : 'documents'} of ${name} into ${OUT_DIR}/, with ${counted(result.diagnostics)}.`,
    open,
  );
  if (answer === open && first !== undefined) {
    await vscode.commands.executeCommand('revealInExplorer', uriInProject(root, first));
  }
}

/** Checks the project in front, as `stanza validate` does, and says what it found. */
async function validateInFront(diagnostics: ProjectDiagnostics): Promise<void> {
  const root = await projectRoot();
  if (root === undefined) {
    void vscode.window.showErrorMessage(
      'Stanza: open a file of a project, or a stanza.yaml, first.',
    );
    return;
  }
  const name = vscode.workspace.asRelativePath(root);
  const loaded = await diagnostics.refresh(root);
  const found = loaded.diagnostics.filter((d) => d.severity !== 'info');
  if (found.length === 0) {
    void vscode.window.showInformationMessage(
      `Stanza: ${name} has no errors or warnings in its ${String(loaded.documents.length)} documents.`,
    );
    return;
  }
  await showProblems(
    `Stanza: ${name} has ${counted(found)}.`,
    found.some((d) => d.severity === 'error'),
  );
}

export function registerPaletteCommands(
  diagnostics: ProjectDiagnostics,
  log: vscode.OutputChannel,
): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand(FORMAT_COMMAND, () => formatInFront(false)),
    vscode.commands.registerCommand(ASSIGN_IDS_COMMAND, () => formatInFront(true)),
    vscode.commands.registerCommand(BUILD_PROJECT_COMMAND, () => buildInFront(diagnostics, log)),
    vscode.commands.registerCommand(VALIDATE_PROJECT_COMMAND, () => validateInFront(diagnostics)),
  ];
}
