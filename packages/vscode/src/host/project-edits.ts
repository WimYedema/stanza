/**
 * The changes of project files that the document editor asks for: diagram pictures, record fields,
 * data sets, tables that become data, and columns added to them (ADR 0104, ADR 0127, ADR 0145,
 * ADR 0160).
 */
import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import {
  diagramHash,
  isNodeId,
  mermaidConfig,
  nodeIdFromRandomBytes,
  readImageInfo,
  readSvgSize,
  resolveDiagramTheme,
  withBuiltInStyles,
  type RecordType,
  type Table,
} from '@stanza/core';
import {
  parseDocument,
  planRecordSetup,
  serializeDocument,
  withTableData,
  withoutTableData,
  type DataStep,
} from '@stanza/format';
import { storeDiagramPicture, typeFilePath } from '@stanza/project';
import type { WebviewMessage } from '../shared/protocol.js';
import type { FiledEdit, FollowedEdit } from './undone-files.js';
import { reasonOf } from './errors.js';
import {
  addFieldSteps,
  createDataSetSteps,
  tableDataSteps,
  type TableDataSetup,
} from './field-change.js';
import type { ProjectDiagnostics } from './project-diagnostics.js';
import { storageOf, uriInProject } from './project-files.js';
import { restoreProjectFiles, writeProjectFilesKept, type WrittenFile } from './record-setup.js';
import { reviewText } from './review.js';
import { endColumn, newColumnProperty, withColumn } from './table-column.js';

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

/** The files a change wrote, as a message names them. */
const named = (files: readonly WrittenFile[]): string =>
  files.map((file) => file.path).join(' and ');

/**
 * Adds a field to a record type, in the file it is in (ADR 0151), saved, and says what changed
 * (ADR 0127). Says whether it was added.
 */
