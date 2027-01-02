/** Watching files of the workspace for any change. */
import * as vscode from 'vscode';
import { DOCUMENT_SUFFIX } from '@stanza/project';

/** The files that a project is made of: its documents, its YAML files, its data and its images. */
export const projectFilesPattern = (root: vscode.Uri): vscode.RelativePattern =>
  new vscode.RelativePattern(
    root,
    `**/*.{yaml,yml,${DOCUMENT_SUFFIX.slice(1)},csv,json,png,jpg,jpeg,svg}`,
  );

/** Calls `changed` when a file that matches the pattern changes, is created or is deleted. */
export function watchFiles(pattern: vscode.GlobPattern, changed: () => void): vscode.Disposable {
  const watcher = vscode.workspace.createFileSystemWatcher(pattern);
  return vscode.Disposable.from(
    watcher,
    watcher.onDidChange(changed),
    watcher.onDidCreate(changed),
    watcher.onDidDelete(changed),
  );
}
