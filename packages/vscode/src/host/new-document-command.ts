import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import { addDocument, loadProjectConfiguration } from '@stanza/project';
import { projectRoot, uriInProject } from './project-files.js';
import { documentListStorage } from './document-list-commands.js';

export const NEW_DOCUMENT_COMMAND = 'stanza.newDocument';

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** The entry of the quick pick for a document without a type. */
const NO_TYPE = 'No type';

/**
 * Asks for the type of the new document when the project has document types (ADR 0109): the
 * name of the type, `null` for a document without one, or undefined when the pick is cancelled.
 */
async function pickType(root: vscode.Uri): Promise<string | null | undefined> {
  // A project that cannot be read has no types to offer; adding the document says why.
  const types = await loadProjectConfiguration(await documentListStorage(root)).then(
    (configuration) => configuration.settings?.documentTypes ?? [],
    () => [],
  );
  if (types.length === 0) return null;
  const picked = await vscode.window.showQuickPick(
    [
      ...types.map((type) => ({
        label: type.name,
        description: `${String(type.sections.length)} section${type.sections.length === 1 ? '' : 's'}`,
      })),
      { label: NO_TYPE, description: 'A document of no type' },
    ],
    { title: 'Stanza: New Document', placeHolder: 'The type of the document' },
  );
  if (picked === undefined) return undefined;
  return picked.label === NO_TYPE ? null : picked.label;
}

/** "Stanza: New Document" adds a document to a project and opens it (ADRs 0044, 0109). */
export function registerNewDocument(): vscode.Disposable {
  return vscode.commands.registerCommand(NEW_DOCUMENT_COMMAND, async () => {
    const root = await projectRoot();
    if (root === undefined) {
      void vscode.window.showErrorMessage(
        'Stanza: there is no project here. Open a folder that has a stanza.yaml file.',
      );
      return;
    }
    const type = await pickType(root);
    if (type === undefined) return;
    const title = await vscode.window.showInputBox({
      title: 'Stanza: New Document',
      prompt: 'The title of the document, from which its file name is made',
      validateInput: (value) => (value.trim() === '' ? 'A title is needed.' : undefined),
    });
    if (title === undefined) return;

    let result;
    try {
      result = await addDocument(await documentListStorage(root), {
        title,
        randomBytes: () => randomBytes(10),
        ...(type !== null ? { type } : {}),
      });
    } catch (error) {
      void vscode.window.showErrorMessage(
        `Stanza: the document could not be written. ${reasonOf(error)}`,
      );
      return;
    }
    if (!result.ok) {
      void vscode.window.showErrorMessage(
        result.reason === 'exists'
          ? `Stanza: nothing was written, because ${result.existing} exists already. Choose another title.`
          : result.reason === 'project'
            ? 'Stanza: nothing was written, because the project cannot be read. The Problems panel says why.'
            : result.reason === 'unknown-type'
              ? `Stanza: nothing was written, because "${type ?? ''}" is no document type of the project.`
              : 'Stanza: a title is needed.',
      );
      return;
    }
    await vscode.commands.executeCommand(
      'vscode.openWith',
      uriInProject(root, result.document),
      'stanza.editor',
    );
  });
}
