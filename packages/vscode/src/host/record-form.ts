/**
 * A table of data becomes sections, and sections a table (ADR 0179), as the document editor asks
 * for it: the plan that its form shows, and the change of the document, of the other documents
 * with references to the records, and of the project's files, with one Undo for all.
 */
import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import { isNodeId, nodeIdFromRandomBytes, recordField } from '@stanza/core';
import { parseDocument, serializeDocument, type DataStep } from '@stanza/format';
import {
  planRecordForm,
  type LoadedProject,
  type RecordFormChange,
  type RecordFormRefused,
} from '@stanza/project';
import type { RecordFormRequest, RecordFormView } from '../shared/protocol.js';
import { fieldDeclaration } from './field-change.js';
import type { EditedText } from './project-edits.js';
import { replaceText } from './declare-variant.js';
import { uriInProject } from './project-files.js';
import { restoreProjectFiles, writeProjectFilesKept, type WrittenFile } from './record-setup.js';
import { normalized, reviewText } from './review.js';

/** The plan of a request, for the document at `path` with this text. */
function planOf(
  project: LoadedProject,
  path: string,
  text: string,
  request: RecordFormRequest,
): RecordFormChange | RecordFormRefused {
  const { settings, documents, data } = project;
  // Without the documents of the project, the references in them would be left behind.
  if (settings === undefined || !documents.some((each) => each.path === path)) {
    return {
      refused:
        'The project could not be read, so the references to them are not known. Put its problems right first.',
    };
  }
  if (!reviewText(text).ok) {
    return { refused: 'Format the document first (Stanza: Format), so that only this changes.' };
  }
  const { id, into, title, body } = request;
  if (!isNodeId(id)) return { refused: 'It has no ID yet. Format the document first.' };
  const columns =
    title === undefined ? undefined : { title, ...(body !== undefined ? { body } : {}) };
  return planRecordForm(
    { settings, documents, data },
    path,
    parseDocument(text).document,
    into === 'table' ? { into, id } : { into, id, ...(columns !== undefined ? { columns } : {}) },
    () => nodeIdFromRandomBytes(randomBytes(10)),
  );
}

const named = (field: { readonly name: string; readonly label: string }) => ({
  name: field.name,
  label: field.label,
});

/** What the form in the Properties tab shows of a request, without changing anything. */
export function recordFormView(
  project: LoadedProject,
  path: string,
  text: string,
  request: RecordFormRequest,
): RecordFormView {
  const plan = planOf(project, path, text, request);
  const choices = 'refused' in plan ? plan.choices : plan.sections?.choices;
  const columns = 'refused' in plan ? plan.columns : plan.sections?.columns;
  const asked =
    choices === undefined || columns === undefined
      ? {}
      : {
          titles: choices.titles.map(named),
          bodies: choices.bodies.map(named),
          bodyOptional: choices.bodyOptional,
          title: columns.title,
          ...(columns.body !== undefined ? { body: columns.body } : {}),
        };
  const { id, into } = request;
  if ('refused' in plan) return { id, into, ...asked, refused: plan.refused };
  const { sections } = plan;
  return {
    id,
    into,
    ...asked,
    records: plan.records,
    references: plan.references,
    others: plan.others.map((each) => ({ path: each.path, count: each.count })),
    label: plan.recordType.label,
    set: plan.set,
    ...(plan.leaves !== undefined ? { leaves: plan.leaves } : {}),
    ...(sections !== undefined
      ? {
          heading: sections.heading,
          added: sections.added,
          moved: sections.moved,
          ...(sections.richer !== undefined ? { richer: sections.richer } : {}),
        }
      : {}),
  };
}

/** The changes of the project's files: a column that gets paragraphs, and an entry that goes. */
function projectSteps(plan: RecordFormChange): DataStep[] {
  const { recordType, entry, sections } = plan;
  const field =
    sections?.richer === undefined ? undefined : recordField(recordType, sections.richer);
  return [
    ...(field === undefined
      ? []
      : [
          {
            part: { part: 'field', recordType: recordType.name, field: field.name },
            change: {
              kind: 'set',
              value: fieldDeclaration({
                name: field.name,
                label: field.label,
                type: { kind: 'rich-text' },
                required: field.required,
              }),
            },
          } as const,
        ]),
    ...(entry === undefined
      ? []
      : [{ part: { part: 'data-set', set: entry }, change: { kind: 'remove' } } as const]),
  ];
}

