/** Watching files of the workspace for any change. */
import * as vscode from 'vscode';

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
