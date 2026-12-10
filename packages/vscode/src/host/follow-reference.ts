/**
 * Following a link of a document: to a document, block or row of the project, or to a web or mail
 * address (ADR 0121).
 */
import { posix } from 'node:path';
import * as vscode from 'vscode';
import {
  indexProjectReferences,
  isNodeId,
  parseReferenceLink,
  parseRowTarget,
  referenceFile,
  resolveLink,
  resolveProjectReference,
  type Block,
  type Document,
  type ListItemBlock,
  type NodeId,
} from '@stanza/core';
import { tableRows } from '@stanza/project';
import type { ProjectDiagnostics } from './project-diagnostics.js';
import { findRoot, uriInProject } from './project-files.js';

/** A top-level block of a document, and a row of the body of the table there (ADR 0121). */
export interface Place {
  readonly block: number;
  readonly row?: number;
}

/** Shows a document of the project in the Stanza editor, at a place when one is given. */
export type OpenAt = (uri: vscode.Uri, block?: number, row?: number) => Promise<void>;

/**
 * Follows a link of a document: a reference to a document, block or row of the project opens it
 * in the Stanza editor; a link that resolves to a web or mail address opens outside VS Code. What
 * cannot be followed is said in an error message.
 */
export async function followReference(
  diagnostics: ProjectDiagnostics,
  source: vscode.Uri,
  target: string,
  open: OpenAt,
): Promise<void> {
  const link = parseReferenceLink(target);
  const external = /^[a-z][a-z0-9+.-]*:/i.test(target);
  if (
    (!external && link === undefined) ||
    (link?.target !== undefined &&
      !isNodeId(link.target) &&
      parseRowTarget(link.target) === undefined)
  ) {
    await showError('use an immutable block ID, not a heading title fragment, for a reference.');
    return;
  }
  const root = await findRoot(source);
  if (root === undefined) {
    await showError('could not find the project for this reference.');
    return;
  }
  const loaded = await diagnostics.load(root);
  if (loaded.settings === undefined || loaded.stylesheet === undefined) {
    await showError('the project has errors and its references cannot be followed.');
    return;
  }
  if (link === undefined) {
    const resolved = resolveLink(target, loaded.settings.linkSchemes);
    if (!resolved.ok) {
      await showError(resolved.message);
    } else if (/^(https?|mailto):/i.test(resolved.href)) {
      if (!(await vscode.env.openExternal(vscode.Uri.parse(resolved.href)))) {
        await showError(`could not open "${resolved.href}".`);
      }
    } else {
      await showError('the link does not resolve to a web or mail address.');
    }
    return;
  }
  const index = indexProjectReferences(
    loaded.documents.map(({ path, document }) => ({ file: path, document })),
  );
  const own = posix.relative(root.path, source.path);
  const hinted = link.file === '' ? own : referenceFile(own, link.file);
  if (hinted === undefined) {
    await showError('the document link must stay inside this project.');
    return;
  }
  // A reference to a row goes to its table (ADR 0121).
  const rowLink = link.target === undefined ? undefined : parseRowTarget(link.target);
  const id = rowLink?.table ?? link.target;
  if (id !== undefined && isNodeId(id) && index.duplicates.has(id)) {
    await showError(`reference #${link.target ?? ''} is ambiguous because its ID is duplicated.`);
    return;
  }
  const resolved =
    link.target === undefined ? undefined : resolveProjectReference(index, link.target);
  const destination = loaded.documents.find(
    ({ path }) => path === (link.target === undefined ? hinted : resolved?.file),
  );
  const block =
    destination === undefined || id === undefined || !isNodeId(id)
      ? undefined
      : topLevelBlock(destination.document, id);
  if (destination === undefined || (link.target !== undefined && block === undefined)) {
    await showError(
      link.target === undefined
        ? `document "${hinted}" was not found in this project.`
        : `reference target #${link.target} was not found in this project.`,
    );
    return;
  }
  // A row of a table of a record type is revealed in its table (ADR 0121).
  const row =
    rowLink === undefined ? undefined : tableRows(loaded.data).get(rowLink.table)?.get(rowLink.key);
  await open(uriInProject(root, destination.path), block, row);
}

async function showError(message: string): Promise<void> {
  await vscode.window.showErrorMessage(`Stanza: ${message}`);
}

function topLevelBlock(document: Document, id: NodeId): number | undefined {
  const index = document.blocks.findIndex((block) => containsId(block, id));
  return index < 0 ? undefined : index;
}

function containsId(block: Block | ListItemBlock, id: NodeId): boolean {
  if (block.id === id) return true;
  if (block.type === 'list') {
    return block.items.some((item) => item.blocks.some((child) => containsId(child, id)));
  }
  if (block.type === 'table') {
    return [...block.header, ...block.rows.flat()].some((cell) =>
      cell.blocks.some((child) => containsId(child, id)),
    );
  }
  return false;
}