const paths = (files: readonly { readonly path: string }[]): string => {
  const [last, ...rest] = files.map((file) => file.path).reverse();
  return rest.length === 0 ? (last ?? '') : `${rest.reverse().join(', ')} and ${last ?? ''}`;
};

/** What the message says of a change. */
function said(plan: RecordFormChange, saved: readonly WrittenFile[]): string {
  const { records, sections } = plan;
  const what =
    sections === undefined
      ? `${records === 1 ? 'the section is' : `the ${String(records)} sections are`} one table now.`
      : `"${sections.heading}" has ${records === 1 ? 'a section' : `${String(records)} sections`} now, one for each row.`;
  const count = plan.references + plan.others.reduce((sum, each) => sum + each.count, 0);
  const follow =
    count === 0
      ? ''
      : ` ${count === 1 ? 'The reference to them follows.' : `The ${String(count)} references to them follow.`}`;
  const files = saved.length === 0 ? '' : ` Changed and saved ${paths(saved)} too.`;
  return `${what}${follow}${files}`;
}

/**
 * Carries out a request: first the project's files and the other documents, saved, then this
 * document as one edit. Nothing is done when one of them has unsaved changes, and what was written
 * is put back when a later one cannot be. A message says what changed, with Undo. Says whether it
 * did.
 */
export async function changeRecordForm(
  root: vscode.Uri,
  project: LoadedProject,
  path: string,
  edited: EditedText,
  request: RecordFormRequest,
  /** Called after Undo, to read the project again. */
  undone: () => Promise<void>,
): Promise<boolean> {
  const refuse = async (reason: string): Promise<false> => {
    await vscode.window.showWarningMessage(
      `Stanza: the ${request.into === 'sections' ? 'table was not turned into sections' : 'sections were not turned into a table'}. ${reason}`,
    );
    return false;
  };
  const before = edited.text();
  const plan = planOf(project, path, before, request);
  if ('refused' in plan) return refuse(plan.refused);

  // Every document is looked at before the first is written.
  const others: { readonly document: vscode.TextDocument; readonly file: WrittenFile }[] = [];
  for (const other of plan.others) {
    const document = await vscode.workspace.openTextDocument(uriInProject(root, other.path));
    if (document.isDirty) {
      return refuse(
        `${other.path} has references to them and changes that are not saved. Save or undo them first.`,
      );
    }
    const now = normalized(document.getText());
    const loaded = project.documents.find((each) => each.path === other.path);
    if (loaded === undefined || serializeDocument(loaded.document) !== now) {
      return refuse(
        `${other.path} has references to them. Format it first (Stanza: Format), so that only those change.`,
      );
    }
    const after = serializeDocument(other.document);
    others.push({ document, file: { path: other.path, before: now, after } });
  }
  const written: WrittenFile[] = [];
  const back = async (reason: string): Promise<false> => {
    const kept = await restoreProjectFiles(root, written);
    return refuse(kept === undefined ? reason : `${reason} ${kept}`);
  };
  const steps = projectSteps(plan);
  if (steps.length > 0) {
    const files = await writeProjectFilesKept(root, () => steps);
    if ('refused' in files) return refuse(files.refused);
    written.push(...files.files);
  }
  for (const { document, file } of others) {
    if (!(await replaceText(document, file.before ?? '', file.after)) || !(await document.save())) {
      return back(`${file.path} could not be changed.`);
    }
    written.push(file);
  }
  const after = serializeDocument(plan.document);
  if (edited.text() !== before || !(await edited.apply(after))) {
    return back('The document changed meanwhile.');
  }

  void vscode.window
    .showInformationMessage(`Stanza: ${said(plan, written)}`, 'Undo')
    .then(async (chosen) => {
      if (chosen !== 'Undo') return;
      // All or nothing: the references of the others fit one form of this document only.
      if (edited.text() !== after) {
        await vscode.window.showWarningMessage(
          written.length === 0
            ? 'Stanza: the document changed since, so nothing was undone. Undo it with Ctrl+Z.'
            : `Stanza: the document changed since, so nothing was undone, in ${paths(written)} neither. Take back the later changes with Ctrl+Z first, or turn it back in the Properties tab.`,
        );
        return;
      }
      const reason = await restoreProjectFiles(root, written);
      await edited.apply(before);
      await undone();
      if (reason !== undefined) await vscode.window.showWarningMessage(`Stanza: ${reason}`);
    });
  return true;
}
