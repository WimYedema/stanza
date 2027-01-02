import * as vscode from 'vscode';
import { isStyleName } from '@stanza/core';
import {
  coverTemplateName,
  describeCoverImport,
  importCover,
  loadProjectConfiguration,
  stagedStorage,
  type ProjectStorage,
} from '@stanza/project';
import { replaceText } from './declare-variant.js';
import { reasonOf } from './errors.js';
import { chosenProject, findRoot, storageOf, uriInProject } from './project-files.js';
import { normalized } from './review.js';
import { StylesEditorProvider, requestDocumentLayout } from './styles-provider.js';

export const IMPORT_COVER_COMMAND = 'stanza.importCover';

const SHOW_REPORT = 'Show report';

/** The project to import into: that of the stylesheet the command was given, or the chosen one. */
async function rootFor(given: unknown): Promise<vscode.Uri | undefined> {
  if (given instanceof vscode.Uri) return findRoot(given);
  const chosen = await chosenProject();
  if (chosen === 'none') {
    void vscode.window.showErrorMessage(
      'Stanza: there is no project here. Open a folder that has a keimeno.yaml file.',
    );
  }
  return typeof chosen === 'string' ? undefined : chosen;
}

/**
 * "Stanza: Import Cover from Word Template" adds the cover of a Word template to the stylesheet as
 * a page layout (ADR 0094), and shows it in the style editor (B-527). The stylesheet is changed as
 * an edit that is not saved, as all changes of the style editor are, so Undo takes it back. What
 * could not be carried over is in the Stanza output.
 */
export function registerImportCover(log: vscode.OutputChannel): vscode.Disposable {
  return vscode.commands.registerCommand(IMPORT_COVER_COMMAND, async (given?: unknown) => {
    try {
      await importInto(await rootFor(given), log);
    } catch (error) {
      void vscode.window.showErrorMessage(`Stanza: the import failed. ${reasonOf(error)}`);
    }
  });
}

async function importInto(root: vscode.Uri | undefined, log: vscode.OutputChannel): Promise<void> {
  if (root === undefined) return;
  const refuse = (message: string): void => {
    void vscode.window.showErrorMessage(`Stanza: nothing was imported. ${message}`);
  };
  const { settings } = await loadProjectConfiguration(storageOf(root));
  if (settings === undefined) {
    refuse('The project file has errors, so its stylesheet is not known.');
    return;
  }
  const path = settings.stylesheet;
  const sheet = await vscode.workspace.openTextDocument(uriInProject(root, path));
  // The stylesheet as it is in the editor, which may not be saved.
  const storage: ProjectStorage = {
    ...storageOf(root),
    readText: (file) =>
      file === path ? Promise.resolve(normalized(sheet.getText())) : storageOf(root).readText(file),
  };
  const { stylesheet } = await loadProjectConfiguration(storage);
  if (stylesheet === undefined) {
    refuse('The stylesheet has errors; fix them first.');
    return;
  }

  const picked = await vscode.window.showOpenDialog({
    canSelectFiles: true,
    canSelectFolders: false,
    canSelectMany: false,
    openLabel: 'Import',
    title: 'Choose the Word template whose cover to import',
    filters: { 'Word templates and documents': ['dotx', 'docx'] },
  });
  const file = picked?.[0];
  if (file === undefined) return;
  const fileName = file.path.slice(file.path.lastIndexOf('/') + 1);
  const baseName = fileName.replace(/\.[^.]*$/, '');
  const taken = stylesheet.pageTemplates as ReadonlyMap<string, unknown>;
  const name = await vscode.window.showInputBox({
    title: 'Import Cover from Word Template',
    prompt: 'The name of the new page layout',
    value: coverTemplateName(baseName, taken),
    validateInput: (value) => {
      if (!isStyleName(value.trim())) {
        return 'Write a name in small letters, digits and hyphens, such as letter or report-cover.';
      }
      return taken.has(value.trim()) ? `There is a layout ${value.trim()} already.` : undefined;
    },
  });
  if (name === undefined) return;

  const bytes = await vscode.workspace.fs.readFile(file);
  const before = normalized(sheet.getText());
  const staged = stagedStorage(storage);
  const imported = await importCover(staged.storage, bytes, {
    name: name.trim(),
    fileName: baseName,
  });
  if (!imported.ok) {
    refuse(imported.message);
    return;
  }
  const after = await staged.storage.readText(path);
  const files = storageOf(root);
  for (const image of imported.result.images) await files.writeFile(image.path, image.bytes);
  if (normalized(sheet.getText()) !== before || !(await replaceText(sheet, before, after))) {
    refuse('The stylesheet changed in the meantime. Try it again.');
    return;
  }

  log.appendLine(`Imported the cover of ${fileName} as the page layout ${imported.template}.`);
  for (const line of describeCoverImport(imported)) log.appendLine(`  ${line}`);
  requestDocumentLayout(sheet.uri, { name: imported.template, open: true });
  await vscode.commands.executeCommand('vscode.openWith', sheet.uri, StylesEditorProvider.viewType);
  const different = imported.result.approximated.length + imported.result.leftOut.length;
  const choice = await vscode.window.showInformationMessage(
    `Stanza: imported the cover of ${fileName} as the page layout ${imported.template}.${
      different === 0
        ? ''
        : ` ${different === 1 ? '1 thing differs' : `${String(different)} things differ`} from Word or ${different === 1 ? 'was' : 'were'} left out.`
    }`,
    SHOW_REPORT,
  );
  if (choice === SHOW_REPORT) log.show();
}
