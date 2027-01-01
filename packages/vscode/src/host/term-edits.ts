/**
 * Define term for a list of terms kept outside the document in hand (ADR 0159): the term added to
 * the table of the terms document with the definition given in place (ADR 0163), or the terms
 * document made with the record type `term` and `terms: terms` when the project has no list yet,
 * with Undo.
 */
import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import {
  TERMS_SET_NAME,
  TERM_FIELD,
  TERM_RECORD_TYPE,
  mapDocumentLinks,
  nodeIdFromRandomBytes,
  relativeReferenceFile,
  rowTarget,
  termTypeProblems,
  type RecordType,
} from '@stanza/core';
import { parseDocument, serializeDocument, type DataStep } from '@stanza/format';
import { newTermsDocument, termsDocumentPath, withTerm, type LoadedProject } from '@stanza/project';
import { replaceText } from './declare-variant.js';
import { uriInProject } from './project-files.js';
import { restoreProjectFiles, writeProjectFilesKept, type WrittenFile } from './record-setup.js';
import { normalized } from './review.js';

/** What Define term did to the files of the project, to say it and to take it back. */
export interface TermAddition {
  /** The reference to the term, from the document in hand. */
  readonly href: string;
  /** The document of the terms and the row of the term, to open it there. */
  readonly path: string;
  readonly target: string;
  /** The files written, to take them back, and what to say about them. */
  readonly written: readonly WrittenFile[];
  readonly said: string;
}

/** Where the list of terms is, as the project was read. */
type TermsPlace =
  | { readonly kind: 'none' }
  | {
      readonly kind: 'table';
      readonly path: string;
      readonly id: string;
      readonly type: RecordType;
    }
  | { readonly kind: 'elsewhere'; readonly path: string; readonly said: string };

function termsPlace(project: LoadedProject): TermsPlace {
  const terms = project.settings?.terms;
  if (terms === undefined) return { kind: 'none' };
  const loaded = project.data.find((each) => each.catalogued && each.name === terms);
  if (loaded === undefined) {
    return {
      kind: 'elsewhere',
      path: 'keimeno.yaml',
      said: `"terms" names the set ${terms}, which no table holds. Correct "terms" in keimeno.yaml.`,
    };
  }
  const { source } = loaded;
  const type = loaded.set.type;
  if (source.kind === 'table') {
    return { kind: 'table', path: source.document, id: source.id, type };
  }
  if (source.kind === 'tables' && source.tables[0] !== undefined) {
    const table = source.tables[0];
    return { kind: 'table', path: table.document, id: table.id, type };
  }
  return {
    kind: 'elsewhere',
    path: loaded.file,
    said: `The terms are kept in ${loaded.file}. Add the term there, then make a reference to it.`,
  };
}

/** The steps that make the record type `term`, unless the project has it, and `terms: terms`. */
function termsListSteps(types: readonly RecordType[]): readonly DataStep[] | { refused: string } {
  const existing = types.find((type) => type.name === TERM_RECORD_TYPE);
  if (existing !== undefined) {
    if (termTypeProblems(existing).length > 0 || existing.key !== TERM_FIELD) {
      return {
        refused: `The project's record type ${TERM_RECORD_TYPE} is not one of terms keyed by their term. Give it a type of terms, or name a list of terms in "terms" in keimeno.yaml.`,
      };
    }
    return [{ part: { part: 'terms' }, change: { kind: 'add', value: TERMS_SET_NAME } }];
  }
  return [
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
    },
    { part: { part: 'terms' }, change: { kind: 'add', value: TERMS_SET_NAME } },
  ];
}

/** Whether a file of the project exists. */
async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

/**
 * Adds a term to the project's list of terms kept outside the document at `from` (ADR 0159), or
 * makes the terms document when the project has none. Gives what it did, or why it did not.
 */
export async function addTerm(
  root: vscode.Uri,
  project: LoadedProject,
  from: string,
  term: string,
  key: string | undefined,
  /** The definition the author gave in place (ADR 0163), as plain text; empty for none. */
  definition = '',
): Promise<TermAddition | { readonly refused: string; readonly open?: string }> {
  const write = definition === '' ? ' Write its definition there.' : '';
  const place = termsPlace(project);
  if (place.kind === 'elsewhere') return { refused: place.said, open: place.path };
  const href = (path: string, target: string): string =>
    `${relativeReferenceFile(from, path)}#${target}`;

  if (place.kind === 'none') {
    const path = termsDocumentPath(project.documents.map((each) => each.path));
    const uri = uriInProject(root, path);
    if (await exists(uri)) return { refused: `${path} is there already, but not as a document.` };
    const steps = termsListSteps(project.settings?.recordTypes ?? []);
    if ('refused' in steps) return steps;
    const written = await writeProjectFilesKept(root, () => steps);
    if ('refused' in written) return written;
    const id = nodeIdFromRandomBytes(randomBytes(10));
    const text = newTermsDocument(id, term, definition);
    try {
      await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(text));
    } catch {
      const reason = await restoreProjectFiles(root, written.files);
      return { refused: `Could not write ${path}.${reason === undefined ? '' : ` ${reason}`}` };
    }
    const target = rowTarget(id, term);
    return {
      href: href(path, target),
      path,
      target,
      written: [...written.files, { path, before: undefined, after: text }],
      said: `${term} is the first term of ${path}, the project's list of terms, and "terms: ${TERMS_SET_NAME}" in keimeno.yaml names it.${write}`,
    };
  }

  if (place.path === from) {
    return {
      refused:
        'The list of terms is a table in this document: add the first term to it, and Define term adds the others.',
    };
  }
  const uri = uriInProject(root, place.path);
  const document = await vscode.workspace.openTextDocument(uri);
  if (document.isDirty) {
    return { refused: `Save ${place.path} first, so that the new term is saved with it.` };
  }
  const before = normalized(document.getText());
  const added = withTerm(before, {
    table: place.id,
    type: place.type,
    term,
    definition,
    ...(key !== undefined ? { key } : {}),
  });
  if ('refused' in added) return { refused: added.refused, open: place.path };
  const target = rowTarget(place.id, added.key);
  if (!added.added) {
    return {
      href: href(place.path, target),
      path: place.path,
      target,
      written: [],
      said: `${term} is in ${place.path} already; the selection refers to it.`,
    };
  }
  if (!(await replaceText(document, before, added.text)) || !(await document.save())) {
    return { refused: `Could not add ${term} to ${place.path}.` };
  }
  return {
    href: href(place.path, target),
    path: place.path,
    target,
    written: [{ path: place.path, before, after: added.text }],
    said: `added ${term} to ${place.path}, in its place among the terms.${write}`,
  };
}

/** Takes back what Define term wrote; the reason when a file changed since. */
export async function undoTerm(
  root: vscode.Uri,
  addition: TermAddition,
): Promise<string | undefined> {
  return addition.written.length === 0 ? undefined : restoreProjectFiles(root, addition.written);
}

/**
 * The text of a document without the links to `href`, their text kept, for the Undo of Define
 * term; undefined when it has none, or is not in canonical form, so that only the links change.
 */
export function withoutLinks(text: string, href: string): string | undefined {
  const { document } = parseDocument(text);
  if (serializeDocument(document) !== text) return undefined;
  const changed = serializeDocument(
    mapDocumentLinks(document, (each) => (each === href ? undefined : each)),
  );
  return changed === text ? undefined : changed;
}
