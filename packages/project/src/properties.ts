/**
 * The references of a project's documents that show a property (ADR 0178): what each shows from the
 * documents and data that were read, its check, and the document a build gets.
 */
import {
  applyDefaults,
  blockTitles,
  indexReferences,
  propertyLabel,
  propertyTexts,
  type Diagnostic,
  type Document,
  type ProjectSettings,
  type PropertyTarget,
  type PropertyText,
  type ReferenceText,
  type Stylesheet,
} from '@stanza/core';
import type { LoadedDataSet } from './data.js';
import { plainDataSets } from './views.js';

/** What the references of a project draw from. */
export interface PropertyProject {
  readonly documents: readonly { readonly document: Document }[];
  readonly settings: ProjectSettings;
  readonly stylesheet: Stylesheet;
  readonly data: readonly LoadedDataSet[];
  readonly reference: ReferenceText;
}

/** Gives, for each document of a project, what its references show. */
export function projectProperties(
  project: PropertyProject,
): (document: Document) => (of: PropertyTarget) => PropertyText {
  const titles = new Map<string, string>();
  for (const { document } of project.documents) {
    for (const [id, title] of blockTitles(document)) if (!titles.has(id)) titles.set(id, title);
  }
  const { settings, stylesheet, reference } = project;
  const sets = plainDataSets(project.data);
  return (document) =>
    propertyTexts({
      meta: applyDefaults(settings, document.meta),
      metaFields: [...(settings.fields?.keys() ?? [])],
      titles,
      sets,
      ...(stylesheet.values !== undefined ? { formats: stylesheet.values } : {}),
      reference,
    });
}

/** The check of a document's references: a property that is not there, or that has no value. */
export function checkProperties(
  document: Document,
  read: (of: PropertyTarget) => PropertyText,
  /** Whether what a reference points at is there; when it is not, another check reports it. */
  exists: (target: string) => boolean,
): readonly Diagnostic[] {
  return indexReferences(document).properties.flatMap(({ reference, path, blockId }) => {
    const { target, label } = reference;
    if (target !== undefined && !exists(target)) return [];
    const found = read(reference);
    if (found.kind === 'text') return [];
    const unknown = found.kind === 'unknown';
    return [
      {
        severity: unknown ? ('error' as const) : ('warning' as const),
        code: unknown ? 'property-reference-unknown' : 'property-reference-empty',
        message: unknown
          ? `The reference "${label}" cannot show ${propertyLabel(reference.property)}: ${found.message}.`
          : `The reference "${label}" shows nothing: ${found.message}.`,
        path,
        ...(blockId !== undefined ? { nodeId: blockId } : {}),
      },
    ];
  });
}
