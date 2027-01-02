import * as vscode from 'vscode';
import { DEFAULT_PAGE_TEMPLATE_NAME, PAGE_TEMPLATE_FIELD } from '@stanza/core';
import { editProjectFiles, renameFrontMatterValue } from '@stanza/format';
import { PROJECT_FILE, layoutUses, loadProject } from '@stanza/project';
import { replaceText } from './declare-variant.js';
import { storageOf, uriInProject } from './project-files.js';
import { changedFiles, readProjectFiles, type WrittenFile } from './record-setup.js';
import { normalized } from './review.js';

/**
 * The files that go along with the new name of a page layout (ADR 0217): the documents that name
 * it in their front matter, and the default in `keimeno.yaml`. They are saved, as the other files
 * that the editors change together are, and they follow Undo and Redo of the stylesheet.
 */

/** The files that a new name changes, or why the layout cannot be renamed. */
export async function planLayoutRename(
  root: vscode.Uri,
  from: string,
  to: string,
): Promise<{ readonly refused: string } | { readonly files: readonly WrittenFile[] }> {
  const storage = storageOf(root);
  const { settings, stylesheet, documents } = await loadProject(storage);
  if (settings === undefined || stylesheet === undefined) {
    return {
      refused: 'The project has errors, so the documents that use the layout cannot be known.',
    };
  }
  const files: WrittenFile[] = [];
  const own = settings.defaults.pageTemplate;
  // A document that names no layout has "page", unless the project says otherwise.
  if ((own ?? DEFAULT_PAGE_TEMPLATE_NAME) === from) {
    const project = await readProjectFiles(root);
    const edit = editProjectFiles(project, [
      {
        part: { part: 'default', name: PAGE_TEMPLATE_FIELD },
        change: { kind: own === undefined ? 'add' : 'set', value: to },
      },
    ]);
    if (!edit.ok) return { refused: edit.message };
    files.push(...changedFiles(project, edit));
  }
  for (const path of layoutUses(settings, documents).named.get(from) ?? []) {
    const before = normalized(await storage.readText(path));
    const after = renameFrontMatterValue(before, PAGE_TEMPLATE_FIELD, from, to);
    if (after === undefined) {
      return { refused: `The layout that ${path} names could not be changed; change it by hand.` };
    }
    files.push({ path, before, after });
  }
  const unsaved = files.filter(({ path }) =>
    vscode.workspace.textDocuments.some(
      (document) =>
        document.isDirty && document.uri.toString() === uriInProject(root, path).toString(),
    ),
  );
  return unsaved.length === 0
    ? { files }
    : {
        refused: `${unsaved.map(({ path }) => path).join(', ')} ${unsaved.length === 1 ? 'has' : 'have'} changes that are not saved. Save or undo them first.`,
      };
}

/** The new name of a layout once it is made, with the files that went along. */
export class LayoutRename {
  /** Whether the files have the new name now. */
  private there = false;

  constructor(
    private readonly options: {
      readonly root: vscode.Uri;
      readonly from: string;
      readonly to: string;
      readonly files: readonly WrittenFile[];
      /** The text of the stylesheet before the change, and after it. */
      readonly before: string;
      readonly after: string;
    },
  ) {}

  /** Writes the new name in the files; the reason when one could not be written. */
  async make(): Promise<string | undefined> {
    this.there = true;
    return this.write(true);
  }

  /** Writes the old name again in the files. */
  async takeBack(): Promise<string | undefined> {
    this.there = false;
    return this.write(false);
  }

  /** After an Undo or a Redo gave the stylesheet `text`: gives the files the name that it has. */
  async follow(
    text: string,
  ): Promise<{ readonly reason?: string; readonly save: true } | undefined> {
    const { before, after } = this.options;
    if (text !== (this.there ? before : after)) return undefined;
    const reason = await (this.there ? this.takeBack() : this.make());
    return { ...(reason === undefined ? {} : { reason }), save: true };
  }

  private async write(forward: boolean): Promise<string | undefined> {
    const { root, files } = this.options;
    const [from, to] = forward
      ? [this.options.from, this.options.to]
      : [this.options.to, this.options.from];
    const kept: string[] = [];
    for (const file of files) {
      let document: vscode.TextDocument;
      try {
        document = await vscode.workspace.openTextDocument(uriInProject(root, file.path));
      } catch {
        kept.push(file.path);
        continue;
      }
      const now = normalized(document.getText());
      const [old, next] = forward ? [file.before, file.after] : [file.after, file.before];
      // A document that was edited since gets only the name; the project file is as it was or stays.
      const text =
        now === old
          ? next
          : file.path === PROJECT_FILE
            ? undefined
            : renameFrontMatterValue(now, PAGE_TEMPLATE_FIELD, from, to);
      if (now === next) continue;
      const unsaved = document.isDirty;
      if (
        text === undefined ||
        !(await replaceText(document, now, text)) ||
        // What the author has not saved stays unsaved.
        (!unsaved && !(await document.save()))
      ) {
        kept.push(file.path);
      }
    }
    return kept.length === 0
      ? undefined
      : `${kept.join(', ')} could not be changed; change the layout there by hand.`;
  }
}
