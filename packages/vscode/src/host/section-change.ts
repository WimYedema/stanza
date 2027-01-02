import {
  documentTypeChangeEffect,
  type DocumentType,
  type SectionRule,
  type TypedDocument,
} from '@stanza/core';
import { editProjectFiles, type DataStep, type DataValue, type ProjectFiles } from '@stanza/format';
import type {
  SectionChange,
  SectionContentView,
  SectionDraft,
  SectionEffectView,
} from '../shared/data-protocol.js';

/**
 * A change of the rule of a section of a document type in the data editor (ADR 0114): the rule as
 * the inspector proposes it, written as `keimeno.yaml` declares a section (ADR 0109), and what the
 * change does to the documents of the type before it is kept.
 */

function contentItem(content: SectionContentView): DataValue {
  if (content.kind === 'typed-table') return { table: content.recordType };
  if (content.kind === 'form') return { form: content.recordType };
  return content.kind;
}

/**
 * The declaration of a section, as `keimeno.yaml` writes it: the level only when it is not 2,
 * `required` only when it is not, and the content as one item or a list.
 */
export function sectionDeclaration(draft: SectionDraft): Record<string, DataValue> {
  const content = draft.content?.map(contentItem);
  return {
    heading: draft.heading,
    ...(draft.level !== 2 ? { level: draft.level } : {}),
    ...(draft.required ? {} : { required: false }),
    ...(content === undefined
      ? {}
      : { content: content.length === 1 && content[0] !== undefined ? content[0] : content }),
  };
}

export function sectionRuleOf(draft: SectionDraft): SectionRule {
  return {
    heading: draft.heading,
    level: draft.level,
    required: draft.required,
    ...(draft.content !== undefined ? { content: draft.content } : {}),
  };
}

/** The type with the change made to the section at `index`. */
export function changedDocumentType(
  type: DocumentType,
  index: number,
  change: SectionChange,
): DocumentType {
  const sections = [...type.sections];
  if (change.kind === 'set') sections[index] = sectionRuleOf(change.draft);
  else {
    const [moved] = sections.splice(index, 1);
    if (change.kind === 'move' && moved !== undefined) sections.splice(change.to, 0, moved);
  }
  return { ...type, sections };
}

/** The edit of `keimeno.yaml` that makes the change to the section at `index`. */
export function sectionSteps(type: DocumentType, index: number, change: SectionChange): DataStep[] {
  const part = { part: 'section', documentType: type.name, index } as const;
  switch (change.kind) {
    case 'set':
      return [{ part, change: { kind: 'set', value: sectionDeclaration(change.draft) } }];
    case 'remove':
      return [{ part, change: { kind: 'remove' } }];
    case 'move':
      return [{ part, change: { kind: 'move', to: change.to } }];
  }
}

/**
 * What the change does: the documents of the type that would no longer fit, with the problems
 * they would have, and those that would come to fit; and why it cannot be kept, when it would make
 * `keimeno.yaml` invalid.
 */
export function sectionEffect(
  files: ProjectFiles,
  documents: readonly TypedDocument[],
  type: DocumentType,
  index: number,
  change: SectionChange,
): SectionEffectView {
  const edit = editProjectFiles(files, sectionSteps(type, index, change));
  const effect = documentTypeChangeEffect(
    type,
    changedDocumentType(type, index, change),
    documents,
  );
  return {
    breaks: effect.breaks.map((each) => ({
      path: each.path,
      problems: each.added.map((problem) => problem.message),
    })),
    fits: effect.fits.map((each) => each.path),
    ...(edit.ok ? {} : { refused: edit.message }),
  };
}
