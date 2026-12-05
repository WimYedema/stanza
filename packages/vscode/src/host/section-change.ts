import {
  documentTypeChangeEffect,
  type DocumentType,
  type SectionRule,
  type TypedDocument,
} from '@stanza/core';
import { editProjectDataSteps, type DataStep, type DataValue } from '@stanza/format';
import type {
  SectionContentView,
  SectionDraft,
  SectionEffectView,
} from '../shared/data-protocol.js';

/**
 * A change of the rule of a section of a document type in the data editor (ADR 0114): the rule as
 * the inspector proposes it, written as `stanza.yaml` declares a section (ADR 0109), and what the
 * change does to the documents of the type before it is kept.
 */

function contentItem(content: SectionContentView): DataValue {
  if (content.kind === 'typed-table') return { table: content.recordType };
  if (content.kind === 'form') return { form: content.recordType };
  return content.kind;
}

/**
 * The declaration of a section, as `stanza.yaml` writes it: the level only when it is not 2,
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

/** The type with the section at `index` changed to the draft, or removed without one. */
export function changedDocumentType(
  type: DocumentType,
  index: number,
  draft: SectionDraft | undefined,
): DocumentType {
  return {
    ...type,
    sections:
      draft === undefined
        ? type.sections.filter((_, at) => at !== index)
        : type.sections.map((section, at) => (at === index ? sectionRuleOf(draft) : section)),
  };
}

/** The edit of `stanza.yaml` that makes the change: the section set to the draft, or removed. */
export function sectionSteps(
  type: DocumentType,
  index: number,
  draft: SectionDraft | undefined,
): DataStep[] {
  const part = { part: 'section', documentType: type.name, index } as const;
  return [
    draft === undefined
      ? { part, change: { kind: 'remove' } }
      : { part, change: { kind: 'set', value: sectionDeclaration(draft) } },
  ];
}

/**
 * What the change does: the documents of the type that would no longer fit, with the problems
 * they would have, and those that would come to fit; and why it cannot be kept, when it would make
 * `stanza.yaml` invalid.
 */
export function sectionEffect(
  text: string,
  documents: readonly TypedDocument[],
  type: DocumentType,
  index: number,
  draft: SectionDraft | undefined,
): SectionEffectView {
  const edit = editProjectDataSteps(text, sectionSteps(type, index, draft));
  const effect = documentTypeChangeEffect(type, changedDocumentType(type, index, draft), documents);
  return {
    breaks: effect.breaks.map((each) => ({
      path: each.path,
      problems: each.added.map((problem) => problem.message),
    })),
    fits: effect.fits.map((each) => each.path),
    ...(edit.ok ? {} : { refused: edit.message }),
  };
}
