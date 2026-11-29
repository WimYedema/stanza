import { posix } from 'node:path';
import * as vscode from 'vscode';
import { placeFigureImage } from '@stanza/project';
import { MAX_TEXT_LENGTH, type FigurePurpose, type HostMessage } from '../shared/protocol.js';
import { storageOf } from './project-files.js';

/** The start of a data URL of an image, `data:image/jpeg;base64,`, at its longest. */
const DATA_URL_PREFIX = 'data:image/jpeg;base64,'.length;

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Asks for a PNG or JPEG for a figure of a document (ADR 0102) and puts it where the document can
 * show it: a file in the project stays where it is, and one from outside is copied into `assets/`.
 * Gives the answer for the webview, or nothing when the person cancelled or the file was refused,
 * which is said in a message.
 */
export async function pickFigureImage(
  root: vscode.Uri,
  document: vscode.Uri,
  purpose: FigurePurpose,
): Promise<Extract<HostMessage, { type: 'figure-image' }> | undefined> {
  const picked = await vscode.window.showOpenDialog({
    canSelectFiles: true,
    canSelectFolders: false,
    canSelectMany: false,
    defaultUri: vscode.Uri.joinPath(root, 'assets'),
    openLabel: purpose === 'insert' ? 'Insert' : 'Replace',
    title: purpose === 'insert' ? 'Insert a figure' : 'Replace the image of the figure',
    filters: { Images: ['png', 'jpg', 'jpeg'] },
  });
  const file = picked?.[0];
  if (file === undefined) return undefined;
  const inProject =
    file.scheme === root.scheme && file.path.startsWith(`${root.path.replace(/\/$/, '')}/`);
  let placed;
  try {
    const bytes = await vscode.workspace.fs.readFile(file);
    // The editor is sent the picture as a data URL, which may not be longer than a message.
    if (Math.ceil(bytes.length / 3) * 4 + DATA_URL_PREFIX > MAX_TEXT_LENGTH) {
      const megabytes = (bytes.length / 1_000_000).toFixed(1);
      void vscode.window.showErrorMessage(
        `Stanza: the image was not added. It is ${megabytes} MB, more than the editor can show; make it smaller, for example as a JPEG.`,
      );
      return undefined;
    }
    placed = await placeFigureImage(storageOf(root), posix.relative(root.path, document.path), {
      ...(inProject ? { projectPath: posix.relative(root.path, file.path) } : {}),
      name: file.path.slice(file.path.lastIndexOf('/') + 1),
      bytes,
    });
  } catch (error) {
    void vscode.window.showErrorMessage(`Stanza: the image was not added. ${reasonOf(error)}`);
    return undefined;
  }
  if (!placed.ok) {
    void vscode.window.showErrorMessage(`Stanza: the image was not added. ${placed.message}`);
    return undefined;
  }
  if (placed.copied) {
    void vscode.window.showInformationMessage(`Stanza: copied the image to ${placed.path}.`);
  }
  const base64 = Buffer.from(placed.image.bytes).toString('base64');
  return {
    type: 'figure-image',
    purpose,
    src: placed.src,
    url: `data:image/${placed.image.format};base64,${base64}`,
  };
}
