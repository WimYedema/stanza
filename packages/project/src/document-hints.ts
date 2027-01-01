/**
 * The hints of the documents of a project (ADR 0152), for `stanza hints`: every detector of `core`
 * over every block, as the Hints tab has them, with the line of each block, so that a project can
 * be looked through after an update. Hints are not checks: they change nothing and fail nothing.
 */
import {
  BUILT_IN_PAGE_TEMPLATE,
  PAGE_TEMPLATE_FIELD,
  applyDefaults,
  findHints,
  findRecordHints,
  recordAreas,
  findTitleHints,
  findTypedReferences,
  hasTitleMatter,
  isRecordHeadingAt,
  resolvePageTemplate,
  typedTarget,
  typedTargets,
  withStyledRecordHeadings,
  typedText,
  typedTextsOf,
  type Document,
  type HintKind,
  type ProjectSettings,
  type RecordHintContext,
  type Stylesheet,
  type TitleHintContext,
  type TitleProperty,
} from '@stanza/core';
import { blockStartLines } from '@stanza/format';
import type { LoadedProject } from './load.js';
import type { ProjectStorage } from './storage.js';

/** A hint of a document: where it is, its kind and what it offers. */
export interface ProjectHint {
  readonly path: string;
  /** The line of the block, from 1. */
  readonly line?: number;
  readonly kind: HintKind;
  readonly label: string;
}

/** What the record hints of a document read: its type, and the records of its type. */
function recordContext(document: Document, settings: ProjectSettings): RecordHintContext {
  const typed = document.meta.type !== undefined;
  const { areas } = recordAreas(document, {
    recordTypes: settings.recordTypes ?? [],
    documentTypes: settings.documentTypes ?? [],
  });
  const rule = settings.documentTypes?.find((type) => type.name === document.meta.type)?.records;
  const lists =
    rule === undefined
      ? areas
      : [{ name: rule.type, records: rule, first: 0, last: document.blocks.length }];
  return {
    typed,
    records: lists.flatMap(({ name, records, first, last }) => {
      const type = settings.recordTypes?.find((each) => each.name === name);
      if (type === undefined) return [];
      const fields = new Set(type.fields.map((field) => field.name));
      return [{ level: records.level, recordType: name, fields, first, last }];
    }),
  };
}

/** What the title hints of a document read: its page template, and the project's fields. */
function titleContext(
  document: Document,
  settings: ProjectSettings,
  stylesheet: Stylesheet,
): TitleHintContext {
  const meta = applyDefaults(settings, document.meta);
  const name = meta.fields[PAGE_TEMPLATE_FIELD];
  const template =
    (typeof name === 'string' ? resolvePageTemplate(stylesheet, name) : undefined) ??
    resolvePageTemplate(stylesheet) ??
    BUILT_IN_PAGE_TEMPLATE;
  const properties = new Map<string, TitleProperty>();
  for (const [field, declaration] of settings.fields ?? []) {
    const property = { key: `field:${field}`, list: declaration.type === 'list' };
    properties.set(field.toLowerCase(), property);
    if (declaration.label !== undefined) properties.set(declaration.label.toLowerCase(), property);
  }
  return {
    ...(document.meta.title !== undefined ? { title: document.meta.title } : {}),
    showsTitle: hasTitleMatter(template),
    quiet: template.suppress?.has('no-title-matter') === true,
    properties,
  };
}

/** The hints of one document, in the order of its blocks. */
export function documentHints(
  document: Document,
  settings: ProjectSettings,
  stylesheet: Stylesheet,
): readonly { readonly block: number; readonly kind: HintKind; readonly label: string }[] {
  const { blocks } = document;
  const records = recordContext(document, settings);
  const found = [
    ...findHints(blocks, stylesheet, undefined, (at) => isRecordHeadingAt(blocks, records, at)),
    ...findRecordHints(blocks, records),
    ...findTitleHints(blocks, stylesheet, titleContext(document, settings, stylesheet)),
  ].map((hint) => ({ block: hint.first, kind: hint.kind, label: hint.label }));
  // Typed numbers that a reference can take the place of (ADR 0135), as the editor finds them.
  const targets = typedTargets(withStyledRecordHeadings(document, settings), stylesheet);
  blocks.forEach((block, index) => {
    for (const content of typedTextsOf(block)) {
      const text = typedText(content);
      for (const reference of findTypedReferences(text, stylesheet)) {
        if (reference.elsewhere || typedTarget(reference, targets) === undefined) continue;
        found.push({
          block: index,
          kind: 'typed-reference',
          label: `Make reference: ${text.slice(reference.from, reference.to)}`,
        });
      }
    }
  });
  return found.sort((a, b) => a.block - b.block);
}

/**
 * The hints of the documents of a project, or of the ones named, each with the line of its block.
 * A document that cannot be read again for its lines is listed without them.
 */
export async function projectHints(
  storage: ProjectStorage,
  loaded: LoadedProject,
  files?: readonly string[],
): Promise<readonly ProjectHint[]> {
  const { settings, stylesheet } = loaded;
  if (settings === undefined || stylesheet === undefined) return [];
  const chosen = files === undefined ? undefined : new Set(files);
  const hints: ProjectHint[] = [];
  for (const { path, document } of loaded.documents) {
    if (chosen !== undefined && !chosen.has(path)) continue;
    let lines: readonly number[];
    try {
      lines = blockStartLines(await storage.readText(path));
    } catch {
      lines = [];
    }
    for (const hint of documentHints(document, settings, stylesheet)) {
      const line = lines[hint.block];
      hints.push({
        path,
        ...(line !== undefined ? { line } : {}),
        kind: hint.kind,
        label: hint.label,
      });
    }
  }
  return hints;
}
