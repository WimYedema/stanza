import * as vscode from 'vscode';
import { DEFAULT_PAGE_TEMPLATE_NAME, PAGE_TEMPLATE_FIELD, applyDefaults } from '@stanza/core';
import { parseDocument } from '@stanza/format';
import { loadProjectConfiguration } from '@stanza/project';
import { activeFile, findRoot, pickedProjectFile, storageOf } from './project-files.js';
import {
  StylesEditorProvider,
  requestDocumentLayout,
  requestOrigin,
  requestStyleSelection,
  type DocumentLayout,
  type StyleSelection,
} from './styles-provider.js';
import { locateStylesheet } from './styles-project.js';
import { isVariantMark } from '../shared/protocol.js';

export const EDIT_STYLES_COMMAND = 'stanza.editStyles';

const KINDS: readonly unknown[] = [
  'paragraph-style',
  'character-style',
  'table-style',
  'break-style',
  'note-style',
  'cell-style',
];

/** The style to select, from the argument of the command, or nothing for anything else. */
function selectionOf(value: unknown): StyleSelection | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { kind, name, mark, text } = value as {
    kind?: unknown;
    name?: unknown;
    mark?: unknown;
    text?: unknown;
  };
  if (!KINDS.includes(kind) || typeof name !== 'string' || name === '') return undefined;
  const isMark = kind === 'paragraph-style' && isVariantMark(mark);
  return {
    kind,
    name,
    ...(isMark ? { mark } : {}),
    ...(typeof text === 'string' && text !== '' ? { text } : {}),
  } as StyleSelection;
}

/** The document editor the command was given by, for Back to document (ADR 0107). */
function originOf(value: unknown): vscode.Uri | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const from = (value as { from?: unknown }).from;
  return typeof from === 'string' ? vscode.Uri.parse(from) : undefined;
}

/** The page layout to show, when the command was given for one (ADR 0207). */
function askedLayout(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { layout } = value as { layout?: unknown };
  return typeof layout === 'string' && layout !== '' ? layout : undefined;
}

/**
 * The page layout a Stanza document uses (ADR 0096): its own `page-template`, else the default of
 * the project, else the default layout. Nothing for a file that is not a Stanza document.
 */
async function layoutOf(file: vscode.Uri): Promise<DocumentLayout | undefined> {
  if (!file.path.endsWith('.k.md')) return undefined;
  const root = await findRoot(file);
  if (root === undefined) return undefined;
  try {
    const text = new TextDecoder().decode(await vscode.workspace.fs.readFile(file));
    const { settings } = await loadProjectConfiguration(storageOf(root));
    const meta = parseDocument(text).document.meta;
    const name = (settings === undefined ? meta : applyDefaults(settings, meta)).fields[
      PAGE_TEMPLATE_FIELD
    ];
    return {
      name: typeof name === 'string' ? name : DEFAULT_PAGE_TEMPLATE_NAME,
      document: file.path.slice(file.path.lastIndexOf('/') + 1),
      ...(file.path.startsWith(`${root.path}/`)
        ? { path: file.path.slice(root.path.length + 1) }
        : {}),
    };
  } catch {
    return undefined;
  }
}

/**
 * "Stanza: Edit Styles" opens the stylesheet of the project of the file in front (ADR 0036). Given
 * a style, as the document editor does, it selects it (ADR 0054). Without one, a document editor
 * in front is asked for the style at its cursor, and sends the command again with it (ADR 0107).
 */
export function registerEditStyles(
  askActiveEditor: () => boolean = () => false,
): vscode.Disposable {
  return vscode.commands.registerCommand(EDIT_STYLES_COMMAND, async (style?: unknown) => {
    if (style === undefined && askActiveEditor()) return;
    const origin = originOf(style);
    const from = origin ?? activeFile() ?? (await pickedProjectFile());
    if (from === undefined) {
      void vscode.window.showErrorMessage(
        'Stanza: there is no project here. Open a folder that has a keimeno.yaml file.',
      );
      return;
    }
    const found = await locateStylesheet(from);
    if (!found.ok) {
      void vscode.window.showErrorMessage(
        `Stanza: ${found.title}. ${found.reasons.map((reason) => reason.message).join(' ')}`,
      );
      return;
    }
    const selection = selectionOf(style);
    if (selection !== undefined) requestStyleSelection(found.uri, selection);
    requestOrigin(found.uri, origin);
    const asked = askedLayout(style);
    const layout = await layoutOf(from);
    if (asked !== undefined) {
      // The layout as the document editor has it, which may not be saved yet.
      const document = from.path.slice(from.path.lastIndexOf('/') + 1);
      requestDocumentLayout(found.uri, { document, ...layout, name: asked, open: true });
    } else if (layout !== undefined) requestDocumentLayout(found.uri, layout);
    await vscode.commands.executeCommand(
      'vscode.openWith',
      found.uri,
      StylesEditorProvider.viewType,
    );
  });
}
