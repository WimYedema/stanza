/**
 * Where a property of the sections is used (ADR 0204): in the text of a document, and by the
 * records of the rest of the project. Undo of the line of a new property takes the property out of
 * its type again only when nothing else has it.
 */
import { fieldLines } from '@stanza/core';
import { parseDocument } from '@stanza/format';
import { sectionPaths, type LoadedProject } from '@stanza/project';

/** Whether a list right under a heading of this document has a line of the property. */
export function namesProperty(text: string, name: string): boolean {
  const { blocks } = parseDocument(text).document;
  return blocks.some(
    (block, index) =>
      block.type === 'list' &&
      blocks[index - 1]?.type === 'heading' &&
      fieldLines(block).some((line) => line.ok && line.name === name),
  );
}

/** Whether a record of the type outside the document at `own` has a value of the property. */
export function usesProperty(
  { data }: LoadedProject,
  recordType: string,
  name: string,
  own: string,
): boolean {
  return data.some(({ set, source, file }) => {
    if (set.type.name !== recordType) return false;
    const paths =
      source.kind === 'sections' || source.kind === 'headings' ? sectionPaths(source) : undefined;
    return set.records.some(
      ({ record }, index) => (paths?.[index] ?? file) !== own && record.values.has(name),
    );
  });
}
