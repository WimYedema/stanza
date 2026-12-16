/**
 * The changes of project files that the document editor asks for: diagram pictures, record fields,
 * data sets (ADR 0104, ADR 0127).
 */
import * as vscode from 'vscode';
import {
  diagramHash,
  isNodeId,
  mermaidConfig,
  readImageInfo,
  readSvgSize,
  resolveDiagramTheme,
  withBuiltInStyles,
} from '@stanza/core';
import { parseDocument, planRecordSetup, serializeDocument } from '@stanza/format';
import { storeDiagramPicture } from '@stanza/project';
import type { WebviewMessage } from '../shared/protocol.js';
import { reasonOf } from './errors.js';
import { addFieldEdit, createDataSetEdit } from './field-change.js';
import type { ProjectDiagnostics } from './project-diagnostics.js';
import { storageOf, uriInProject } from './project-files.js';
import { writeProjectFile } from './record-setup.js';
import { reviewText } from './review.js';

/**
 * Stores the pictures of a diagram that the editor drew (ADR 0104, item 268), under the hash of its
 * source and the look of the stylesheet now, and removes its older ones. A drawing made with
 * another look, from before the stylesheet changed, is not stored: the editor draws it again.
 * Says whether the pictures were stored.
 */
export async function storeDiagram(
  diagnostics: ProjectDiagnostics,
  root: vscode.Uri,
  message: Extract<WebviewMessage, { type: 'diagram-drawn' }>,
  log: (line: string) => void,
): Promise<boolean> {
  if (!isNodeId(message.id)) return false;
  const { stylesheet } = await diagnostics.configuration(root);
  if (stylesheet === undefined) return false;
  const theme = resolveDiagramTheme(withBuiltInStyles(stylesheet));
  if (JSON.stringify(mermaidConfig(theme)) !== message.config) {
    log(`The diagram ${message.id} was drawn with an older look; not stored.`);
    return false;
  }
  const png = new Uint8Array(Buffer.from(message.png, 'base64'));
  if (readSvgSize(message.svg) === undefined || readImageInfo(png)?.format !== 'png') {
    log(`The pictures of the diagram ${message.id} are not an SVG and a PNG.`);
    return false;
  }
  try {
    await storeDiagramPicture(
      storageOf(root),
      { id: message.id, hash: diagramHash(message.source, theme), svg: message.svg, png },
      (path) => Promise.resolve(vscode.workspace.fs.delete(uriInProject(root, path))),
    );
  } catch (error) {
    await vscode.window.showErrorMessage(
      `Stanza: the pictures of the diagram could not be stored: ${reasonOf(error)}`,
    );
    return false;
  }
  diagnostics.invalidate(root);
  return true;
}

/**
 * Adds a field to a record type in `stanza.yaml`, saved, and says what changed (ADR 0127). Says
 * whether it was added.
 */
export async function addRecordField(
  root: vscode.Uri,
  message: Extract<WebviewMessage, { type: 'add-record-field' }>,
): Promise<boolean> {
  const refused = await writeProjectFile(root, (text) => addFieldEdit(text, message));
  if (refused !== undefined) {
    await vscode.window.showWarningMessage(`Stanza: the property was not set up. ${refused}`);
    return false;
  }
  void vscode.window.showInformationMessage(
    `Stanza: set up the property ${message.name} for ${message.recordType} in stanza.yaml, and saved it.`,
  );
  return true;
}

/** The text of the document whose editor asks for a change, and how to change it. */
export interface EditedText {
  text(): string;
  /** Applies a new text as one edit that can be undone, and says whether it was applied. */
  apply(text: string): Promise<boolean>;
}

/**
 * Create data set (ADR 0127): the record type, document type and set in `stanza.yaml`, saved, then
 * the document's type and the keys of its headings, as one edit that can be undone. Says whether
 * the data set was created.
 */
export async function createDataSet(
  root: vscode.Uri,
  edited: EditedText,
  set: { readonly name: string; readonly level: number; readonly prefix: string },
): Promise<boolean> {
  const { name } = set;
  const refuse = async (reason: string): Promise<false> => {
    await vscode.window.showWarningMessage(
      `Stanza: the sections were not given properties. ${reason}`,
    );
    return false;
  };
  const before = edited.text();
  if (!reviewText(before).ok) {
    return refuse('Format the document first (Stanza: Format), so that only the headings change.');
  }
  const document = parseDocument(before).document;
  if (document.meta.type !== undefined) {
    return refuse(`The document already has the type ${document.meta.type}.`);
  }
  const plan = planRecordSetup(document, set);
  const refused = await writeProjectFile(root, (text) =>
    createDataSetEdit(text, { ...set, fields: plan.fields }),
  );
  if (refused !== undefined) return refuse(refused);
  if (edited.text() !== before || !(await edited.apply(serializeDocument(plan.document)))) {
    return refuse(
      `stanza.yaml now has ${name}, but the document changed meanwhile: set its type to ${name} by hand.`,
    );
  }
  // And after it: what changed, in which files (ADR 0127).
  const keys = plan.keys.length === 0 ? '' : `, and IDs to ${String(plan.keys.length)} headings`;
  void vscode.window.showInformationMessage(
    `Stanza: set up the type ${name} in stanza.yaml and saved it; gave this document the type ${name}${keys}.`,
  );
  return true;
}
