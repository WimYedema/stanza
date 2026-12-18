/**
 * The changes of project files that the document editor asks for: diagram pictures, record fields,
 * data sets, tables that become data (ADR 0104, ADR 0127, ADR 0145).
 */
import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import {
  TERMS_SET_NAME,
  TERM_FIELD,
  TERM_RECORD_TYPE,
  diagramHash,
  isNodeId,
  mermaidConfig,
  nodeIdFromRandomBytes,
  readImageInfo,
  readSvgSize,
  resolveDiagramTheme,
  termTypeProblems,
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
): Promise<boolean> {
  return typeTable(root, edited, table, undone, {
    type: setup.name,
    // A type without a key field gets Stanza's own key in each row (ADR 0108).
    keys: setup.key === undefined,
    steps: tableDataSteps(setup),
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

/**
 * The table that Define term made at the end of the document becomes the project's list of terms
 * (ADR 0158): the record type `term`, unless the project has one that fits, and `terms: terms` in
 * `stanza.yaml`, and the type and set in the table's annotation. A message offers Undo, as Set
 * column types does (ADR 0145).
 */
export async function makeTermsList(
  root: vscode.Uri,
  edited: EditedText,
  table: { readonly id: string },
  types: readonly RecordType[],
  undone: () => Promise<void>,
): Promise<boolean> {
  const existing = types.find((type) => type.name === TERM_RECORD_TYPE);
  if (
    existing !== undefined &&
    (termTypeProblems(existing).length > 0 || existing.key !== TERM_FIELD)
  ) {
    await vscode.window.showWarningMessage(
      `Stanza: the table of terms is made, but the project's record type ${TERM_RECORD_TYPE} is not one of terms keyed by their term. Give it a type of terms, and name its set in "terms" in stanza.yaml.`,
    );
    return false;
  }
  const steps: DataStep[] = [
    ...(existing === undefined
      ? [
          {
            part: { part: 'record-type', recordType: TERM_RECORD_TYPE },
            change: {
              kind: 'add',
              value: {
                label: 'Term',
                key: TERM_FIELD,
                fields: {
                  term: { type: 'text', required: true },
                  definition: { type: 'rich-text' },
                  forms: { type: 'list', of: 'text' },
                },
              },
            },
          } as const,
        ]
      : []),
    { part: { part: 'terms' }, change: { kind: 'add', value: TERMS_SET_NAME } },
  ];
  return typeTable(root, edited, table, undone, {
    type: TERM_RECORD_TYPE,
    keys: false,
    set: TERMS_SET_NAME,
    steps,
    said: `the table Terms is the project's list of terms: each row is a term with its definition, and "terms: ${TERMS_SET_NAME}" in stanza.yaml names it.`,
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
  const written = steps === undefined ? undefined : await writeProjectFilesKept(root, () => steps);
  if (written !== undefined && 'refused' in written) return refuse(written.refused);
  if (edited.text() !== before || !(await edited.apply(typed))) {
    return refuse(
      written === undefined
        ? 'The document changed meanwhile.'
        : `${named(written.files)} changed, but the document changed meanwhile: add type="${type}" to the table by hand.`,
    );
  }
  void vscode.window
    .showInformationMessage(`Stanza: ${typing.said}`, 'Undo')
    .then(async (chosen) => {
      if (chosen !== 'Undo') return;
      const reason =
        written === undefined ? undefined : await restoreProjectFiles(root, written.files);
      const untyped = withTableType(edited.text(), table.id, { keyAdded: keys });
      if (untyped !== undefined) await edited.apply(untyped);
      await undone();
      if (reason !== undefined) await vscode.window.showWarningMessage(`Stanza: ${reason}`);
    });
  return true;
}