export async function addRecordField(
  root: vscode.Uri,
  message: Extract<WebviewMessage, { type: 'add-record-field' }>,
): Promise<boolean> {
  const written = await writeProjectFilesKept(root, () => addFieldSteps(message));
  if ('refused' in written) {
    await vscode.window.showWarningMessage(
      `Stanza: the property was not set up. ${written.refused}`,
    );
    return false;
  }
  void vscode.window.showInformationMessage(
    `Stanza: set up the property ${message.name} for ${message.recordType} in ${named(written.files)}, and saved it.`,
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
  const written = await writeProjectFilesKept(root, () =>
    createDataSetSteps({ ...set, fields: plan.fields }),
  );
  if ('refused' in written) return refuse(written.refused);
  if (edited.text() !== before || !(await edited.apply(serializeDocument(plan.document)))) {
    return refuse(
      `The project has ${name} now, but the document changed meanwhile: set its type to ${name} by hand.`,
    );
  }
  // And after it: what changed, in which files (ADR 0127).
  const keys = plan.keys.length === 0 ? '' : `, and IDs to ${String(plan.keys.length)} headings`;
  void vscode.window.showInformationMessage(
    `Stanza: set up the type ${name} in ${named(written.files)} and saved them; gave this document the type ${name}${keys}.`,
  );
  return true;
}

/** The document with a table's type and set given, or taken off with the key column it was given. */
function withTableType(
  text: string,
  id: string,
  change:
    | { readonly type: string; readonly keys: boolean; readonly set?: string }
    | { readonly keyAdded: boolean },
): string | undefined {
  const { document } = parseDocument(text);
  const at = document.blocks.findIndex((block) => block.type === 'table' && block.id === id);
  const table = document.blocks[at];
  if (table?.type !== 'table') return undefined;
  let changed: Table;
  if ('type' in change) {
    const typed = withTableData(
      table,
      change.type,
      change.keys ? (): string => nodeIdFromRandomBytes(randomBytes(10)) : undefined,
    );
    changed = change.set === undefined ? typed : { ...typed, set: change.set };
  } else {
    changed = withoutTableData(table, change.keyAdded);
  }
  const blocks = document.blocks.map((block, index) => (index === at ? changed : block));
  return serializeDocument({ ...document, blocks });
}

/**
 * A table becomes data (ADR 0145): the record type in `stanza.yaml`, saved, then `type="…"` in the
 * table's annotation, which names its set (ADR 0151), as one edit of the document. A message says
 * what was written, with Undo, which takes back both while neither changed since. Says whether it
 * did.
 */
export async function makeTableData(
  root: vscode.Uri,
  edited: EditedText,
  table: { readonly id: string },
  setup: TableDataSetup,
  /** Called after Undo, to read the project again. */
  undone: () => Promise<void>,
  /** Called with the edit and the files written with it, so that they follow Ctrl+Z (B-489). */
  filed: (edit: Omit<FiledEdit, 'root' | 'used'>) => FollowedEdit,
  /** Whether a type of the name is there that nothing uses, to be written again (B-441). */
  replacing = false,
): Promise<boolean> {
  return typeTable(root, edited, table, undone, {
    type: setup.name,
    ...(replacing ? { replacing: setup.name } : {}),
    // A type without a key field gets Stanza's own key in each row (ADR 0108).
    keys: setup.key === undefined,
    steps: tableDataSteps(setup),
    filed,
    said: `set up the type ${setup.label} and its ${String(setup.fields.length)} columns in ${typeFilePath(setup.name)} and saved it; each row of the table is a ${setup.label}.`,
  });
}

/**
 * A table becomes data of a record type that exists, whose fields its headers name (ADR 0145):
 * the type in its annotation, and the set its rows join, or one of their own, which `set="…"`
 * names (ADR 0151). Nothing is written to `stanza.yaml`. A message offers Undo.
 */
export async function useTableType(
  root: vscode.Uri,
  edited: EditedText,
  table: { readonly id: string },
  use: { readonly recordType: RecordType; readonly set?: string },
  undone: () => Promise<void>,
): Promise<boolean> {
  const { recordType, set } = use;
  return typeTable(root, edited, table, undone, {
    type: recordType.name,
    keys: recordType.key === undefined,
    ...(set !== undefined ? { set } : {}),
    said: `each row of the table is a ${recordType.label}, in the set ${set ?? recordType.name}.`,
  });
}

/** What `typeTable` writes: the type and set, the edit of the project, and what it says it did. */
interface TableTyping {
  readonly type: string;
  /** Whether each row gets a key of Stanza's own, as a type without a key field needs. */
  readonly keys: boolean;
  /** The set of the table's rows, when it is not the one named after the type. */
  readonly set?: string;
  /** The change of the project's files, if any. */
  readonly steps?: readonly DataStep[];
  /** A type that nothing uses, which the change writes again (B-441). */
  readonly replacing?: string;
  /** Called with the edit and the files written with it. */
  readonly filed?: (edit: Omit<FiledEdit, 'root' | 'used'>) => FollowedEdit;
  readonly said: string;
}

async function typeTable(
  root: vscode.Uri,
  edited: EditedText,
  table: { readonly id: string },
  undone: () => Promise<void>,
  typing: TableTyping,
): Promise<boolean> {
  const refuse = async (reason: string): Promise<false> => {
    await vscode.window.showWarningMessage(`Stanza: the table was not made data. ${reason}`);
    return false;
  };
  const before = edited.text();
  if (!reviewText(before).ok) {
    return refuse('Format the document first (Stanza: Format), so that only the table changes.');
  }
  const current = parseDocument(before).document.blocks.find(
    (block) => block.type === 'table' && block.id === table.id,
  );
  if (current?.type !== 'table') return refuse('The table is not in the document any more.');
  if (current.recordType !== undefined || current.form !== undefined) {
    return refuse('The table is data already.');
  }
  const { type, keys } = typing;
  const typed = withTableType(before, table.id, {
    type,
    keys,
    ...(typing.set !== undefined ? { set: typing.set } : {}),
  });
  if (typed === undefined) return refuse('The table is not in the document any more.');
  const { steps } = typing;
  const written =
    steps === undefined
      ? undefined
      : await writeProjectFilesKept(root, () => steps, typing.replacing);
  if (written !== undefined && 'refused' in written) return refuse(written.refused);
  if (edited.text() !== before || !(await edited.apply(typed))) {
    return refuse(
      written === undefined
        ? 'The document changed meanwhile.'
        : `${named(written.files)} changed, but the document changed meanwhile: add type="${type}" to the table by hand.`,
    );
  }
  const followed =
    written === undefined
      ? undefined
      : typing.filed?.({ before, after: typed, files: written.files });
  void vscode.window
    .showInformationMessage(`Stanza: ${typing.said}`, 'Undo')
    .then(async (chosen) => {
      if (chosen !== 'Undo') return;
      const reason = await followed?.takeBack();
      const untyped = withTableType(edited.text(), table.id, { keyAdded: keys });
      if (untyped !== undefined) await edited.apply(untyped);
      await undone();
      if (reason !== undefined) await vscode.window.showWarningMessage(`Stanza: ${reason}`);
    });
  return true;
}

/**
 * Where + Column adds a column: the table, and the place of the new column, from 0; without it,
 * after the last column that is a property.
 */
export interface ColumnPlace {
  readonly table: string;
  readonly column?: number;
}

/**
 * + Column on a table of data (ADR 0160): a property of the type, saved, then the column in the
 * table, headed by its label, as one edit of the document. A message says what was written, with
 * Undo, which takes back both while neither changed since. `ask`, when other tables or sections
 * use the type, says how many, and asks whether to go on. Says whether it did.
 */
export async function addTableColumn(
  root: vscode.Uri,
  edited: EditedText,
  place: ColumnPlace,
  recordType: RecordType,
  ask: (() => Promise<boolean>) | undefined,
  /** Called after Undo, to read the project again. */
  undone: () => Promise<void>,
): Promise<boolean> {
  const refuse = async (reason: string): Promise<false> => {
    await vscode.window.showWarningMessage(`Stanza: the column was not added. ${reason}`);
    return false;
  };
  const before = edited.text();
  if (!reviewText(before).ok) {
    return refuse('Format the document first (Stanza: Format), so that only the table changes.');
  }
  const { document } = parseDocument(before);
  const at = document.blocks.findIndex(
    (block) => block.type === 'table' && block.id === place.table,
  );
  const table = document.blocks[at];
  if (table?.type !== 'table') return refuse('The table is not in the document any more.');
  if (table.recordType !== recordType.name) return refuse('The table has another type now.');
  if (ask !== undefined && !(await ask())) return false;
  const column = place.column ?? endColumn(recordType, table);
  const property = newColumnProperty(recordType, table, column);
  const changed = withColumn(table, column, property.label);
  const blocks = document.blocks.map((block, index) => (index === at ? changed : block));
  const text = serializeDocument({ ...document, blocks });
  const written = await writeProjectFilesKept(root, () =>
    addFieldSteps({
      recordType: recordType.name,
      name: property.name,
      guess: 'text',
      at: property.at,
    }),
  );
  if ('refused' in written) return refuse(written.refused);
  if (edited.text() !== before || !(await edited.apply(text))) {
    return refuse(
      `${named(written.files)} has the property ${property.label} now, but the document changed meanwhile: add its column by hand.`,
    );
  }
  void vscode.window
    .showInformationMessage(
      `Stanza: added the property ${property.label} to ${recordType.label} in ${named(written.files)} and saved it, and its column to the table.`,
      'Undo',
    )
    .then(async (chosen) => {
      if (chosen !== 'Undo') return;
      const reason = await restoreProjectFiles(root, written.files);
      const unchanged = edited.text() === text;
      if (unchanged) await edited.apply(before);
      await undone();
      const reasons = [
        ...(reason !== undefined ? [reason] : []),
        ...(unchanged ? [] : ['The document changed since: delete the column by hand.']),
      ];
      if (reasons.length > 0)
        await vscode.window.showWarningMessage(`Stanza: ${reasons.join(' ')}`);
    });
  return true;
}
