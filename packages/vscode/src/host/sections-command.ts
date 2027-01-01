import * as vscode from 'vscode';
import { DOCUMENT_SUFFIX } from '@stanza/project';
import type { SectionActionView } from '../shared/protocol.js';
import { activeFile } from './project-files.js';

/**
 * The commands that collapse and expand sections in the document editor (ADR 0125), with the keys
 * of VS Code's folding. The sections are a view of the webview, so the host only passes them on.
 */
export const SECTION_COMMANDS: Readonly<Record<SectionActionView, string>> = {
  collapse: 'stanza.collapseSection',
  expand: 'stanza.expandSection',
  'collapse-all': 'stanza.collapseAllSections',
  'expand-all': 'stanza.expandAllSections',
};

export function registerSectionCommands(
  request: (document: vscode.Uri, action: SectionActionView) => void,
): vscode.Disposable[] {
  return (Object.entries(SECTION_COMMANDS) as [SectionActionView, string][]).map(
    ([action, command]) =>
      vscode.commands.registerCommand(command, () => {
        const file = activeFile();
        if (file === undefined || !file.path.endsWith(DOCUMENT_SUFFIX)) return;
        request(file, action);
      }),
  );
}
