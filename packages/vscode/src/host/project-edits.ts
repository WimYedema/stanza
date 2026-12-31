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
  inlineText,
} from '@stanza/core';
import {
  parseDocument,
  idPrefix,
  planRecordSetup,
  headingField,
  titleSaid,
  withSectionData,
  withoutSectionData,
  serializeDocument,
  withTableData,
  withoutTableData,
  type DataStep,
} from '@stanza/format';
import { storeDiagramPicture, typeFilePath } from '@stanza/project';
import type { FieldDraft } from '../shared/data-protocol.js';
import type { WebviewMessage } from '../shared/protocol.js';
import type { FiledEdit, FollowedEdit } from './undone-files.js';
import { reasonOf } from './errors.js';
import {
  addFieldSteps,
  createDataSetSteps,
  sectionDataSteps,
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

type TypedField = Pick<RecordType['fields'][number], 'name' | 'label' | 'type'>;

/** The document with a table's type and set given, or taken off with the key column it was given. */
function withTableType(
  text: string,
  id: string,
  change:
    | {
        readonly type: string;
        readonly keys: boolean;
        readonly set?: string;
        /** The fields of the type, whose units go out of the values (ADR 0188). */
        readonly fields: readonly TypedField[];
      }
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
      change.fields,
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
  filed: (edit: Omit<FiledEdit, 'root' | 'used' | 'missing'>) => FollowedEdit,
  /** Whether a type of the name is there that nothing uses, to be written again (B-441). */
  replacing = false,
): Promise<boolean> {
  return typeTable(root, edited, table, undone, {
    type: setup.name,
    fields: setup.fields,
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
    fields: recordType.fields,
    keys: recordType.key === undefined,
    ...(set !== undefined ? { set } : {}),
    said: `each row of the table is a ${recordType.label}, in the set ${set ?? recordType.name}.`,
  });
}

/** What `typeTable` writes: the type and set, the edit of the project, and what it says it did. */
interface TableTyping {
  readonly type: string;
  readonly fields: readonly TypedField[];
  /** Whether each row gets a key of Stanza's own, as a type without a key field needs. */
  readonly keys: boolean;
  /** The set of the table's rows, when it is not the one named after the type. */
  readonly set?: string;
  /** The change of the project's files, if any. */
  readonly steps?: readonly DataStep[];
  /** A type that nothing uses, which the change writes again (B-441). */
  readonly replacing?: string;
  /** Called with the edit and the files written with it. */
  readonly filed?: (edit: Omit<FiledEdit, 'root' | 'used' | 'missing'>) => FollowedEdit;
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
  const { type, keys, fields } = typing;
  const typed = withTableType(before, table.id, {
    type,
    keys,
    fields,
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
      // The text as it was has the units that went out of the values.
      const untyped =
        edited.text() === typed
          ? before
          : withTableType(edited.text(), table.id, { keyAdded: keys });
      if (untyped !== undefined) await edited.apply(untyped);
      await undone();
      if (reason !== undefined) await vscode.window.showWarningMessage(`Stanza: ${reason}`);
    });
  return true;
}

/** What the sections under a heading become: a new type, or one that the project has. */
export type SectionTyping =
  | {
      readonly kind: 'new';
      readonly name: string;
      readonly label: string;
      /** The properties, besides the title and the text that every section has. */
      readonly fields: readonly FieldDraft[];
      /** What the IDs start with, when the sections get them. */
      readonly prefix?: string;
      /** The property that the author added, whose empty line Undo takes back. */
      readonly property?: string;
      /** Whether a type of the name is there that nothing uses, to be written again (B-441). */
      readonly replacing: boolean;
    }
  | {
      readonly kind: 'existing';
      readonly recordType: RecordType;
      /** The set of the sections, when it is not the one named after the type. */
      readonly set?: string;
    };

/**
 * The sections under a heading get properties (ADR 0177): the record type in a file of its own,
 * saved, unless the project has it; then `records="…"` on the heading and the IDs, as one edit of
 * the document. A message says what was written, with Undo, which takes back both and keeps what
 * the author wrote since. Says whether it did.
 */
export async function makeSectionData(
  root: vscode.Uri,
  edited: EditedText,
  under: string,
  typing: SectionTyping,
  /** Called after Undo, to read the project again. */
  undone: () => Promise<void>,
  /** Called with the edit and the files written with it, so that they follow Ctrl+Z (B-489). */
  filed: (edit: Omit<FiledEdit, 'root' | 'used' | 'missing'>) => FollowedEdit,
): Promise<boolean> {
  const refuse = async (reason: string): Promise<false> => {
    await vscode.window.showWarningMessage(
      `Stanza: the sections were not given properties. ${reason}`,
    );
    return false;
  };
  const before = edited.text();
  if (!reviewText(before).ok) {
    return refuse(
      'Format the document first (Stanza: Format), so that only these sections change.',
    );
  }
  const { document } = parseDocument(before);
  const area = document.blocks.find((block) => block.type === 'heading' && block.id === under);
  const id = area?.id;
  if (area?.type !== 'heading' || id === undefined) {
    return refuse('The heading above them is not in the document any more.');
  }
  const type = typing.kind === 'new' ? typing.name : typing.recordType.name;
  const prefix = typing.kind === 'new' ? typing.prefix : idPrefix(typing.recordType);
  const title = typing.kind === 'new' ? undefined : headingField(typing.recordType);
  const made = withSectionData(document, {
    under: id,
    recordType: type,
    ...(title === undefined ? {} : titleSaid(title)),
    ...(typing.kind === 'existing' && typing.set !== undefined ? { set: typing.set } : {}),
    ...(prefix !== undefined ? { prefix } : {}),
  });
  if (made === undefined) return refuse('They have properties already.');
  const written =
    typing.kind === 'existing'
      ? undefined
      : await writeProjectFilesKept(
          root,
          () => sectionDataSteps(typing),
          typing.replacing ? typing.name : undefined,
        );
  if (written !== undefined && 'refused' in written) return refuse(written.refused);
  const after = serializeDocument(made.document);
  if (edited.text() !== before || !(await edited.apply(after))) {
    return refuse(
      written === undefined
        ? 'The document changed meanwhile.'
        : `${named(written.files)} changed, but the document changed meanwhile: add records="${type}" to the heading by hand.`,
    );
  }
  const followed =
    written === undefined ? undefined : filed({ before, after, files: written.files });
  const above = area.content.map(inlineText).join('').trim();
  const count = made.sections;
  const ids = made.ids.length === 0 ? '' : ` New IDs: ${made.ids.join(', ')}.`;
  const sections = `the ${count === 1 ? 'section' : `${String(count)} sections`} under "${above}"`;
  const have = count === 1 ? 'has' : 'have';
  const said =
    typing.kind === 'existing'
      ? `${sections} ${have} the properties of ${typing.recordType.label} now.${ids}`
      : `${sections} ${have} ${propertiesNamed(typing.fields)} now. Their type is in ${typeFilePath(type)}, which is saved.${ids}`;
  void vscode.window.showInformationMessage(`Stanza: ${said}`, 'Undo').then(async (chosen) => {
    if (chosen !== 'Undo') return;
    const reason = await followed?.takeBack();
    const without = withoutSectionData(parseDocument(edited.text()).document, {
      under: id,
      ids: made.ids,
      ...(typing.kind === 'new' && typing.property !== undefined
        ? { property: typing.property }
        : {}),
    });
    await edited.apply(serializeDocument(without));
    await undone();
    if (reason !== undefined) await vscode.window.showWarningMessage(`Stanza: ${reason}`);
  });
  return true;
}

/** "the property Priority", "the properties Priority and Owner". */
function propertiesNamed(fields: readonly FieldDraft[]): string {
  const labels = fields.map((field) => field.label);
  const last = labels.pop();
  if (last === undefined) return 'properties';
  return labels.length === 0
    ? `the property ${last}`
    : `the properties ${labels.join(', ')} and ${last}`;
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
