import {
  hasTitleMatter,
  newDocumentFileName,
  nextDocumentKey,
  nodeIdFromRandomBytes,
  recordField,
  resolvePageTemplate,
  type Block,
  type Document,
  type HeadingLevel,
  type MetaValue,
  type NodeId,
  type RawValue,
} from '@stanza/core';
import { serializeDocument } from '@stanza/format';
import { DOCUMENT_SUFFIX } from './files.js';
import { loadProject } from './load.js';
import { firstDocument, names, slugOf, type NewProjectOptions } from './new-project.js';
import type { ProjectStorage } from './storage.js';
import { applyDocumentListPlan, planDocumentAppend } from './document-list.js';

export interface NewDocumentOptions extends NewProjectOptions {
  /** The document type of the new document (ADR 0109), if it has one. */
  readonly type?: string;
}

export type NewDocumentResult =
  | {
      readonly ok: true;
      readonly document: string;
      /** The key a numbered document was given, such as `0042`. */
      readonly key?: string;
    }
  | { readonly ok: false; readonly reason: 'empty-title' }
  | { readonly ok: false; readonly reason: 'exists'; readonly existing: string }
  /** The project does not load, so its document types and numbers are not known. */
  | { readonly ok: false; readonly reason: 'project' }
  | { readonly ok: false; readonly reason: 'unknown-type'; readonly types: readonly string[] };

const DOCUMENTS_DIR = 'documents';

/**
 * A new document of a type (ADR 0109): `type` and the next number in the front matter, the title
 * as its heading, and the sections the type requires as headings.
 */
function typedDocument(
  title: string,
  type: string,
  fields: Readonly<Record<string, MetaValue>>,
  sections: readonly { readonly heading: string; readonly level: number }[],
  id: () => NodeId,
): string {
  const heading = (text: string, level: number): Block => ({
    type: 'heading',
    level: Math.min(Math.max(level, 1), 6) as HeadingLevel,
    id: id(),
    content: [{ type: 'text', text, marks: [] }],
  });
  const document: Document = {
    meta: { title, type, fields },
    blocks: [heading(title, 1), ...sections.map((s) => heading(s.heading, s.level))],
  };
  return serializeDocument(document);
}

/**
 * Adds a document to a project, next to the first one (ADR 0044). With a type, the document is
 * made as the type says: its number, its sections and its file name (ADR 0109). It writes nothing
 * when a file of that name exists already.
 */
export async function addDocument(
  storage: ProjectStorage,
  options: NewDocumentOptions,
): Promise<NewDocumentResult> {
  const title = options.title.trim().replace(/\s+/g, ' ');
  if (title === '') return { ok: false, reason: 'empty-title' };
  const newId = (): NodeId => nodeIdFromRandomBytes(options.randomBytes());

  let path: string;
  let text: string;
  let key: string | undefined;
  if (options.type === undefined) {
    path = `${DOCUMENTS_DIR}/${slugOf(title)}${DOCUMENT_SUFFIX}`;
    text = firstDocument(title, newId(), await titleShown(storage));
  } else {
    const loaded = await loadProject(storage);
    if (loaded.settings === undefined || loaded.stylesheet === undefined) {
      return { ok: false, reason: 'project' };
    }
    const types = loaded.settings.documentTypes ?? [];
    const type = types.find((each) => each.name === options.type);
    if (type === undefined) {
      return { ok: false, reason: 'unknown-type', types: types.map((each) => each.name) };
    }
    const record = loaded.settings.recordTypes?.find((each) => each.name === type.record);
    key = nextDocumentKey(
      record,
      loaded.documents
        .filter(({ document }) => document.meta.type === type.name)
        .map(({ document }) => document),
    );
    const keyField = record?.key === undefined ? undefined : recordField(record, record.key);
    const fields: Record<string, MetaValue> =
      key !== undefined && keyField !== undefined ? { [keyField.name]: key } : {};
    path = `${DOCUMENTS_DIR}/${newDocumentFileName(type, title, new Map<string, RawValue>(Object.entries(fields)))}`;
    text = typedDocument(
      title,
      type.name,
      fields,
      type.sections.filter((section) => section.required),
      newId,
    );
  }

  const slash = path.lastIndexOf('/');
  if ((await names(storage, path.slice(0, slash))).includes(path.slice(slash + 1))) {
    return { ok: false, reason: 'exists', existing: path };
  }
  const plan = await planDocumentAppend(storage, path);
  await storage.writeText(path, text);
  await applyDocumentListPlan(storage, plan);
  return { ok: true, document: path, ...(key !== undefined ? { key } : {}) };
}

/**
 * Whether a new document's page template shows its title (ADR 0144): the template the project's
 * defaults choose, else `page`. False when the project cannot be read, so the title is a heading.
 */
async function titleShown(storage: ProjectStorage): Promise<boolean> {
  const loaded = await loadProject(storage);
  if (loaded.settings === undefined || loaded.stylesheet === undefined) return false;
  const name = loaded.settings.defaults.pageTemplate;
  const template = resolvePageTemplate(loaded.stylesheet, name);
  return template !== undefined && hasTitleMatter(template);
}
